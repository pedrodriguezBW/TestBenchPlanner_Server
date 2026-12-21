package com.borgwarner.tbp.integracion;

import com.borgwarner.tbp.TestBenchPlannerApplication;
import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.borgwarner.tbp.postgresql.PostgresPruebas;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Integración del backend con PostgreSQL: API compatible con la 4.9.4,
 * API nueva, control de concurrencia (409) y roles.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ApiPostgresTest {

    @DynamicPropertySource
    static void propiedades(DynamicPropertyRegistry registro) throws IOException {
        Path carpeta = Files.createTempDirectory("tbp-prueba");
        PostgresPruebas.registrar(registro);
        registro.add("planner.fecha-fija", () -> "2026-11-05");
        registro.add("planner.carpeta-usuario", carpeta::toString);
        registro.add("planner.local.escenario-inicial", () -> PostgresPruebas.escenario().toString());
        registro.add("planner.local.reiniciar-al-arrancar", () -> "true");
        // usuario01 es Admin en el escenario anonimizado
        registro.add("planner.postgresql.usuario-email", () -> "usuario01@ejemplo.local");
    }

    @LocalServerPort
    int puerto;

    @Autowired
    TestRestTemplate http;

    @BeforeEach
    void reiniciar() {
        HttpHeaders cabeceras = new HttpHeaders();
        cabeceras.setContentType(MediaType.APPLICATION_JSON);
        String cuerpo = JsonJs.escribir(JsonJs.objetoVacio().put("fecha", "2026-11-05").put("email", "usuario01@ejemplo.local"));
        assertEquals(200, http.postForEntity("http://127.0.0.1:" + puerto + "/api/v1/local/reinicio",
                new HttpEntity<>(cuerpo, cabeceras), String.class).getStatusCode().value());
    }

    private ResponseEntity<JsonNode> post(String ruta, Object cuerpo) {
        HttpHeaders cabeceras = new HttpHeaders();
        cabeceras.setContentType(MediaType.APPLICATION_JSON);
        return http.postForEntity("http://127.0.0.1:" + puerto + ruta,
                new HttpEntity<>(cuerpo == null ? "{}" : JsonJs.escribir((JsonNode) cuerpo), cabeceras), JsonNode.class);
    }

    @Test
    void apiCompatibleLeeLoMismoQueElEscenario() {
        ResponseEntity<JsonNode> r = post("/api/load", null);
        assertEquals(200, r.getStatusCode().value());
        assertEquals(8, r.getBody().size());
        assertEquals("2026-11-05", http.getForObject("http://127.0.0.1:" + puerto + "/api/v1/planificacion", JsonNode.class).path("hoy").asText());
    }

    @Test
    void whoamiDaElRolDeLaLista() {
        JsonNode yo = post("/api/whoami", null).getBody();
        assertEquals("usuario01@ejemplo.local", yo.path("email").asText());
        assertEquals("admin", yo.path("role").asText());
    }

    @Test
    void edicionConVersionYConflicto() {
        JsonNode vista = http.getForObject("http://127.0.0.1:" + puerto + "/api/v1/planificacion", JsonNode.class);
        JsonNode md2 = vista.path("bancos").path("MD2");
        String id = md2.get(1).path("id").asText();
        String version = md2.get(1).path("version").asText();

        ObjectNode cambio = JsonJs.objetoVacio().put("version", version);
        cambio.putArray("cambios").addObject().put("campo", "comments").put("valor", "Primero");
        ResponseEntity<JsonNode> r1 = post("/api/v1/bancos/MD2/ensayos/" + id + "/campos", cambio);
        assertEquals(200, r1.getStatusCode().value());

        // Segundo usuario con la versión antigua: conflicto, no se pisa.
        ObjectNode otro = JsonJs.objetoVacio().put("version", version);
        otro.putArray("cambios").addObject().put("campo", "comments").put("valor", "Segundo");
        ResponseEntity<JsonNode> r2 = post("/api/v1/bancos/MD2/ensayos/" + id + "/campos", otro);
        assertEquals(409, r2.getStatusCode().value());
        assertEquals("Primero", r2.getBody().path("filas").get(0).path("datos").path("comments").asText());

        // «Guardar la mía encima»
        otro.put("forzar", true);
        ResponseEntity<JsonNode> r3 = post("/api/v1/bancos/MD2/ensayos/" + id + "/campos", otro);
        assertEquals(200, r3.getStatusCode().value());
        JsonNode md2Final = r3.getBody().path("vista").path("bancos").path("MD2");
        assertEquals("Segundo", md2Final.get(1).path("datos").path("comments").asText());
    }

    @Test
    void reglaDeNegocioDevuelve422() {
        JsonNode vista = http.getForObject("http://127.0.0.1:" + puerto + "/api/v1/planificacion", JsonNode.class);
        JsonNode primero = vista.path("bancos").path("MD2").get(0);
        ObjectNode cambio = JsonJs.objetoVacio().put("version", primero.path("version").asText());
        cambio.putArray("cambios").addObject().put("campo", "trueEnd").put("valor", "2026-01-01");
        ResponseEntity<JsonNode> r = post("/api/v1/bancos/MD2/ensayos/" + primero.path("id").asText() + "/campos", cambio);
        assertEquals(422, r.getStatusCode().value());
        assertTrue(r.getBody().path("mensaje").asText().contains("anterior al arranque real"));
    }

    @Test
    void interfazClasicaSeSirve() {
        String html = http.getForObject("http://127.0.0.1:" + puerto + "/clasico", String.class);
        assertTrue(html.contains("BW_APP_MARKER"));
    }

    @Test
    void saludFueraDelServidor() {
        // Hito S4: local = sin base que comprobar; en ApiPostgresTest, PostgreSQL alcanzable.
        ResponseEntity<JsonNode> r = http.getForEntity("http://127.0.0.1:" + puerto + "/api/v1/salud", JsonNode.class);
        assertEquals(200, r.getStatusCode().value());
        assertEquals("ok", r.getBody().path("estado").asText());
        assertEquals(TestBenchPlannerApplication.VERSION, r.getBody().path("version").asText());
        boolean postgres = "postgresql".equals(r.getBody().path("almacen").asText());
        assertEquals(postgres ? "ok" : "no-aplica", r.getBody().path("baseDatos").asText());
        assertEquals(false, r.getBody().path("modoServidor").asBoolean());
    }
}
