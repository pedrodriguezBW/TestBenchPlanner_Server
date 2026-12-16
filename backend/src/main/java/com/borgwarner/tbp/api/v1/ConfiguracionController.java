package com.borgwarner.tbp.api.v1;

import com.borgwarner.tbp.aplicacion.ServicioListas;
import com.borgwarner.tbp.aplicacion.ServicioSesion;
import com.borgwarner.tbp.aplicacion.SinPermiso;
import com.borgwarner.tbp.aplicacion.puertos.AlmacenCalendario;
import com.borgwarner.tbp.aplicacion.puertos.AlmacenCatalogos;
import com.borgwarner.tbp.aplicacion.puertos.AlmacenRecursos;
import com.borgwarner.tbp.aplicacion.puertos.AlmacenUsuarios;
import com.borgwarner.tbp.aplicacion.puertos.Colaboracion;
import com.borgwarner.tbp.aplicacion.puertos.ConsultaAprobaciones;
import com.borgwarner.tbp.aplicacion.puertos.Reloj;
import com.borgwarner.tbp.aplicacion.ServicioPlanificacion;
import com.borgwarner.tbp.dominio.calendario.ArchivoFestivos;
import com.borgwarner.tbp.dominio.calendario.Calendario;
import com.borgwarner.tbp.dominio.calendario.Fechas;
import com.borgwarner.tbp.dominio.calendario.Festivo;
import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.borgwarner.tbp.dominio.planificacion.Areas;
import com.borgwarner.tbp.dominio.planificacion.ConfiguracionBancos;
import com.borgwarner.tbp.dominio.usuarios.Usuario;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * Catálogos, áreas, usuarios, recursos, calendario, aprobaciones y presencia.
 * Los cuerpos usan el formato de intercambio de la 4.9.4 (ver los puertos).
 */
@RestController
@RequestMapping("/api/v1")
public class ConfiguracionController {

    private final AlmacenCatalogos catalogos;
    private final AlmacenUsuarios usuarios;
    private final AlmacenRecursos recursos;
    private final AlmacenCalendario calendario;
    private final ConsultaAprobaciones aprobaciones;
    private final Colaboracion colaboracion;
    private final ServicioSesion sesion;
    private final Reloj reloj;
    private final ServicioListas listas;
    private final ServicioPlanificacion planificacion;

    public ConfiguracionController(AlmacenCatalogos catalogos, AlmacenUsuarios usuarios, AlmacenRecursos recursos,
                                   AlmacenCalendario calendario, ConsultaAprobaciones aprobaciones,
                                   Colaboracion colaboracion, ServicioSesion sesion, Reloj reloj, ServicioListas listas,
                                   ServicioPlanificacion planificacion) {
        this.listas = listas;
        this.planificacion = planificacion;
        this.catalogos = catalogos;
        this.usuarios = usuarios;
        this.recursos = recursos;
        this.calendario = calendario;
        this.aprobaciones = aprobaciones;
        this.colaboracion = colaboracion;
        this.sesion = sesion;
        this.reloj = reloj;
    }

    @GetMapping("/catalogos")
    public ObjectNode leerCatalogos() {
        return listas.leerCatalogos();
    }

    @PutMapping("/proyectos/numero")
    public ObjectNode numeroProyecto(@RequestBody JsonNode cuerpo) {
        sesion.exigirAdminOLabUser(sesion.usuarioActual());
        catalogos.guardarNumeroProyecto(cuerpo.path("proyecto").asText(""), cuerpo.path("numero").asText("").trim(),
                cuerpo.path("anterior").asText(""));
        return JsonJs.objetoVacio().put("ok", true);
    }

    /** Nombre y número de un proyecto (Admin o Lab User): {id, nombre, numero, anteriorNombre, anteriorNumero}. */
    @PutMapping("/proyectos/editar")
    public ObjectNode editarProyecto(@RequestBody JsonNode cuerpo) {
        sesion.exigirAdminOLabUser(sesion.usuarioActual());
        JsonNode id = cuerpo.path("id");
        if (!id.canConvertToLong() || id.asLong() <= 0) {
            throw new com.borgwarner.tbp.dominio.operaciones.ReglaNoCumplida("El identificador del proyecto no es válido.");
        }
        return catalogos.editarProyecto(id.asLong(), cuerpo.path("nombre").asText(""), cuerpo.path("numero").asText("").trim(),
                cuerpo.path("anteriorNombre").asText(""), cuerpo.path("anteriorNumero").asText(""));
    }

