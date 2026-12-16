package com.borgwarner.tbp.infraestructura.postgresql;

import com.borgwarner.tbp.aplicacion.puertos.AlmacenUsuarios;
import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.borgwarner.tbp.dominio.operaciones.ReglaNoCumplida;
import com.borgwarner.tbp.infraestructura.excel.ExcelProyectosOficiales;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Catálogo oficial de proyectos (D70): importación del Excel oficial con
 * previsualización y confirmación, y conciliación con el catálogo que ya había.
 *
 * Del Excel solo se usan la columna C (Number, número oficial) y la P
 * (Description OK, nombre oficial). Reglas:
 *  - El número oficial es la clave común del proyecto (independiente del id
 *    interno): se guarda en mayúsculas y sin espacios sobrantes, admite letras
 *    (ARA-021) y conserva los ceros iniciales; «NA» es un número más.
 *  - El nombre es la descripción sin el prefijo que repite el número
 *    («ARA-021 - V2P Visctronic» → «V2P Visctronic»). Puede repetirse entre
 *    proyectos con distinto número.
 *  - Filas repetidas con el mismo número y el mismo nombre se agrupan. Un número
 *    con nombres distintos y las filas sin número o sin nombre se OMITEN (no se
 *    importan ni cambian nada de ese número; si ya era oficial se conserva tal
 *    cual) y se listan en el informe. Solo bloquea una etiqueta «número -
 *    nombre» que quedaría repetida.
 *  - Importar otra vez actualiza los oficiales por su número, añade los nuevos y
 *    conserva los que ya no vienen (se marcan «no está en el último Excel»).
 *    Nunca toca la orden de facturación (Billing Order) ni borra nada.
 *  - Conciliación con los proyectos que ya había (históricos): si un único
 *    histórico tiene ese número (en Project Number, en su formato largo o al
 *    principio del nombre), pasa a ser el oficial conservando su id, su orden de
 *    facturación y su posición, y sus ensayos (abiertos y cerrados) pasan a la
 *    etiqueta oficial. Si hay varios candidatos no se elige ninguno (salvo uno
 *    con la etiqueta exactamente igual a la oficial): se crea el oficial, los
 *    históricos se conservan y se avisa. Las coincidencias solo por nombre se
 *    avisan y no se concilian.
 *  - Todo en una transacción, con el cerrojo de los catálogos. La confirmación
 *    lleva la huella de la previsualización: si el fichero o el catálogo han
 *    cambiado entre medias, se rechaza. Importar el mismo Excel otra vez no
 *    cambia nada.
 */
public final class CatalogoOficialProyectos {

    /** Entidad de la auditoría con el resumen de cada importación. */
    public static final String ENTIDAD_IMPORTACION = "catalogo_oficial";
    static final int MAX_LONGITUD_NUMERO = 40;
    /** Elementos por lista en el informe (los recuentos son siempre completos). */
    static final int MAX_DETALLE = 300;
    private static final String CERROJO = "catalogos";
    private static final Pattern ESPACIOS = Pattern.compile("[\\s\\u00A0\\u2007\\u202F\\uFEFF]+");
    /** Lo que sigue al número para tomarlo como prefijo: «-», «–», «—» o «:» con espacio detrás, o un espacio. */
    private static final Pattern PREFIJO_SEPARADO = Pattern.compile("^(?:\\s*[-\\u2013\\u2014:](?:\\s|$)|\\s)");
    private static final Pattern SEPARADORES = Pattern.compile("^(?:\\s*[-\\u2013\\u2014:](?=\\s|$)\\s*)+");
    private static final Pattern SOLO_CIFRAS = Pattern.compile("^[0-9]+$");
    private static final Pattern MARCAS = Pattern.compile("\\p{M}+");

    private final BaseDatos bd;
    private final CatalogosPostgres catalogos;

    CatalogoOficialProyectos(BaseDatos bd, CatalogosPostgres catalogos) {
        this.bd = bd;
        this.catalogos = catalogos;
    }

    // ---- normalización (sin base de datos) --------------------------------------------------

    /** Número oficial: sin escapes de Excel, espacios reducidos, sin espacios a los lados y en mayúsculas. */
    public static String numeroOficial(String texto) {
        String t = ExcelProyectosOficiales.sinEscapes(texto == null ? "" : texto);
        return ESPACIOS.matcher(t).replaceAll(" ").strip().toUpperCase(Locale.ROOT);
    }

