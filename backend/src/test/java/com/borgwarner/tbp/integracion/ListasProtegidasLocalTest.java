package com.borgwarner.tbp.integracion;

import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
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
import static org.junit.jupiter.api.Assertions.assertNotEquals;

/** Un fichero de configuración local ilegible impide guardar sobre la última lectura válida. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ListasProtegidasLocalTest {

    private static Path carpeta;

    @DynamicPropertySource
    static void propiedades(DynamicPropertyRegistry registro) throws IOException {
        carpeta = Files.createTempDirectory("tbp-listas");
        registro.add("planner.almacen", () -> "local");
        registro.add("planner.fecha-fija", () -> "2026-11-05");
        registro.add("planner.carpeta-usuario", () -> carpeta.toString());
        registro.add("planner.local.carpeta-datos", () -> carpeta.resolve("datos").toString());
        registro.add("planner.local.escenario-inicial", () -> escenario().toString());
        registro.add("planner.local.reiniciar-al-arrancar", () -> "true");
        registro.add("planner.local.usuario-email", () -> "usuario01@ejemplo.local");
    }

    private static Path escenario() {
        return Path.of(System.getProperty("escenarios.dir", "../datos/escenarios"), "base-postgresql");
    }

    @LocalServerPort
    int puerto;

    @Autowired
    TestRestTemplate http;

    private static Path datos(String fichero) {
        return carpeta.resolve("datos").resolve(fichero);
    }

    private ResponseEntity<JsonNode> post(String ruta, JsonNode cuerpo) {
        HttpHeaders cabeceras = new HttpHeaders();
        cabeceras.setContentType(MediaType.APPLICATION_JSON);
        return http.postForEntity("http://127.0.0.1:" + puerto + ruta,
                new HttpEntity<>(cuerpo == null ? "{}" : JsonJs.escribir(cuerpo), cabeceras), JsonNode.class);
    }

    /** Configuración actual con un proyecto menos (un cambio normal). */
    private ObjectNode configuracionSinUnProyecto() throws IOException {
        ObjectNode cfg = (ObjectNode) JsonJs.mapper().readTree(datos("configuracion.json").toFile());
        ((ArrayNode) cfg.get("projects")).remove(0);
        return cfg;
    }

    @Test
    void lecturaFallidaAnulaLaAnterior() throws IOException {
        assertEquals(200, post("/api/load_config", null).getStatusCode().value());
        ObjectNode cfg = configuracionSinUnProyecto();
        Files.writeString(datos("configuracion.json"), "{ esto no es JSON");
        assertNotEquals(200, post("/api/load_config", null).getStatusCode().value());
        assertEquals(412, post("/api/save_config", cfg).getStatusCode().value());
        assertEquals("{ esto no es JSON", Files.readString(datos("configuracion.json")));
    }
}
