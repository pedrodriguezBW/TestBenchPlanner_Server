package com.borgwarner.tbp.integracion;

import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.borgwarner.tbp.infraestructura.excel.ExcelDePrueba;
import com.borgwarner.tbp.infraestructura.postgresql.BaseDatos;
import com.borgwarner.tbp.infraestructura.postgresql.CuentasPostgres;
import com.borgwarner.tbp.infraestructura.postgresql.ImportadorDatos;
import com.borgwarner.tbp.infraestructura.postgresql.NombresProyecto;
import com.borgwarner.tbp.postgresql.PostgresPruebas;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.net.URLEncoder;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * D70 · Catálogo oficial de proyectos de punta a punta (modo servidor, API):
 * previsualizar sin escribir, importar en una transacción, reimportar sin
 * duplicar, bloqueos, conciliación con los proyectos que ya había (reutiliza el
 * id, los ensayos abiertos y cerrados pasan a la etiqueta oficial y la
 * facturación no cambia), ambigüedades sin resolver, oficiales que dejan de
 * venir, protecciones de los oficiales y asignación de proyectos a los ensayos.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class CatalogoOficialProyectosPostgresTest {

    static final String ADMIN = "admin-catalogo@ejemplo.local";
    static final String LAB = "lab-catalogo@ejemplo.local";
    static final String EDITOR = "editor-catalogo@ejemplo.local";
    static final String CLAVE = "Clave-de-prueba-1";
    static final List<String> MESES = List.of("2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11");

    @DynamicPropertySource
    static void propiedades(DynamicPropertyRegistry registro) throws IOException {
        Path carpeta = Files.createTempDirectory("tbp-catalogo-oficial");
        PostgresPruebas.registrar(registro);
        registro.add("planner.postgresql.reinicio-pruebas", () -> "false");
        registro.add("planner.servidor.activo", () -> "true");
        registro.add("planner.fecha-fija", () -> "2026-11-05");
        registro.add("planner.carpeta-usuario", carpeta::toString);
        registro.add("planner.postgresql.usuario-email", () -> "nadie@ejemplo.local");
    }

    @LocalServerPort
    int puerto;

    @Autowired
    ImportadorDatos importador;

    @Autowired
    CuentasPostgres cuentas;

    @Autowired
    BaseDatos bd;

    @BeforeEach
    void datos() {
        importador.reiniciar(PostgresPruebas.escenario());
        cuentas.establecerAdmin(ADMIN, "Admin del catálogo", CLAVE);
        cuentas.establecerAdmin(LAB, "Lab del catálogo", CLAVE);
        cuentas.establecerAdmin(EDITOR, "Editor del catálogo", CLAVE);
        bd.jdbc().update("UPDATE usuario SET rol = 'LabUser' WHERE email = ?", LAB);
        bd.jdbc().update("UPDATE usuario SET rol = 'Editor' WHERE email = ?", EDITOR);
    }

    // ---- utilidades ------------------------------------------------------------------------

    private NavegadorPruebas dentro(String email) {
        NavegadorPruebas n = new NavegadorPruebas(puerto);
        assertEquals(302, n.entrar(email, CLAVE).statusCode());
        return n;
    }

    private static ObjectNode cuerpo(String fichero, byte[] xlsx) {
        return JsonJs.objetoVacio().put("fichero", fichero).put("contenido", Base64.getEncoder().encodeToString(xlsx));
    }

    private static JsonNode hecho(HttpResponse<String> r) {
        assertEquals(200, r.statusCode(), r::body);
        return JsonJs.leer(r.body());
    }

    private static JsonNode previsualizar(NavegadorPruebas n, byte[] xlsx) {
        return hecho(n.json("POST", "/api/v1/proyectos/oficiales/previsualizar", cuerpo("oficial.xlsx", xlsx)));
    }

    /** Previsualiza e importa con la huella de la previsualización. */
    private static JsonNode importar(NavegadorPruebas n, byte[] xlsx) {
        JsonNode previa = previsualizar(n, xlsx);
        return hecho(n.json("POST", "/api/v1/proyectos/oficiales/importar",
                cuerpo("oficial.xlsx", xlsx).put("huella", previa.path("huella").asText())));
    }

    /** Huella de las tablas que la importación no debe tocar cuando no hay cambios. */
    private String huella() {
        return bd.jdbc().queryForObject("SELECT md5((SELECT coalesce(string_agg(ROW(p.*)::text, '|' ORDER BY p.id), '') FROM proyecto p) "
                + "|| (SELECT coalesce(string_agg(ROW(e.*)::text, '|' ORDER BY e.uid), '') FROM ensayo e) "
                + "|| (SELECT count(*)::text FROM auditoria))", String.class);
    }

    private int contar(String sql, Object... args) {
        Integer n = bd.jdbc().queryForObject(sql, Integer.class, args);
        return n == null ? -1 : n;
    }

    private static JsonNode ficha(NavegadorPruebas n, String etiqueta) {
        for (JsonNode f : n.leer("/api/v1/catalogos").path("projectItems")) {
            if (etiqueta.equals(f.path("label").asText())) {
                return f;
            }
        }
        return null;
    }

    /** Líneas de facturación de los meses, sin el texto del proyecto, por banco · ensayo · tramo. */
    private static Map<String, String> facturacion(NavegadorPruebas n, Map<String, String> proyectoDeCadaLinea) {
        Map<String, String> lineas = new TreeMap<>();
        for (String mes : MESES) {
            for (JsonNode l : n.leer("/api/v1/facturacion/hoja?mes=" + mes).path("lineas")) {
                ObjectNode copia = l.deepCopy();
                String clave = mes + "|" + l.path("banco").asText() + "|" + l.path("ensayoId").asText() + "|" + l.path("inicio").asText()
                        + "|" + l.path("fin").asText() + "|" + l.path("unidad").asText();
                proyectoDeCadaLinea.put(clave, copia.remove("proyecto").asText());
                lineas.put(clave, JsonJs.escribir(copia));
            }
        }
        return lineas;
    }

    // ---- pruebas -----------------------------------------------------------------------------

    @Test
    void previsualizarNoEscribeEImportarDosVecesNoDuplica() {
        NavegadorPruebas admin = dentro(ADMIN);
        byte[] xlsx = ExcelDePrueba.catalogo(
                new String[]{"arz-921", "ARZ-921 - V2P Visctronic - A44 heavy tractor "},
                new String[]{"00917", "00917 - Turbo Actuator - SBA"},
                new String[]{"00917", "00917 -  Turbo Actuator - SBA"},
                new String[]{"NA", "NA - Integration - 2 in 1"},
                new String[]{"89990001", "89990001 - HVCH - CX735 400V 5kW"},
                new String[]{"89990002", "89990002 - HVCH - CX735 400V 5kW"});
        String antes = huella();
        JsonNode previa = previsualizar(admin, xlsx);
        assertEquals("PREVISUALIZADO", previa.path("resultado").asText(), previa.toString());
        assertEquals(6, previa.path("recuentos").path("filas").asInt());
        assertEquals(5, previa.path("recuentos").path("validos").asInt());
        assertEquals(1, previa.path("recuentos").path("filasAgrupadas").asInt());
        assertEquals(5, previa.path("recuentos").path("crear").asInt() + previa.path("recuentos").path("conciliar").asInt(),
                "nuevos o conciliados con un proyecto del escenario");
        assertEquals(antes, huella(), "previsualizar no escribe nada");
        assertFalse(admin.leer("/api/v1/catalogos").path("officialCatalog").asBoolean());

        // Otro fichero o la huella de otra previsualización: no se importa nada.
        assertEquals(422, admin.json("POST", "/api/v1/proyectos/oficiales/importar",
                cuerpo("oficial.xlsx", xlsx).put("huella", "otra")).statusCode());
        assertEquals(antes, huella());

        JsonNode r = importar(admin, xlsx);
        assertEquals("IMPORTADO", r.path("resultado").asText(), r.toString());
        assertEquals(5, contar("SELECT count(*) FROM proyecto WHERE oficial AND en_ultimo_catalogo"));
        assertEquals(1, contar("SELECT count(*) FROM proyecto WHERE oficial AND numero_proyecto = '00917' "
                + "AND titulo = 'Turbo Actuator - SBA'"), "ceros iniciales y prefijo quitado");
        assertEquals(1, contar("SELECT count(*) FROM proyecto WHERE oficial AND numero_proyecto = 'NA'"), "NA literal");
        assertEquals(2, contar("SELECT count(*) FROM proyecto WHERE oficial AND titulo = 'HVCH - CX735 400V 5kW'"),
                "mismo nombre con distinto número");
        assertEquals(1, contar("SELECT count(*) FROM auditoria WHERE entidad = 'catalogo_oficial'"));
        JsonNode catalogos = admin.leer("/api/v1/catalogos");
        assertTrue(catalogos.path("officialCatalog").asBoolean());
        assertEquals("oficial.xlsx", catalogos.path("officialImport").path("file").asText());
        JsonNode ara = ficha(admin, "ARZ-921 - V2P Visctronic - A44 heavy tractor");
        assertNotNull(ara);
        assertTrue(ara.path("official").asBoolean());
        assertTrue(ara.path("inLastCatalog").asBoolean());

        // El mismo Excel otra vez: nada que hacer y nada cambia.
        String despues = huella();
        JsonNode otraVez = previsualizar(admin, xlsx);
        assertEquals("SIN_CAMBIOS", otraVez.path("resultado").asText(), otraVez.toString());
        assertEquals(5, otraVez.path("recuentos").path("sinCambios").asInt());
        assertEquals("SIN_CAMBIOS", importar(admin, xlsx).path("resultado").asText());
        assertEquals(despues, huella(), "reimportar el mismo Excel no cambia nada (ni duplica)");
        assertEquals(5, contar("SELECT count(*) FROM proyecto WHERE oficial"));
    }

    @Test
    void losNumerosConDosDescripcionesSeOmiten() {
        NavegadorPruebas admin = dentro(ADMIN);
        // Primero 10606 llega bien y se importa.
        importar(admin, ExcelDePrueba.catalogo(new String[]{"10606", "10606 - EGR Module - Gamma2 1.5L MPI"}));
        // Después llega con dos descripciones, junto con otro número que llega bien y una fila sin número.
        byte[] xlsx = ExcelDePrueba.catalogo(
                new String[]{"10606", "10606 - EGR Module - Gamma2 1.5L MPI"},
                new String[]{"10606", "10606 - EGR Cooler - Gamma 2 1.5L MPI"},
                new String[]{"10607", "10607 - Uno - A"},
                new String[]{"10607", "10607 - Otro - B"},
                new String[]{"", "Fila sin número"},
                new String[]{"77001", "77001 - Bueno"});
        JsonNode previa = previsualizar(admin, xlsx);
        assertEquals("PREVISUALIZADO", previa.path("resultado").asText(), previa.toString());
        assertFalse(previa.path("bloqueado").asBoolean(), "lo omitido no bloquea");
        assertEquals(2, previa.path("recuentos").path("conflictos").asInt());
        assertEquals(5, previa.path("recuentos").path("filasOmitidas").asInt());
        assertEquals(1, previa.path("recuentos").path("oficialesOmitidos").asInt());
        assertEquals("10606", previa.path("conflictos").get(0).path("numero").asText());
        assertEquals(0, previa.path("recuentos").path("ausentes").asInt(), "un oficial omitido no se marca como ausente");
        JsonNode r = hecho(admin.json("POST", "/api/v1/proyectos/oficiales/importar",
                cuerpo("oficial.xlsx", xlsx).put("huella", previa.path("huella").asText())));
        assertEquals("IMPORTADO", r.path("resultado").asText(), r.toString());
        assertEquals(1, contar("SELECT count(*) FROM proyecto WHERE oficial AND numero_proyecto = '77001'"), "lo bueno se importa");
        assertEquals(0, contar("SELECT count(*) FROM proyecto WHERE numero_proyecto = '10607'"), "el número con dos nombres no se crea");
        assertEquals(1, contar("SELECT count(*) FROM proyecto WHERE oficial AND numero_proyecto = '10606' "
                + "AND titulo = 'EGR Module - Gamma2 1.5L MPI' AND en_ultimo_catalogo"), "el oficial omitido se conserva tal cual");
    }

    @Test
    void permisos() {
        byte[] xlsx = ExcelDePrueba.catalogo(new String[]{"77001", "77001 - Bueno"});
        assertEquals(403, dentro(EDITOR).json("POST", "/api/v1/proyectos/oficiales/previsualizar", cuerpo("x.xlsx", xlsx)).statusCode());
        NavegadorPruebas lab = dentro(LAB);
        assertEquals("IMPORTADO", importar(lab, xlsx).path("resultado").asText(), "Admin o Lab User, como la lista de proyectos");
        assertEquals(422, lab.json("POST", "/api/v1/proyectos/oficiales/previsualizar",
                JsonJs.objetoVacio().put("fichero", "x.xlsx").put("contenido", "%%%")).statusCode());
    }

    @Test
    void concilaConLosProyectosQueYaHabiaSinCambiarLaFacturacion() {
        NavegadorPruebas admin = dentro(ADMIN);
        Map<String, String> proyectoAntes = new HashMap<>();
        Map<String, String> facturacionAntes = facturacion(admin, proyectoAntes);
        assertFalse(facturacionAntes.isEmpty(), "el escenario tiene ensayos facturados");

        // Un proyecto facturado con número propio y único (sin otros proyectos con ese número).
        JsonNode catalogos = admin.leer("/api/v1/catalogos");
        JsonNode elegido = null;
        for (String etiqueta : new java.util.LinkedHashSet<>(proyectoAntes.values())) {
            JsonNode f = ficha(admin, etiqueta);
            if (f == null || f.path("number").asText().isEmpty() || f.path("numberInName").asBoolean()) {
                continue;
            }
            String numero = f.path("number").asText();
            int mismos = 0;
            for (JsonNode o : catalogos.path("projectItems")) {
                String suNumero = o.path("number").asText();
                if (suNumero.equals(numero) || NombresProyecto.numeroLargo(suNumero).equals(numero) || o.path("label").asText().startsWith(numero)) {
                    mismos++;
                }
            }
            if (mismos == 1 && contar("SELECT count(*) FROM ensayo WHERE proyecto = ? AND cerrado", etiqueta) > 0) {
                elegido = f;
                break;
            }
        }
        assertNotNull(elegido, "el escenario tiene un proyecto facturado con ensayos cerrados y número único");
        long id = elegido.path("id").asLong();
        String numero = elegido.path("number").asText();
        String anterior = elegido.path("label").asText();
        String nueva = numero + " - Nombre oficial D70";
        String orden = bd.jdbc().queryForObject("SELECT coalesce(orden_facturacion, '') FROM proyecto WHERE id = ?", String.class, id);
        int abiertos = contar("SELECT count(*) FROM ensayo WHERE proyecto = ? AND NOT cerrado", anterior);
        int cerrados = contar("SELECT count(*) FROM ensayo WHERE proyecto = ? AND cerrado", anterior);

        // Ambigüedades: dos históricos con el mismo número y uno con el mismo nombre que un oficial nuevo.
        bd.jdbc().update("INSERT INTO proyecto (titulo, numero_proyecto) VALUES ('Ambiguo A', '77777'), ('Ambiguo B', '77777'), "
                + "('Nombre compartido D70', NULL)");
        byte[] xlsx = ExcelDePrueba.catalogo(
                new String[]{numero, numero + " - Nombre oficial D70"},
                new String[]{"77777", "77777 - Oficial ambiguo"},
                new String[]{"66666", "66666 - Nombre compartido D70"});
        JsonNode previa = previsualizar(admin, xlsx);
        assertEquals(1, previa.path("recuentos").path("conciliar").asInt(), previa.toString());
        assertEquals(id, previa.path("conciliar").get(0).path("id").asLong());
        assertEquals(abiertos + cerrados, previa.path("recuentos").path("ensayos").asInt());
        assertEquals("77777", previa.path("ambiguos").get(0).path("numero").asText());
        assertEquals(2, previa.path("ambiguos").get(0).path("candidatos").size());
        assertEquals("66666", previa.path("porNombre").get(0).path("numero").asText());

        JsonNode r = hecho(admin.json("POST", "/api/v1/proyectos/oficiales/importar",
                cuerpo("oficial.xlsx", xlsx).put("huella", previa.path("huella").asText())));
        assertEquals(abiertos + cerrados, r.path("ensayosActualizados").asInt(), r.toString());

        // Mismo id, ahora oficial, con su orden de facturación.
        assertEquals(1, contar("SELECT count(*) FROM proyecto WHERE id = ? AND oficial AND numero_proyecto = ? "
                + "AND titulo = 'Nombre oficial D70' AND coalesce(orden_facturacion, '') = ?", id, numero, orden));
        assertEquals(0, contar("SELECT count(*) FROM ensayo WHERE proyecto = ?", anterior));
        assertEquals(abiertos, contar("SELECT count(*) FROM ensayo WHERE proyecto = ? AND NOT cerrado", nueva));
        assertEquals(cerrados, contar("SELECT count(*) FROM ensayo WHERE proyecto = ? AND cerrado", nueva));
        assertEquals(abiertos + cerrados, contar("SELECT count(*) FROM ensayo WHERE data_json LIKE ?",
                "%\"project\":" + JsonJs.escribir(com.fasterxml.jackson.databind.node.TextNode.valueOf(nueva)) + "%"));
        // Ambiguos y coincidencias por nombre: se conservan, sin resolver.
        assertEquals(2, contar("SELECT count(*) FROM proyecto WHERE NOT oficial AND numero_proyecto = '77777'"));
        assertEquals(1, contar("SELECT count(*) FROM proyecto WHERE oficial AND numero_proyecto = '77777'"));
        assertEquals(1, contar("SELECT count(*) FROM proyecto WHERE NOT oficial AND titulo = 'Nombre compartido D70'"));
        assertEquals(1, contar("SELECT count(*) FROM proyecto WHERE oficial AND titulo = 'Nombre compartido D70'"));
        JsonNode ambiguo = null;
        for (JsonNode f : admin.leer("/api/v1/catalogos").path("projectItems")) {
            if ("Ambiguo A".equals(f.path("name").asText())) {
                ambiguo = f;
            }
        }
        assertNotNull(ambiguo);
        assertTrue(ambiguo.path("sameNumberAsOfficial").asBoolean(), "marcado para revisarlo");

        // La facturación da lo mismo: solo cambia el texto del proyecto conciliado.
        Map<String, String> proyectoDespues = new HashMap<>();
        Map<String, String> facturacionDespues = facturacion(admin, proyectoDespues);
        assertEquals(facturacionAntes, facturacionDespues, "importes, órdenes y tramos iguales");
        for (Map.Entry<String, String> e : proyectoAntes.entrySet()) {
            assertEquals(e.getValue().equals(anterior) ? nueva : e.getValue(), proyectoDespues.get(e.getKey()), e.getKey());
        }

        // Nueva descripción en el Excel: se renombra el oficial y sus ensayos; la facturación sigue igual.
        byte[] otra = ExcelDePrueba.catalogo(
                new String[]{numero, numero + " - Nombre oficial D70 bis"},
                new String[]{"77777", "77777 - Oficial ambiguo"},
                new String[]{"66666", "66666 - Nombre compartido D70"});
        JsonNode renombrado = importar(admin, otra);
        assertEquals(1, renombrado.path("recuentos").path("actualizar").asInt(), renombrado.toString());
        assertEquals(abiertos + cerrados, contar("SELECT count(*) FROM ensayo WHERE proyecto = ?", numero + " - Nombre oficial D70 bis"));
        Map<String, String> proyectoFinal = new HashMap<>();
        assertEquals(facturacionAntes, facturacion(admin, proyectoFinal));
        assertEquals(1, contar("SELECT count(*) FROM proyecto WHERE id = ? AND coalesce(orden_facturacion, '') = ?", id, orden),
                "la importación nunca toca la orden de facturación");
    }

    @Test
    void losOficialesQueDejanDeVenirSeConservan() {
        NavegadorPruebas admin = dentro(ADMIN);
        importar(admin, ExcelDePrueba.catalogo(new String[]{"77001", "77001 - Uno"}, new String[]{"77002", "77002 - Dos"}));
        JsonNode sinDos = importar(admin, ExcelDePrueba.catalogo(new String[]{"77001", "77001 - Uno"}));
        assertEquals(1, sinDos.path("recuentos").path("ausentes").asInt(), sinDos.toString());
        assertEquals(1, contar("SELECT count(*) FROM proyecto WHERE oficial AND numero_proyecto = '77002' AND NOT en_ultimo_catalogo"));
        assertFalse(ficha(admin, "77002 - Dos").path("inLastCatalog").asBoolean());
        JsonNode vuelve = importar(admin, ExcelDePrueba.catalogo(new String[]{"77001", "77001 - Uno"}, new String[]{"77002", "77002 - Dos"}));
        assertEquals(1, vuelve.path("recuentos").path("vuelven").asInt(), vuelve.toString());
        assertTrue(ficha(admin, "77002 - Dos").path("inLastCatalog").asBoolean());
        assertEquals(2, contar("SELECT count(*) FROM proyecto WHERE oficial"));
    }

    @Test
    void losOficialesNoSeEditanNiSeBorranAMano() {
        NavegadorPruebas admin = dentro(ADMIN);
        importar(admin, ExcelDePrueba.catalogo(new String[]{"77001", "77001 - Uno"}));
        JsonNode uno = ficha(admin, "77001 - Uno");
        assertNotNull(uno);
        assertEquals(422, admin.json("PUT", "/api/v1/proyectos/editar", JsonJs.objetoVacio().put("id", uno.path("id").asLong())
                .put("nombre", "Otro").put("numero", "77001").put("anteriorNombre", "Uno").put("anteriorNumero", "77001")).statusCode());
        assertEquals(422, admin.json("PUT", "/api/v1/proyectos/numero", JsonJs.objetoVacio().put("proyecto", "77001 - Uno")
                .put("numero", "1").put("anterior", "77001")).statusCode());

        // Guardar la lista sin el oficial no lo borra; su Billing order sí se guarda (Admin); un alta a mano no entra.
        JsonNode catalogos = admin.leer("/api/v1/catalogos");
        ArrayNode proyectos = JsonJs.mapper().createArrayNode();
        ObjectNode ordenes = JsonJs.objetoVacio();
        catalogos.path("projects").forEach(p -> {
            if (!"77001 - Uno".equals(p.asText())) {
                proyectos.add(p.asText());
            }
        });
        int historicos = contar("SELECT count(*) FROM proyecto WHERE NOT oficial");
        proyectos.add("Proyecto escrito a mano D70");
        ObjectNode guardar = JsonJs.objetoVacio();
        guardar.set("projects", proyectos);
        guardar.set("benches", catalogos.path("benches"));
        JsonNode r = hecho(admin.json("PUT", "/api/v1/catalogos", guardar));
        assertEquals(1, r.path("projects").path("officialKept").asInt(), r.toString());
        assertEquals(1, r.path("projects").path("ignoredNew").asInt(), r.toString());
        assertEquals(1, contar("SELECT count(*) FROM proyecto WHERE oficial AND numero_proyecto = '77001'"));
        assertEquals(historicos, contar("SELECT count(*) FROM proyecto WHERE NOT oficial"));

        proyectos.add("77001 - Uno");
        catalogos.path("projectOrders").fields().forEachRemaining(e -> ordenes.put(e.getKey(), e.getValue().asText()));
        ordenes.put("77001 - Uno", "463B000777");
        guardar.set("projects", proyectos);
        guardar.set("projectOrders", ordenes);
        JsonNode conOrden = hecho(admin.json("PUT", "/api/v1/catalogos", guardar));
        assertEquals(1, conOrden.path("projects").path("officialOrders").asInt(), conOrden.toString());
        assertEquals("463B000777", bd.jdbc().queryForObject("SELECT orden_facturacion FROM proyecto WHERE numero_proyecto = '77001' "
                + "AND oficial", String.class));
        assertEquals("463B000777", admin.leer("/api/v1/catalogos").path("projectOrders").path("77001 - Uno").asText());
        // La importación siguiente no la toca.
        importar(admin, ExcelDePrueba.catalogo(new String[]{"77001", "77001 - Uno renombrado"}));
        assertEquals("463B000777", bd.jdbc().queryForObject("SELECT orden_facturacion FROM proyecto WHERE numero_proyecto = '77001' "
                + "AND oficial", String.class));
    }

    @Test
    void lasAsignacionesNuevasUsanProyectosOficiales() {
        NavegadorPruebas admin = dentro(ADMIN);
        Map<String, Object> ensayo = bd.jdbc().queryForMap("SELECT uid, banco, coalesce(proyecto, '') AS proyecto FROM ensayo "
                + "WHERE NOT cerrado AND banco IS NOT NULL ORDER BY uid LIMIT 1");
        String ruta = "/api/v1/bancos/" + URLEncoder.encode((String) ensayo.get("banco"), StandardCharsets.UTF_8).replace("+", "%20")
                + "/ensayos/" + URLEncoder.encode((String) ensayo.get("uid"), StandardCharsets.UTF_8) + "/campos";
        // Sin catálogo oficial: como siempre, cualquier texto.
        assertEquals(200, admin.json("POST", ruta, campo("project", "Texto libre antes del catálogo")).statusCode());
        importar(admin, ExcelDePrueba.catalogo(new String[]{"77001", "77001 - Uno"}));
        // Con catálogo oficial: un proyecto nuevo tiene que ser oficial.
        HttpResponse<String> libre = admin.json("POST", ruta, campo("project", "Otro texto libre"));
        assertEquals(422, libre.statusCode(), libre.body());
        assertEquals("Texto libre antes del catálogo", bd.jdbc().queryForObject("SELECT proyecto FROM ensayo WHERE uid = ?", String.class,
                ensayo.get("uid")));
        // El ensayo histórico se sigue editando en sus demás campos (y se puede dejar su proyecto como está).
        assertEquals(200, admin.json("POST", ruta, campo("comments", "comentario D70")).statusCode());
        assertEquals(200, admin.json("POST", ruta, campo("project", "Texto libre antes del catálogo")).statusCode());
        assertEquals(200, admin.json("POST", ruta, campo("project", "77001 - Uno")).statusCode());
        assertEquals("77001 - Uno", bd.jdbc().queryForObject("SELECT proyecto FROM ensayo WHERE uid = ?", String.class, ensayo.get("uid")));
        assertEquals(200, admin.json("POST", ruta, campo("project", "")).statusCode(), "quitar el proyecto se admite");
        assertNull(bd.jdbc().queryForObject("SELECT nullif(proyecto, '') FROM ensayo WHERE uid = ?", String.class, ensayo.get("uid")));
    }

    private static ObjectNode campo(String nombre, String valor) {
        ObjectNode c = JsonJs.objetoVacio().put("forzar", true);
        c.putArray("cambios").addObject().put("campo", nombre).put("valor", valor);
        return c;
    }
}