    /** Nombre oficial: la descripción con los espacios reducidos y sin el prefijo que repite el número. */
    public static String nombreOficial(String numero, String descripcion) {
        String d = ESPACIOS.matcher(ExcelProyectosOficiales.sinEscapes(descripcion == null ? "" : descripcion)).replaceAll(" ").strip();
        String n = numero == null ? "" : numero;
        if (!n.isEmpty() && d.length() >= n.length() && d.substring(0, n.length()).equalsIgnoreCase(n)) {
            String resto = d.substring(n.length());
            if (resto.isEmpty() || PREFIJO_SEPARADO.matcher(resto).lookingAt()) {
                d = SEPARADORES.matcher(resto).replaceFirst("").strip();
            }
        }
        return d;
    }

    /** Clave para comparar nombres: sin mayúsculas, sin acentos y con los espacios reducidos. */
    static String claveTexto(String texto) {
        String t = Normalizer.normalize(texto == null ? "" : texto, Normalizer.Form.NFD);
        return ESPACIOS.matcher(MARCAS.matcher(t).replaceAll("")).replaceAll(" ").strip().toLowerCase(Locale.ROOT);
    }

    // ---- análisis del Excel -----------------------------------------------------------------

    /** Un proyecto del Excel ya limpio, con las filas de las que sale (más de una = duplicados agrupados). */
    public record Entrada(String numero, String nombre, List<Integer> filas) {
        public String etiqueta() {
            return NombresProyecto.etiquetaOficial(numero, nombre);
        }
    }

    /** Un nombre de un número repetido, con sus filas. */
    public record Variante(String nombre, List<Integer> filas) {
    }

    /** Mismo número con nombres distintos: se omite (no se importa) y se lista en el informe. */
    public record Conflicto(String numero, List<Variante> variantes) {
    }

    /** Fila que no se puede importar (sin número, sin nombre o número demasiado largo): se omite y se lista en el informe. */
    public record Invalida(int fila, String numero, String descripcion, String motivo) {
    }

    public record Analisis(String hoja, int filas, List<Entrada> entradas, List<Conflicto> conflictos, List<Invalida> invalidas) {
        /** Filas del Excel que no se importan: las de los números con varios nombres y las no válidas. */
        public int filasOmitidas() {
            int n = invalidas.size();
            for (Conflicto c : conflictos) {
                for (Variante v : c.variantes()) {
                    n += v.filas().size();
                }
            }
            return n;
        }

        /** Entradas que agrupan filas repetidas (mismo número y mismo nombre). */
        public List<Entrada> agrupadas() {
            return entradas.stream().filter(e -> e.filas().size() > 1).toList();
        }
    }

    public static Analisis analizar(ExcelProyectosOficiales.Lectura lectura) {
        Map<String, LinkedHashMap<String, List<Integer>>> porNumero = new LinkedHashMap<>();
        List<Invalida> invalidas = new ArrayList<>();
        for (ExcelProyectosOficiales.Fila f : lectura.filas()) {
            String numero = numeroOficial(f.numero());
            String descripcion = f.descripcion() == null ? "" : f.descripcion();
            if (numero.isEmpty()) {
                invalidas.add(new Invalida(f.fila(), "", descripcion.strip(), "sin número (columna C)"));
                continue;
            }
            if (numero.length() > MAX_LONGITUD_NUMERO || numero.chars().anyMatch(Character::isISOControl)) {
                invalidas.add(new Invalida(f.fila(), numero, descripcion.strip(), "número no válido (máximo " + MAX_LONGITUD_NUMERO
                        + " caracteres, sin saltos de línea)"));
                continue;
            }
            String nombre = nombreOficial(numero, descripcion);
            if (nombre.isEmpty()) {
                invalidas.add(new Invalida(f.fila(), numero, descripcion.strip(), "sin nombre (columna P vacía o solo el número)"));
                continue;
            }
            porNumero.computeIfAbsent(numero, k -> new LinkedHashMap<>()).computeIfAbsent(nombre, k -> new ArrayList<>()).add(f.fila());
        }
        List<Entrada> entradas = new ArrayList<>();
        List<Conflicto> conflictos = new ArrayList<>();
        for (Map.Entry<String, LinkedHashMap<String, List<Integer>>> e : porNumero.entrySet()) {
            if (e.getValue().size() == 1) {
                Map.Entry<String, List<Integer>> unico = e.getValue().entrySet().iterator().next();
                entradas.add(new Entrada(e.getKey(), unico.getKey(), List.copyOf(unico.getValue())));
            } else {
                List<Variante> variantes = new ArrayList<>();
                e.getValue().forEach((nombre, filas) -> variantes.add(new Variante(nombre, List.copyOf(filas))));
                conflictos.add(new Conflicto(e.getKey(), variantes));
            }
        }
        return new Analisis(lectura.hoja(), lectura.filas().size(), entradas, conflictos, invalidas);
    }