    // ---- catálogo oficial de proyectos (D70) ----------------------------------------

    /** Tamaño máximo del Excel oficial (en base64 ocupa un tercio más; Jackson admite cadenas de hasta 20 M). */
    static final int MAX_EXCEL = 14 * 1024 * 1024;

    /**
     * Previsualiza el Excel oficial de proyectos sin escribir nada (Admin o Lab
     * User, como la lista de proyectos). Cuerpo: {fichero, contenido (base64)}.
     * Devuelve recuentos, conflictos, conciliación y la «huella» que hay que
     * enviar al confirmar.
     */
    @PostMapping("/proyectos/oficiales/previsualizar")
    public ObjectNode previsualizarCatalogoOficial(@RequestBody JsonNode cuerpo) {
        Usuario u = sesion.usuarioActual();
        sesion.exigirEscritura(u);
        sesion.exigirAdminOLabUser(u);
        return catalogos.previsualizarCatalogoOficial(nombreFichero(cuerpo), contenidoExcel(cuerpo));
    }

    /** Importa el Excel oficial ya previsualizado: {fichero, contenido (base64), huella}. Una transacción. */
    @PostMapping("/proyectos/oficiales/importar")
    public ObjectNode importarCatalogoOficial(@RequestBody JsonNode cuerpo) {
        Usuario u = sesion.usuarioActual();
        sesion.exigirEscritura(u);
        sesion.exigirAdminOLabUser(u);
        return catalogos.importarCatalogoOficial(nombreFichero(cuerpo), contenidoExcel(cuerpo), cuerpo.path("huella").asText(""));
    }

    private static String nombreFichero(JsonNode cuerpo) {
        String nombre = cuerpo.path("fichero").asText("").replaceAll("[\\p{Cntrl}]", " ").strip();
        return nombre.length() > 200 ? nombre.substring(0, 200) : nombre;
    }

    private static byte[] contenidoExcel(JsonNode cuerpo) {
        String texto = cuerpo.path("contenido").asText("");
        if (texto.isEmpty()) {
            throw new com.borgwarner.tbp.dominio.operaciones.ReglaNoCumplida("Falta el fichero Excel.");
        }
        if (texto.length() > MAX_EXCEL / 3 * 4 + 4) {
            throw new com.borgwarner.tbp.dominio.operaciones.ReglaNoCumplida("El fichero es demasiado grande (máximo 14 MB).");
        }
        try {
            return java.util.Base64.getDecoder().decode(texto);
        } catch (IllegalArgumentException e) {
            throw new com.borgwarner.tbp.dominio.operaciones.ReglaNoCumplida("El fichero no ha llegado bien. Vuelve a elegirlo.");
        }
    }

    /**
     * Guardar la configuración de bancos y proyectos. Desde D62 solo un Admin o un Lab User
     * (un Editor solo ve los proyectos). La orden contable de los proyectos («projectOrders»,
     * columna BillingOrder) solo la cambia un Admin.
     */
    @PutMapping("/catalogos")
    public ObjectNode guardarCatalogos(@RequestBody JsonNode cuerpo) {
        Usuario u = sesion.usuarioActual();
        sesion.exigirEscritura(u);
        sesion.exigirAdminOLabUser(u);
        JsonNode ordenes = cuerpo.get("projectOrders");
        if (ordenes != null && ordenes.isObject() && !u.esAdmin()) {
            JsonNode actuales = listas.leerCatalogos().path("projectOrders");
            for (JsonNode p : cuerpo.path("projects")) {
                String titulo = p.asText("");
                if (!ordenes.path(titulo).asText("").trim().equals(actuales.path(titulo).asText("").trim())) {
                    throw new SinPermiso("Solo un Admin puede cambiar la orden contable de un proyecto.");
                }
            }
        }
        if (!u.esAdminOLabUser() && cuerpo instanceof com.fasterxml.jackson.databind.node.ObjectNode o) {
            o.remove("areaNames"); // los nombres de las áreas solo los cambia un Admin o un Lab User (D56)
        }
        return listas.guardarCatalogos(cuerpo);
    }

