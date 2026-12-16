package com.borgwarner.tbp.integracion;

import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.borgwarner.tbp.infraestructura.postgresql.BaseDatos;
import com.borgwarner.tbp.infraestructura.postgresql.CuentasPostgres;
import com.borgwarner.tbp.postgresql.PostgresPruebas;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Modo servidor tras la retirada de Timing R&T: no queda API ni perfiles del
 * módulo, la página de entrada ya no guarda enlaces de Timing, la gestión de
 * usuarios y cuentas sigue igual (también si una interfaz antigua aún envía
 * «timingRoles») y el cambio de nombre o número de un proyecto se sigue
 * aplicando a sus ensayos abiertos y cerrados.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class RetiradaTimingPostgresTest {

    private static final String ADMIN = "admin-retirada@ejemplo.local";
    private static final String LECTOR = "lector-retirada@ejemplo.local";
    private static final String CLAVE = "Clave-de-prueba-1";

    @LocalServerPort int puerto;
    @Autowired BaseDatos bd;
    @Autowired CuentasPostgres cuentas;

    @DynamicPropertySource
    static void propiedades(DynamicPropertyRegistry registro) throws IOException {
        PostgresPruebas.registrar(registro);
        Path carpeta = Files.createTempDirectory("tbp-retirada-timing");
        registro.add("planner.carpeta-usuario", carpeta::toString);
        registro.add("planner.servidor.activo", () -> "true");
        registro.add("planner.postgresql.reinicio-pruebas", () -> "false");
        registro.add("planner.fecha-fija", () -> "2026-12-16");
    }

    @BeforeAll
    void preparar() {
        cuentas.establecerAdmin(ADMIN, "Admin de la retirada", CLAVE);
        cuentas.establecerAdmin(LECTOR, "Lector de la retirada", CLAVE);
        bd.jdbc().update("UPDATE usuario SET rol = 'ReadOnly' WHERE email = ?", LECTOR);
    }

    @Test
    void noQuedaApiNiPerfilesDeTiming() {
        var admin = entrar(ADMIN);
        JsonNode sesion = admin.leer("/api/v1/sesion");
        assertTrue(sesion.path("modoServidor").asBoolean(), sesion.toString());
        assertEquals("admin", sesion.path("rol").asText());
        assertFalse(sesion.has("timingRoles"), sesion.toString());
        for (JsonNode u : admin.leer("/api/v1/usuarios")) {
            assertFalse(u.has("timingRoles"), u.toString());
        }
        for (String ruta : List.of("/api/v1/timing/opciones", "/api/v1/timing/tareas?vista=planificacion",
                "/api/v1/timing/tareas/1", "/api/v1/timing/vinculacion")) {
            sinRuta(admin.get(ruta), ruta);
        }
        for (String ruta : List.of("/api/v1/timing/tareas", "/api/v1/timing/orden-diario", "/api/v1/timing/vinculos",
                "/api/v1/timing/importacion?simular=true")) {
            sinRuta(admin.json("POST", ruta, JsonJs.objetoVacio()), ruta);
        }
        sinRuta(admin.json("PUT", "/api/v1/timing/equipos", JsonJs.objetoVacio()), "/api/v1/timing/equipos");
        // La página de entrada ya no recuerda enlaces de Timing.
        HttpResponse<String> entrada = new NavegadorPruebas(puerto).get("/login");
        assertEquals(200, entrada.statusCode());
        assertFalse(entrada.body().toLowerCase().contains("timing"), entrada.body());
        assertEquals(0, bd.jdbc().queryForObject("SELECT count(*) FROM pg_class WHERE relnamespace = "
                + "(SELECT oid FROM pg_namespace WHERE nspname = current_schema()) AND relname LIKE 'timing\\_%'", Integer.class));
    }

    @Test
    void laGestionDeUsuariosYCuentasSigueIgual() {
        var admin = entrar(ADMIN);
        ArrayNode usuarios = (ArrayNode) admin.leer("/api/v1/usuarios");
        ObjectNode lector = null;
        for (JsonNode u : usuarios) {
            if (LECTOR.equals(u.path("email").asText())) lector = (ObjectNode) u;
        }
        assertNotNull(lector);
        // Una interfaz antigua aún abierta puede enviar «timingRoles»: se ignora y se guarda lo demás.
        lector.put("responsibleName", "L. Retirada");
        lector.putArray("timingRoles").add("tecnico");
        hecho(admin.json("PUT", "/api/v1/usuarios", JsonJs.objetoVacio().set("users", usuarios)));
        JsonNode guardado = null;
        for (JsonNode u : admin.leer("/api/v1/usuarios")) {
            if (LECTOR.equals(u.path("email").asText())) guardado = u;
        }
        assertNotNull(guardado);
        assertEquals("L. Retirada", guardado.path("responsibleName").asText());
        assertEquals("readonly", guardado.path("role").asText());
        assertFalse(guardado.has("timingRoles"));
        // Su cuenta sigue: entra y la sesión muestra su rol del Planner.
        assertEquals(1, bd.jdbc().queryForObject("SELECT count(*) FROM credencial WHERE email = ?", Integer.class, LECTOR));
        var lectorDentro = entrar(LECTOR);
        assertEquals("readonly", lectorDentro.leer("/api/v1/sesion").path("rol").asText());
        estado(403, lectorDentro.json("PUT", "/api/v1/usuarios", JsonJs.objetoVacio().set("users", usuarios)));
    }

    @Test
    void renombrarUnProyectoActualizaLosEnsayosAbiertosYCerrados() {
        var admin = entrar(ADMIN);
        long proyecto = bd.jdbc().queryForObject("INSERT INTO proyecto (titulo, numero_proyecto) "
                + "VALUES ('Renombre de prueba', '80000999') RETURNING id", Long.class);
        String abierto = "{\"uid\":\"rrenomb1\",\"project\":\"80000999 - Renombre de prueba\",\"comments\":\"sin cambios\"}";
        String cerrado = "{\"uid\":\"rrenomb2\",\"project\":\"80000999 - Renombre de prueba\",\"done\":true,\"comments\":\"cerrado\"}";
        bd.jdbc().update("INSERT INTO ensayo (uid, data_json, proyecto, cerrado) VALUES "
                + "('rrenomb1', ?, '80000999 - Renombre de prueba', false), ('rrenomb2', ?, '80000999 - Renombre de prueba', true)",
                abierto, cerrado);
        try {
            JsonNode catalogos = admin.leer("/api/v1/catalogos");
            assertTrue(catalogos.path("projects").toString().contains("\"80000999 - Renombre de prueba\""));
            JsonNode ficha = buscar(catalogos.path("projectItems"), "id", String.valueOf(proyecto));
            assertNotNull(ficha);
            assertEquals("Renombre de prueba", ficha.path("name").asText());
            assertEquals("80000999", ficha.path("number").asText());

            // El nombre no puede llevar el número, ni repetir el de otro proyecto; Read only no puede editar.
            estado(422, admin.json("PUT", "/api/v1/proyectos/editar", objeto().put("id", proyecto).put("nombre", "81000 - Otro")
                    .put("numero", "80000999").put("anteriorNombre", "Renombre de prueba").put("anteriorNumero", "80000999")));
            bd.jdbc().update("INSERT INTO proyecto (titulo) VALUES ('Nombre ocupado de prueba')");
            estado(422, admin.json("PUT", "/api/v1/proyectos/editar", objeto().put("id", proyecto)
                    .put("nombre", "Nombre ocupado de prueba").put("numero", "80000999")
                    .put("anteriorNombre", "Renombre de prueba").put("anteriorNumero", "80000999")));
            estado(403, entrar(LECTOR).json("PUT", "/api/v1/proyectos/editar", objeto().put("id", proyecto)
                    .put("nombre", "X").put("numero", "").put("anteriorNombre", "Renombre de prueba").put("anteriorNumero", "80000999")));

            JsonNode r = hecho(admin.json("PUT", "/api/v1/proyectos/editar", objeto().put("id", proyecto)
                    .put("nombre", "Renombrado de prueba").put("numero", "81000")
                    .put("anteriorNombre", "Renombre de prueba").put("anteriorNumero", "80000999")));
            assertEquals("80001000 - Renombrado de prueba", r.path("label").asText());
            assertEquals(2, r.path("tests").asInt(), r.toString());
            assertFalse(r.has("timingTasks"), r.toString());
            // Cada ensayo solo cambia en «project» (el resto del texto se conserva tal cual).
            assertEquals(abierto.replace("80000999 - Renombre de prueba", "80001000 - Renombrado de prueba"),
                    bd.jdbc().queryForObject("SELECT data_json FROM ensayo WHERE uid = 'rrenomb1'", String.class));
            assertEquals(cerrado.replace("80000999 - Renombre de prueba", "80001000 - Renombrado de prueba"),
                    bd.jdbc().queryForObject("SELECT data_json FROM ensayo WHERE uid = 'rrenomb2'", String.class));
            assertEquals(2, bd.jdbc().queryForObject("SELECT count(*) FROM ensayo WHERE uid IN ('rrenomb1', 'rrenomb2') "
                    + "AND proyecto = '80001000 - Renombrado de prueba'", Integer.class));
            assertEquals(proyecto, (long) bd.jdbc().queryForObject("SELECT id FROM proyecto WHERE titulo = 'Renombrado de prueba' "
                    + "AND numero_proyecto = '80001000'", Long.class));
            assertTrue(admin.leer("/api/v1/catalogos").path("projects").toString().contains("\"80001000 - Renombrado de prueba\""));
            assertTrue(bd.jdbc().queryForObject("SELECT count(*) FROM auditoria WHERE entidad = 'proyecto' "
                    + "AND clave = '80001000 - Renombrado de prueba'", Integer.class) >= 1);
            // Con los datos ya vistos: «El proyecto ha cambiado».
            estado(422, admin.json("PUT", "/api/v1/proyectos/editar", objeto().put("id", proyecto).put("nombre", "Otro nombre")
                    .put("numero", "").put("anteriorNombre", "Renombre de prueba").put("anteriorNumero", "80000999")));
        } finally {
            bd.jdbc().update("DELETE FROM ensayo WHERE uid IN ('rrenomb1', 'rrenomb2')");
        }
    }

    private static void sinRuta(HttpResponse<String> r, String ruta) {
        assertTrue(r.statusCode() == 404 || r.statusCode() == 405, ruta + " → " + r.statusCode() + " " + r.body());
    }

    private static JsonNode buscar(JsonNode lista, String campo, String valor) {
        for (JsonNode n : lista) {
            if (valor.equals(n.path(campo).asText())) return n;
        }
        return null;
    }

    private NavegadorPruebas entrar(String email) {
        var n = new NavegadorPruebas(puerto);
        estado(302, n.entrar(email, CLAVE));
        return n;
    }

    private static ObjectNode objeto() {
        return JsonJs.objetoVacio();
    }

    private static JsonNode hecho(HttpResponse<String> r) {
        estado(200, r);
        return JsonJs.leer(r.body());
    }

    private static void estado(int esperado, HttpResponse<String> r) {
        assertEquals(esperado, r.statusCode(), r::body);
    }
}