    // ---- plan de importación (conciliación con la base) -------------------------------------

    /** Proyecto de la base. */
    record Proyecto(long id, String titulo, String numero, boolean oficial, boolean enUltimo) {
        String etiqueta() {
            return CatalogosPostgres.etiquetaFila(titulo, numero, oficial);
        }
    }

    /** Un proyecto que cambia de nombre o pasa a oficial. */
    record Cambio(Proyecto proyecto, Entrada entrada, String motivo, int ensayos) {
        String etiquetaAntes() {
            return proyecto.etiqueta();
        }

        String etiquetaDespues() {
            return entrada.etiqueta();
        }
    }

    /** Coincidencia que no se resuelve sola: número (o nombre) del Excel y proyectos históricos candidatos. */
    record Aviso(String numero, String nombre, String nota, List<Proyecto> candidatos) {
    }

    static final class Plan {
        final Analisis analisis;
        final String sha256;
        final List<Entrada> crear = new ArrayList<>();
        final List<Cambio> renombrar = new ArrayList<>();
        final List<Cambio> conciliar = new ArrayList<>();
        final List<Proyecto> vuelven = new ArrayList<>();
        final List<Proyecto> ausentes = new ArrayList<>();
        final List<Aviso> ambiguos = new ArrayList<>();
        final List<Aviso> porNombre = new ArrayList<>();
        final List<String> bloqueos = new ArrayList<>();
        final Map<String, Integer> ensayos;
        int sinCambios;
        int yaAusentes;
        /** Oficiales ya importados cuyo número viene omitido en este Excel (se conservan sin cambios). */
        int oficialesOmitidos;
        int historicos;
        String huella;

        Plan(Analisis analisis, String sha256, Map<String, Integer> ensayos) {
            this.analisis = analisis;
            this.sha256 = sha256;
            this.ensayos = ensayos;
        }

        /** Solo bloquea una etiqueta que quedaría repetida; lo omitido del Excel no. */
        boolean bloqueado() {
            return !bloqueos.isEmpty();
        }

        boolean sinCambiosEnLaBase() {
            return crear.isEmpty() && renombrar.isEmpty() && conciliar.isEmpty() && vuelven.isEmpty() && ausentes.isEmpty();
        }

        int ensayosAfectados() {
            int n = 0;
            for (Cambio c : renombrar) {
                n += c.ensayos();
            }
            for (Cambio c : conciliar) {
                if (!c.etiquetaAntes().equals(c.etiquetaDespues())) {
                    n += c.ensayos();
                }
            }
            return n;
        }
    }

    /** Previsualización: análisis y conciliación sin escribir nada. */
    public ObjectNode previsualizar(String fichero, byte[] contenido) {
        Analisis analisis = analizar(ExcelProyectosOficiales.leer(contenido));
        String sha = sha256(contenido);
        Plan plan = bd.enTransaccion(() -> plan(analisis, sha));
        ObjectNode salida = informe(fichero, plan);
        salida.put("resultado", plan.bloqueado() ? "BLOQUEADO" : plan.sinCambiosEnLaBase() ? "SIN_CAMBIOS" : "PREVISUALIZADO");
        return salida;
    }