    // ---- áreas de bancos (D56) ------------------------------------------------

    /**
     * Áreas y si se gestionan desde la aplicación (PostgreSQL: sí, Admin o Lab
     * User; SharePoint y local: no, son las tres de serie):
     * {editable, areas: [{code, name, organization (null = banco a banco), order, benches}]}.
     */
    @GetMapping("/areas/gestion")
    public ObjectNode gestionAreas() {
        sesion.exigirAdminOLabUser(sesion.usuarioActual()); // D62: Configuration › Areas, solo Admin y Lab User
        ConfiguracionBancos configuracion = planificacion.configuracion();
        ObjectNode salida = JsonJs.objetoVacio().put("editable", catalogos.areasEditables());
        ArrayNode lista = salida.putArray("areas");
        int orden = 0;
        for (Areas.Definicion d : configuracion.areas()) {
            long bancos = configuracion.bancos().stream().filter(b -> d.codigo().equals(configuracion.area(b))).count();
            lista.addObject().put("code", d.codigo()).put("name", d.nombre()).put("organization", d.organizacion())
                    .put("order", orden++).put("benches", bancos);
        }
        return salida;
    }

    /** Alta de un área: {name, organization} (Admin o Lab User, solo PostgreSQL). */
    @PostMapping("/areas")
    public ObjectNode crearArea(@RequestBody JsonNode cuerpo) {
        sesion.exigirAdminOLabUser(sesion.usuarioActual());
        return catalogos.crearArea(cuerpo);
    }

    /** Cambio de nombre (y de posición con «order»): {name, order?, anterior: {name}} (Admin o Lab User). */
    @PutMapping("/areas/{codigo}")
    public ObjectNode modificarArea(@PathVariable("codigo") String codigo, @RequestBody JsonNode cuerpo) {
        sesion.exigirAdminOLabUser(sesion.usuarioActual());
        return catalogos.modificarArea(codigo, cuerpo);
    }

    /** Baja de un área sin bancos: {code, anterior: {name}} (Admin o Lab User). */
    @PostMapping("/areas/borrar")
    public ObjectNode borrarArea(@RequestBody JsonNode cuerpo) {
        sesion.exigirAdminOLabUser(sesion.usuarioActual());
        String codigo = cuerpo.path("code").asText("");
        catalogos.borrarArea(codigo, cuerpo.get("anterior"));
        return JsonJs.objetoVacio().put("ok", true).put("code", codigo);
    }

    @GetMapping("/usuarios")
    public ArrayNode leerUsuarios() {
        return usuarios.leer();
    }

    @PutMapping("/usuarios")
    public ObjectNode guardarUsuarios(@RequestBody JsonNode cuerpo) {
        sesion.exigirAdmin(sesion.usuarioActual());
        ObjectNode r = listas.guardarUsuarios(cuerpo);
        sesion.identificar();
        return r;
    }

    @GetMapping("/recursos")
    public ObjectNode leerRecursos() {
        return listas.leerRecursos();
    }

    @PutMapping("/recursos")
    public ObjectNode guardarRecursos(@RequestBody JsonNode cuerpo) {
        sesion.exigirEscritura(sesion.usuarioActual());
        return listas.guardarRecursos(cuerpo);
    }

    @PostMapping("/recursos/bloqueos")
    public ObjectNode guardarBloqueo(@RequestBody JsonNode cuerpo) {
        Usuario u = sesion.usuarioActual();
        sesion.exigirEscritura(u);
        return recursos.guardarBloqueo(cuerpo, ServicioPlanificacion.actor(u));
    }

    @PostMapping("/recursos/bloqueos/borrar")
    public ObjectNode borrarBloqueo(@RequestBody JsonNode cuerpo) {
        sesion.exigirEscritura(sesion.usuarioActual());
        JsonNode id = cuerpo.get("id");
        return recursos.borrarBloqueo(id == null || id.isNull() ? null : id.asText());
    }