    /**
     * Importación confirmada. huella = la de la previsualización (mismo fichero y
     * mismo catálogo); si no coincide, no se importa nada.
     */
    public ObjectNode importar(String fichero, byte[] contenido, String huella) {
        Analisis analisis = analizar(ExcelProyectosOficiales.leer(contenido));
        String sha = sha256(contenido);
        return bd.enTransaccion(() -> {
            bd.bloquear(CERROJO);
            Plan plan = plan(analisis, sha);
            if (plan.bloqueado()) {
                throw new ReglaNoCumplida("La importación dejaría etiquetas «número - nombre» repetidas con proyectos históricos. "
                        + "Renombra o borra esos proyectos históricos y vuelve a previsualizar.");
            }
            if (huella == null || !huella.equals(plan.huella)) {
                throw new ReglaNoCumplida("El fichero o el catálogo de proyectos han cambiado desde la previsualización. "
                        + "Vuelve a previsualizar antes de importar.");
            }
            ObjectNode salida = informe(fichero, plan);
            if (plan.sinCambiosEnLaBase()) {
                return salida.put("resultado", "SIN_CAMBIOS").put("ensayosActualizados", 0);
            }
            int ensayos = aplicar(plan);
            salida.put("resultado", "IMPORTADO").put("ensayosActualizados", ensayos);
            ObjectNode resumen = JsonJs.objetoVacio().put("fichero", fichero).put("hoja", analisis.hoja()).put("sha256", sha);
            resumen.set("recuentos", salida.get("recuentos").deepCopy());
            resumen.put("ensayosActualizados", ensayos);
            Auditoria.anotar(bd, bd.actor(), ENTIDAD_IMPORTACION, fichero.isBlank() ? "(sin nombre)" : fichero, Auditoria.IMPORTACION,
                    null, JsonJs.escribir(resumen));
            return salida;
        });
    }

    Plan plan(Analisis analisis, String sha256) {
        List<Proyecto> proyectos = new ArrayList<>();
        bd.jdbc().query("SELECT id, titulo, coalesce(numero_proyecto, ''), oficial, en_ultimo_catalogo FROM proyecto ORDER BY id",
                (java.sql.ResultSet rs) -> {
                    while (rs.next()) {
                        proyectos.add(new Proyecto(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getBoolean(4), rs.getBoolean(5)));
                    }
                    return null;
                });
        Map<String, Integer> ensayos = new HashMap<>();
        bd.jdbc().query("SELECT proyecto, count(*) FROM ensayo WHERE proyecto IS NOT NULL GROUP BY proyecto", (java.sql.ResultSet rs) -> {
            while (rs.next()) {
                ensayos.merge(rs.getString(1).strip(), rs.getInt(2), Integer::sum);
            }
            return null;
        });
        Plan plan = new Plan(analisis, sha256, ensayos);

        Map<String, Proyecto> oficialPorNumero = new HashMap<>();
        List<Proyecto> historicos = new ArrayList<>();
        for (Proyecto p : proyectos) {
            if (p.oficial()) {
                oficialPorNumero.put(numeroOficial(p.numero()), p);
            } else {
                historicos.add(p);
            }
        }
        Set<String> enExcel = new HashSet<>();
        analisis.entradas().forEach(e -> enExcel.add(e.numero()));
        Set<String> omitidos = new HashSet<>();
        analisis.conflictos().forEach(c -> omitidos.add(c.numero()));

        // Números de cada histórico que coinciden con un número oficial (del Excel o ya importado).
        Map<Long, Set<String>> numerosDe = new HashMap<>();
        Map<String, List<Proyecto>> candidatos = new HashMap<>();
        for (Proyecto h : historicos) {
            Set<String> propios = new LinkedHashSet<>();
            for (String n : numerosCandidatos(h)) {
                if (enExcel.contains(n) || oficialPorNumero.containsKey(n)) {
                    propios.add(n);
                }
            }
            numerosDe.put(h.id(), propios);
            for (String n : propios) {
                candidatos.computeIfAbsent(n, k -> new ArrayList<>()).add(h);
            }
        }
        // Históricos sin ningún número reconocible, por nombre (solo para avisar).
        Map<String, List<Proyecto>> porNombre = new HashMap<>();
        for (Proyecto h : historicos) {
            if (numerosDe.get(h.id()).isEmpty()) {
                porNombre.computeIfAbsent(claveTexto(h.titulo()), k -> new ArrayList<>()).add(h);
            }
        }

        Set<Long> conciliados = new HashSet<>();
        Set<Long> avisados = new HashSet<>();
        for (Entrada e : analisis.entradas()) {
            Proyecto oficial = oficialPorNumero.get(e.numero());
            if (oficial != null) {
                if (!oficial.titulo().equals(e.nombre())) {
                    plan.renombrar.add(new Cambio(oficial, e, "nuevo nombre en el Excel", plan.ensayos.getOrDefault(oficial.etiqueta(), 0)));
                } else if (!oficial.enUltimo()) {
                    plan.vuelven.add(oficial);
                } else {
                    plan.sinCambios++;
                }
                continue;
            }
            List<Proyecto> todos = candidatos.getOrDefault(e.numero(), List.of());
            List<Proyecto> unicos = todos.stream().filter(h -> numerosDe.get(h.id()).size() == 1).toList();
            Proyecto elegido = null;
            if (todos.size() == 1 && unicos.size() == 1) {
                elegido = unicos.get(0);
            } else if (!todos.isEmpty()) {
                String etiqueta = claveTexto(e.etiqueta());
                List<Proyecto> exactos = unicos.stream().filter(h -> claveTexto(h.etiqueta()).equals(etiqueta)).toList();
                if (exactos.size() == 1) {
                    elegido = exactos.get(0);
                }
            }
            if (elegido != null) {
                plan.conciliar.add(new Cambio(elegido, e, motivo(elegido, e.numero()), plan.ensayos.getOrDefault(elegido.etiqueta(), 0)));
                conciliados.add(elegido.id());
                List<Proyecto> resto = new ArrayList<>();
                for (Proyecto h : todos) {
                    if (h.id() != elegido.id()) {
                        resto.add(h);
                    }
                }
                if (!resto.isEmpty()) {
                    plan.ambiguos.add(new Aviso(e.numero(), e.nombre(), "Se concilia con #" + elegido.id()
                            + " (misma etiqueta); los demás proyectos históricos con este número se conservan sin cambios.", resto));
                    resto.forEach(h -> avisados.add(h.id()));
                }
            } else {
                plan.crear.add(e);
                if (!todos.isEmpty()) {
                    plan.ambiguos.add(new Aviso(e.numero(), e.nombre(), todos.size() > 1
                            ? "Varios proyectos históricos tienen este número: no se concilia ninguno. Se crea el oficial y se conservan."
                            : "El proyecto histórico coincide también con otro número oficial: no se concilia. Se crea el oficial y se conserva.",
                            todos));
                    todos.forEach(h -> avisados.add(h.id()));
                }
                List<Proyecto> mismoNombre = porNombre.getOrDefault(claveTexto(e.nombre()), List.of());
                if (!mismoNombre.isEmpty()) {
                    plan.porNombre.add(new Aviso(e.numero(), e.nombre(),
                            "Mismo nombre que un proyecto histórico sin número: no se concilia (los nombres se pueden repetir).", mismoNombre));
                }
            }
        }
        // Históricos con el número de un oficial que ya estaba importado (pendientes de revisar a mano).
        for (Proyecto h : historicos) {
            if (conciliados.contains(h.id()) || avisados.contains(h.id())) {
                continue;
            }
            for (String n : numerosDe.get(h.id())) {
                Proyecto oficial = oficialPorNumero.get(n);
                if (oficial != null) {
                    plan.ambiguos.add(new Aviso(n, oficial.titulo(),
                            "Proyecto histórico con el mismo número que un proyecto oficial: se conserva sin cambios (revísalo a mano).",
                            List.of(h)));
                    avisados.add(h.id());
                    break;
                }
            }
        }
        for (Proyecto p : proyectos) {
            // Un oficial cuyo número viene omitido (varios nombres) no se toca: ni se actualiza ni se marca ausente.
            if (p.oficial() && omitidos.contains(numeroOficial(p.numero()))) {
                plan.oficialesOmitidos++;
            } else if (p.oficial() && !enExcel.contains(numeroOficial(p.numero()))) {
                if (p.enUltimo()) {
                    plan.ausentes.add(p);
                } else {
                    plan.yaAusentes++;
                }
            }
        }
        plan.historicos = historicos.size() - conciliados.size();
        comprobarEtiquetas(plan, proyectos, conciliados);
        plan.huella = huella(plan);
        return plan;
    }