    @GetMapping("/calendario")
    public ObjectNode leerCalendario() {
        Calendario c = calendario.leer(reloj.hoy());
        ObjectNode salida = JsonJs.objetoVacio().put("anio", c.anio()).put("saltarFestivos", c.saltarFestivos());
        ArrayNode lista = salida.putArray("festivos");
        c.festivos().forEach(f -> lista.addObject().put("fecha", f.date()).put("nombre", f.name()));
        // true: calendario común (PostgreSQL); false: calendario de este PC.
        salida.put("compartido", calendario.compartido());
        return salida;
    }

    /** Solo un Admin puede cambiar el calendario, también en modo local. */
    private void exigirPermisoCalendario() {
        sesion.exigirAdmin(sesion.usuarioActual());
    }

    /** Guarda el calendario local o compartido (solo Admin). */
    @PutMapping("/calendario")
    public ObjectNode guardarCalendario(@RequestBody JsonNode cuerpo) {
        exigirPermisoCalendario();
        List<Festivo> festivos = new ArrayList<>();
        cuerpo.path("festivos").forEach(f -> festivos.add(new Festivo(f.path("fecha").asText(), f.path("nombre").asText(""))));
        calendario.guardar(new Calendario(cuerpo.path("anio").asInt(reloj.hoy().getYear()), cuerpo.path("saltarFestivos").asBoolean(true), festivos));
        return leerCalendario();
    }

    /** Escritura heredada: activa un año y regenera sus festivos de Vigo (solo Admin). */
    @PostMapping("/calendario/anio")
    public ObjectNode cambiarAnio(@RequestBody JsonNode cuerpo) {
        exigirPermisoCalendario();
        int anio = cuerpo.path("anio").asInt(reloj.hoy().getYear());
        Calendario actual = calendario.leer(reloj.hoy());
        calendario.guardar(new Calendario(anio, actual.saltarFestivos(), Calendario.festivosDeVigo(anio)));
        return leerCalendario();
    }

    @GetMapping("/calendario/archivo")
    public ObjectNode leerArchivoActivo() {
        ArchivoFestivos archivo = calendario.leerArchivo(reloj.hoy());
        return representarAnio(archivo, archivo.activo().anio());
    }

    @GetMapping("/calendario/archivo/{anio}")
    public ObjectNode leerAnio(@PathVariable("anio") int anio) {
        validarAnio(anio);
        return representarAnio(calendario.leerArchivo(reloj.hoy()), anio);
    }

    @GetMapping("/calendario/archivo/{anio}/vigo")
    public ArrayNode previsualizarVigo(@PathVariable("anio") int anio) {
        validarAnio(anio);
        return representarFestivos(Calendario.festivosDeVigo(anio));
    }

    @PutMapping("/calendario/archivo/{anio}")
    public ObjectNode aplicarAnio(@PathVariable("anio") int anio, @RequestBody JsonNode cuerpo) {
        exigirPermisoCalendario();
        validarAnio(anio);
        if (!cuerpo.isObject()) throw new IllegalArgumentException("Invalid calendar changes");
        Boolean activar = opcionalBooleano(cuerpo, "activar");
        Boolean saltar = opcionalBooleano(cuerpo, "saltarFestivos");
        List<Festivo> festivos = null;
        if (cuerpo.has("festivos")) {
            if (!cuerpo.path("festivos").isArray()) throw new IllegalArgumentException("Invalid holiday list");
            Map<LocalDate, Festivo> fechas = new TreeMap<>();
            for (JsonNode f : cuerpo.path("festivos")) {
                String texto = f.path("fecha").asText("");
                LocalDate fecha = Fechas.dia(texto);
                if (fecha == null || fecha.getYear() != anio || !fecha.toString().equals(texto)) {
                    throw new IllegalArgumentException("Holiday date must belong to the viewed year: " + anio);
                }
                fechas.putIfAbsent(fecha, new Festivo(texto, f.path("nombre").asText("")));
            }
            festivos = List.copyOf(fechas.values());
        }
        boolean activarAnio = Boolean.TRUE.equals(activar);
        ArchivoFestivos archivo = festivos == null && saltar == null && !activarAnio
                ? calendario.leerArchivo(reloj.hoy())
                : calendario.aplicarAnio(reloj.hoy(), anio, new ArchivoFestivos.Cambio(festivos, activarAnio, saltar));
        return representarAnio(archivo, anio);
    }