    /**
     * Ninguna etiqueta «número - nombre» de un proyecto oficial puede quedar
     * repetida (es lo que guardan los ensayos). Las repeticiones que ya hubiera
     * solo entre históricos no son cosa de esta importación.
     */
    private static void comprobarEtiquetas(Plan plan, List<Proyecto> proyectos, Set<Long> conciliados) {
        Map<Long, String> nueva = new HashMap<>();
        plan.renombrar.forEach(c -> nueva.put(c.proyecto().id(), c.etiquetaDespues()));
        plan.conciliar.forEach(c -> nueva.put(c.proyecto().id(), c.etiquetaDespues()));
        Map<String, List<String>> usos = new LinkedHashMap<>();
        Set<String> conOficial = new HashSet<>();
        for (Proyecto p : proyectos) {
            String etiqueta = nueva.getOrDefault(p.id(), p.etiqueta());
            boolean oficial = p.oficial() || conciliados.contains(p.id());
            usos.computeIfAbsent(etiqueta, k -> new ArrayList<>()).add("#" + p.id() + (oficial ? " (oficial)" : " (histórico)"));
            if (oficial) {
                conOficial.add(etiqueta);
            }
        }
        for (Entrada e : plan.crear) {
            usos.computeIfAbsent(e.etiqueta(), k -> new ArrayList<>()).add("nuevo oficial " + e.numero());
            conOficial.add(e.etiqueta());
        }
        usos.forEach((etiqueta, quien) -> {
            if (quien.size() > 1 && conOficial.contains(etiqueta)) {
                plan.bloqueos.add("La etiqueta «" + etiqueta + "» quedaría repetida: " + String.join(", ", quien)
                        + ". Renombra o borra el proyecto histórico antes de importar.");
            }
        });
    }

    /** Números con los que se reconoce un proyecto histórico: Project Number (y su formato largo) y el principio de la etiqueta. */
    static Set<String> numerosCandidatos(Proyecto h) {
        Set<String> salida = new LinkedHashSet<>();
        String numero = numeroOficial(h.numero());
        if (!numero.isEmpty()) {
            salida.add(numero);
            salida.add(numeroOficial(NombresProyecto.numeroLargo(numero)));
        }
        String etiqueta = ESPACIOS.matcher(h.etiqueta()).replaceAll(" ").strip();
        int espacio = etiqueta.indexOf(' ');
        String primera = (espacio < 0 ? etiqueta : etiqueta.substring(0, espacio)).replaceAll("[-\\u2013\\u2014:]+$", "");
        if (!primera.isEmpty() && espacio >= 0) {
            salida.add(numeroOficial(primera));
            if (SOLO_CIFRAS.matcher(primera).matches()) {
                salida.add(numeroOficial(NombresProyecto.numeroLargo(primera)));
            }
        }
        int guion = etiqueta.indexOf('-');
        if (guion > 0) {
            String antes = etiqueta.substring(0, guion).strip();
            if (SOLO_CIFRAS.matcher(antes).matches()) {
                salida.add(antes);
                salida.add(NombresProyecto.numeroLargo(antes));
            }
        }
        salida.remove("");
        return salida;
    }

    private static String motivo(Proyecto h, String numero) {
        String propio = numeroOficial(h.numero());
        if (propio.equals(numero)) {
            return "mismo Project Number";
        }
        if (!propio.isEmpty() && numeroOficial(NombresProyecto.numeroLargo(propio)).equals(numero)) {
            return "mismo Project Number (formato largo)";
        }
        return "número al principio del nombre";
    }

    /** Aplica el plan (dentro de la transacción). Devuelve cuántos ensayos han cambiado de etiqueta. */
    private int aplicar(Plan plan) {
        AlmacenUsuarios.Identidad actor = bd.actor();
        int ensayos = 0;
        for (Cambio c : plan.conciliar) {
            Proyecto h = c.proyecto();
            int n = bd.jdbc().update("UPDATE proyecto SET titulo = ?, numero_proyecto = ?, oficial = true, en_ultimo_catalogo = true "
                    + "WHERE id = ? AND NOT oficial", c.entrada().nombre(), c.entrada().numero(), h.id());
            comprobarUna(n);
            Auditoria.anotar(bd, actor, "proyecto", c.etiquetaDespues(), Auditoria.MODIFICACION,
                    fila(h.titulo(), h.numero(), false, h.enUltimo()), fila(c.entrada().nombre(), c.entrada().numero(), true, true));
            if (!c.etiquetaAntes().equals(c.etiquetaDespues())) {
                ensayos += catalogos.renombrarEnEnsayos(c.etiquetaAntes(), c.etiquetaDespues(), actor);
            }
        }
        for (Cambio c : plan.renombrar) {
            Proyecto o = c.proyecto();
            int n = bd.jdbc().update("UPDATE proyecto SET titulo = ?, en_ultimo_catalogo = true WHERE id = ? AND oficial",
                    c.entrada().nombre(), o.id());
            comprobarUna(n);
            Auditoria.anotar(bd, actor, "proyecto", c.etiquetaDespues(), Auditoria.MODIFICACION,
                    fila(o.titulo(), o.numero(), true, o.enUltimo()), fila(c.entrada().nombre(), o.numero(), true, true));
            if (!c.etiquetaAntes().equals(c.etiquetaDespues())) {
                ensayos += catalogos.renombrarEnEnsayos(c.etiquetaAntes(), c.etiquetaDespues(), actor);
            }
        }
        for (Proyecto o : plan.vuelven) {
            comprobarUna(bd.jdbc().update("UPDATE proyecto SET en_ultimo_catalogo = true WHERE id = ? AND oficial", o.id()));
            Auditoria.anotar(bd, actor, "proyecto", o.etiqueta(), Auditoria.MODIFICACION,
                    fila(o.titulo(), o.numero(), true, false), fila(o.titulo(), o.numero(), true, true));
        }
        for (Proyecto o : plan.ausentes) {
            comprobarUna(bd.jdbc().update("UPDATE proyecto SET en_ultimo_catalogo = false WHERE id = ? AND oficial", o.id()));
            Auditoria.anotar(bd, actor, "proyecto", o.etiqueta(), Auditoria.MODIFICACION,
                    fila(o.titulo(), o.numero(), true, true), fila(o.titulo(), o.numero(), true, false));
        }
        List<Object[]> altas = new ArrayList<>();
        List<Object[]> apuntes = new ArrayList<>();
        for (Entrada e : plan.crear) {
            altas.add(new Object[]{e.nombre(), e.numero()});
            apuntes.add(new Object[]{actor == null ? null : actor.email(), actor == null ? null : actor.nombre(), "proyecto", e.etiqueta(),
                    Auditoria.ALTA, null, fila(e.nombre(), e.numero(), true, true)});
        }
        if (!altas.isEmpty()) {
            bd.jdbc().batchUpdate("INSERT INTO proyecto (titulo, numero_proyecto, oficial, en_ultimo_catalogo) VALUES (?, ?, true, true)", altas);
            bd.jdbc().batchUpdate("INSERT INTO auditoria (usuario_email, usuario_nombre, entidad, clave, operacion, antes, despues) "
                    + "VALUES (?, ?, ?, ?, ?, ?, ?)", apuntes);
        }
        return ensayos;
    }

    private static void comprobarUna(int filas) {
        if (filas != 1) {
            throw new ReglaNoCumplida("El catálogo de proyectos ha cambiado mientras se importaba. Vuelve a previsualizar.");
        }
    }

    private static String fila(String titulo, String numero, boolean oficial, boolean enUltimo) {
        return JsonJs.objetoVacio().put("titulo", titulo).put("numero_proyecto", numero).put("oficial", oficial)
                .put("en_ultimo_catalogo", enUltimo).toString();
    }

    /** Huella del plan: el fichero y cada cambio que se haría. */
    private static String huella(Plan plan) {
        StringBuilder s = new StringBuilder(plan.sha256).append('\n');
        plan.crear.forEach(e -> s.append("C|").append(e.numero()).append('|').append(e.nombre()).append('\n'));
        plan.renombrar.forEach(c -> s.append("R|").append(c.proyecto().id()).append('|').append(c.proyecto().titulo()).append('|')
                .append(c.entrada().nombre()).append('\n'));
        plan.conciliar.forEach(c -> s.append("K|").append(c.proyecto().id()).append('|').append(c.proyecto().titulo()).append('|')
                .append(c.proyecto().numero()).append('|').append(c.entrada().numero()).append('|').append(c.entrada().nombre()).append('\n'));
        plan.vuelven.forEach(p -> s.append("V|").append(p.id()).append('\n'));
        plan.ausentes.forEach(p -> s.append("A|").append(p.id()).append('\n'));
        return sha256(s.toString().getBytes(StandardCharsets.UTF_8));
    }

    static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    // ---- informe ------------------------------------------------------------------------------