    private ObjectNode representarAnio(ArchivoFestivos archivo, int anio) {
        ObjectNode salida = JsonJs.objetoVacio().put("anio", anio).put("anioActivo", archivo.activo().anio())
                .put("saltarFestivos", archivo.activo().saltarFestivos()).put("compartido", calendario.compartido());
        salida.set("festivos", representarFestivos(archivo.festivos(anio)));
        return salida;
    }

    private static ArrayNode representarFestivos(List<Festivo> festivos) {
        ArrayNode lista = JsonJs.mapper().createArrayNode();
        festivos.forEach(f -> lista.addObject().put("fecha", f.date()).put("nombre", f.name()));
        return lista;
    }

    private static Boolean opcionalBooleano(JsonNode cuerpo, String campo) {
        if (!cuerpo.has(campo)) return null;
        if (!cuerpo.path(campo).isBoolean()) throw new IllegalArgumentException("Invalid " + campo);
        return cuerpo.path(campo).booleanValue();
    }

    private static void validarAnio(int anio) {
        if (anio < 1 || anio > 9999) throw new IllegalArgumentException("Invalid calendar year");
    }

    @GetMapping("/aprobaciones")
    public ArrayNode todasAprobaciones() {
        return aprobaciones.todas();
    }

    /** Capacidad del almacén (PostgreSQL: sí; SharePoint y local: no). */
    @GetMapping("/aprobaciones/gestion")
    public ObjectNode gestionAprobaciones() {
        return JsonJs.objetoVacio().put("editable", aprobaciones.editable());
    }

    /** Alta de una aprobación (solo Admin, D54). */
    @PostMapping("/aprobaciones")
    public ObjectNode crearAprobacion(@RequestBody JsonNode cuerpo) {
        sesion.exigirAdmin(sesion.usuarioActual());
        return aprobaciones.crear(cuerpo);
    }

    /** Cambio de una aprobación existente (Admin o Lab User). */
    @PutMapping("/aprobaciones/{id}")
    public ObjectNode modificarAprobacion(@PathVariable("id") int id, @RequestBody JsonNode cuerpo) {
        sesion.exigirAdminOLabUser(sesion.usuarioActual());
        return aprobaciones.modificar(id, cuerpo);
    }

    /** Baja de una aprobación (solo Admin, D54). */
    @PostMapping("/aprobaciones/borrar")
    public ObjectNode borrarAprobacion(@RequestBody JsonNode cuerpo) {
        sesion.exigirAdmin(sesion.usuarioActual());
        int id = cuerpo.path("id").asInt(0);
        aprobaciones.borrar(id, cuerpo.get("anterior"));
        return JsonJs.objetoVacio().put("ok", true).put("id", id);
    }

    @PostMapping("/aprobaciones/estados")
    public ObjectNode estados(@RequestBody JsonNode cuerpo) {
        List<JsonNode> ids = new ArrayList<>();
        cuerpo.path("ids").forEach(ids::add);
        return aprobaciones.estados(ids);
    }

    @PostMapping("/presencia")
    public ObjectNode presencia() {
        Usuario u = sesion.usuarioActual();
        return colaboracion.latidoPresencia(new AlmacenUsuarios.Identidad(u.email(), u.displayName()));
    }

    /** Versión de esta aplicación y la publicada en TestBenchAppConfig (aviso de versión antigua). */
    @GetMapping("/version")
    public ObjectNode version() {
        String publicada = colaboracion.versionPublicada();
        return JsonJs.objetoVacio().put("backend", com.borgwarner.tbp.TestBenchPlannerApplication.VERSION)
                .put("published", publicada == null ? com.borgwarner.tbp.TestBenchPlannerApplication.VERSION : publicada);
    }

    @GetMapping("/actividad")
    public ObjectNode actividad() {
        return colaboracion.leerActividad(200);
    }
}