    private ObjectNode informe(String fichero, Plan plan) {
        Analisis a = plan.analisis;
        ObjectNode o = JsonJs.objetoVacio();
        o.put("fichero", fichero).put("hoja", a.hoja()).put("sha256", plan.sha256).put("huella", plan.huella)
                .put("bloqueado", plan.bloqueado());
        ObjectNode r = o.putObject("recuentos");
        r.put("filas", a.filas()).put("numeros", a.entradas().size() + a.conflictos().size()).put("validos", a.entradas().size())
                .put("agrupadas", a.agrupadas().size()).put("filasAgrupadas", a.agrupadas().stream().mapToInt(e -> e.filas().size() - 1).sum())
                .put("conflictos", a.conflictos().size()).put("invalidas", a.invalidas().size()).put("filasOmitidas", a.filasOmitidas())
                .put("oficialesOmitidos", plan.oficialesOmitidos).put("bloqueos", plan.bloqueos.size())
                .put("crear", plan.crear.size()).put("actualizar", plan.renombrar.size()).put("conciliar", plan.conciliar.size())
                .put("vuelven", plan.vuelven.size()).put("ausentes", plan.ausentes.size()).put("yaAusentes", plan.yaAusentes)
                .put("sinCambios", plan.sinCambios).put("ambiguos", plan.ambiguos.size()).put("porNombre", plan.porNombre.size())
                .put("historicos", plan.historicos).put("ensayos", plan.ensayosAfectados());
        boolean[] truncado = {false};
        ArrayNode conflictos = o.putArray("conflictos");
        for (Conflicto c : limitar(a.conflictos(), truncado)) {
            ObjectNode x = conflictos.addObject().put("numero", c.numero());
            ArrayNode variantes = x.putArray("variantes");
            for (Variante v : c.variantes()) {
                ArrayNode filas = variantes.addObject().put("nombre", v.nombre()).putArray("filas");
                v.filas().forEach(filas::add);
            }
        }
        ArrayNode invalidas = o.putArray("invalidas");
        for (Invalida i : limitar(a.invalidas(), truncado)) {
            invalidas.addObject().put("fila", i.fila()).put("numero", i.numero()).put("descripcion", i.descripcion()).put("motivo", i.motivo());
        }
        ArrayNode bloqueos = o.putArray("bloqueos");
        limitar(plan.bloqueos, truncado).forEach(bloqueos::add);
        ArrayNode agrupadas = o.putArray("agrupadas");
        for (Entrada e : limitar(a.agrupadas(), truncado)) {
            ArrayNode filas = agrupadas.addObject().put("numero", e.numero()).put("nombre", e.nombre()).putArray("filas");
            e.filas().forEach(filas::add);
        }
        ArrayNode crear = o.putArray("crear");
        for (Entrada e : limitar(plan.crear, truncado)) {
            crear.addObject().put("numero", e.numero()).put("nombre", e.nombre()).put("etiqueta", e.etiqueta());
        }
        cambios(o.putArray("actualizar"), plan.renombrar, truncado);
        cambios(o.putArray("conciliar"), plan.conciliar, truncado);
        proyectos(o.putArray("vuelven"), plan.vuelven, truncado);
        proyectos(o.putArray("ausentes"), plan.ausentes, truncado);
        avisos(o.putArray("ambiguos"), plan.ambiguos, plan, truncado);
        avisos(o.putArray("porNombre"), plan.porNombre, plan, truncado);
        o.put("truncado", truncado[0]);
        return o;
    }

    private static void cambios(ArrayNode lista, List<Cambio> cambios, boolean[] truncado) {
        for (Cambio c : limitar(cambios, truncado)) {
            lista.addObject().put("id", c.proyecto().id()).put("numero", c.entrada().numero()).put("antes", c.etiquetaAntes())
                    .put("despues", c.etiquetaDespues()).put("ensayos", c.etiquetaAntes().equals(c.etiquetaDespues()) ? 0 : c.ensayos())
                    .put("motivo", c.motivo());
        }
    }

    private static void proyectos(ArrayNode lista, List<Proyecto> proyectos, boolean[] truncado) {
        for (Proyecto p : limitar(proyectos, truncado)) {
            lista.addObject().put("id", p.id()).put("numero", p.numero()).put("etiqueta", p.etiqueta());
        }
    }

    private static void avisos(ArrayNode lista, List<Aviso> avisos, Plan plan, boolean[] truncado) {
        for (Aviso a : limitar(avisos, truncado)) {
            ObjectNode x = lista.addObject().put("numero", a.numero()).put("nombre", a.nombre()).put("nota", a.nota());
            ArrayNode candidatos = x.putArray("candidatos");
            for (Proyecto p : a.candidatos()) {
                candidatos.addObject().put("id", p.id()).put("etiqueta", p.etiqueta()).put("ensayos", plan.ensayos.getOrDefault(p.etiqueta(), 0));
            }
        }
    }

    private static <T> List<T> limitar(List<T> lista, boolean[] truncado) {
        if (lista.size() <= MAX_DETALLE) {
            return lista;
        }
        truncado[0] = true;
        return lista.subList(0, MAX_DETALLE);
    }
}
