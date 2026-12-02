package com.borgwarner.tbp.integracion;

import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.borgwarner.tbp.infraestructura.postgresql.BaseDatos;
import com.borgwarner.tbp.infraestructura.postgresql.CuentasPostgres;
import com.borgwarner.tbp.infraestructura.postgresql.ImportadorDatos;
import com.borgwarner.tbp.postgresql.PostgresPruebas;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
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
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Aprobaciones gestionadas desde la aplicación: solo Admin da de alta y borra;
 * Admin y Lab User editan; cada cambio queda en la auditoría con la
 * persona real; se rechaza lo que no es válido y el cambio sobre una
 * aprobación que otra persona ha tocado mientras tanto.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class AprobacionesPostgresTest {

    static final String ADMIN = "usuario01@ejemplo.local";
    static final String EDITOR = "usuario07@ejemplo.local";
    static final String LAB = "usuario08@ejemplo.local";
    static final String LECTOR = "usuario09@ejemplo.local";
    static final String CLAVE = "Clave-de-prueba-1";

    @DynamicPropertySource
    static void propiedades(DynamicPropertyRegistry registro) throws IOException {
        Path carpeta = Files.createTempDirectory("tbp-aprobaciones");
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
        bd.jdbc().update("UPDATE usuario SET rol = 'LabUser' WHERE email = ?", LAB);
        bd.jdbc().update("UPDATE usuario SET rol = 'ReadOnly' WHERE email = ?", LECTOR);
        cuentas.establecerAdmin(ADMIN, "", CLAVE);
        for (String email : List.of(EDITOR, LAB, LECTOR)) {
            String temporal = cuentas.claveTemporal(CuentasPostgres.INSTALACION, email);
            cuentas.cambiarClave(email, temporal, CLAVE);
        }
    }

    private NavegadorPruebas dentro(String email) {
        NavegadorPruebas n = new NavegadorPruebas(puerto);
        assertEquals(302, n.entrar(email, CLAVE).statusCode());
        return n;
    }

    private static ObjectNode aprobacion(String raw, String solicitante, String servicio) {
        ObjectNode o = JsonJs.objetoVacio().put("raw", raw).put("requester", solicitante);
        return servicio == null ? o.putNull("service") : o.put("service", servicio);
    }

    private int auditorias(String id, String operacion, String email) {
        Integer n = bd.jdbc().queryForObject("SELECT count(*) FROM auditoria WHERE entidad = 'aprobacion' AND clave = ? "
                + "AND operacion = ? AND usuario_email = ?", Integer.class, id, operacion, email);
        return n == null ? 0 : n;
    }

    private String estadoDe(NavegadorPruebas n, String id) {
        HttpResponse<String> r = n.json("POST", "/api/v1/aprobaciones/estados",
                JsonJs.objetoVacio().set("ids", JsonJs.mapper().createArrayNode().add(id)));
        assertEquals(200, r.statusCode(), r.body());
        return JsonJs.leer(r.body()).path(id).path("status").asText();
    }

    @Test
    void editorYReadOnlySoloConsultan() {
        int antes = bd.jdbc().queryForObject("SELECT count(*) FROM aprobacion", Integer.class);
        for (String email : List.of(EDITOR, LECTOR)) {
            NavegadorPruebas usuario = dentro(email);
            assertTrue(usuario.leer("/api/v1/aprobaciones/gestion").path("editable").asBoolean(), "PostgreSQL admite edición según el rol");
            JsonNode catalogo = usuario.leer("/api/v1/aprobaciones");
            assertEquals(antes, catalogo.size());
            JsonNode actual = catalogo.get(0);
            int id = actual.path("id").asInt();
            assertEquals(403, usuario.json("POST", "/api/v1/aprobaciones", aprobacion("Pending", "Responsable 01", "x")).statusCode());
            assertEquals(403, usuario.json("PUT", "/api/v1/aprobaciones/" + id,
                    aprobacion("Approved", "Responsable 32", null).set("anterior", actual)).statusCode());
            assertEquals(403, usuario.json("POST", "/api/v1/aprobaciones/borrar",
                    JsonJs.objetoVacio().put("id", id).set("anterior", actual)).statusCode());
        }
        assertEquals(antes, bd.jdbc().queryForObject("SELECT count(*) FROM aprobacion", Integer.class));
    }

    @Test
    void labUserEditaExistentesConControlDeConcurrenciaPeroNoDaDeAltaNiBorra() {
        NavegadorPruebas lab = dentro(LAB);
        NavegadorPruebas admin = dentro(ADMIN);
        HttpResponse<String> alta = admin.json("POST", "/api/v1/aprobaciones", aprobacion("Pending", "Admin", null));
        assertEquals(200, alta.statusCode(), alta.body());
        JsonNode anterior = JsonJs.leer(alta.body());
        String id = anterior.path("id").asText();
        String ruta = "/api/v1/aprobaciones/" + id;
        assertEquals(anterior, lab.leer("/api/v1/aprobaciones").get(0));
        ObjectNode cambio = aprobacion("Approved", "Lab", "Updated details");
        assertEquals(422, lab.json("PUT", ruta, cambio).statusCode(), "requiere la versión anterior");
        cambio.set("anterior", anterior);
        HttpResponse<String> editada = lab.json("PUT", ruta, cambio);
        assertEquals(200, editada.statusCode(), editada.body());
        JsonNode actual = JsonJs.leer(editada.body());
        assertEquals("Lab", actual.path("requester").asText());
        assertEquals("approved", estadoDe(lab, id));
        assertEquals(1, auditorias(id, "MODIFICACION", LAB));
        assertEquals(422, lab.json("PUT", ruta, cambio).statusCode(), "no sobrescribe con una versión anterior obsoleta");
        assertEquals(422, lab.json("PUT", "/api/v1/aprobaciones/999999", cambio).statusCode(), "no crea por PUT");
        assertEquals(403, lab.json("POST", "/api/v1/aprobaciones", cambio).statusCode());
        assertEquals(403, lab.json("POST", "/api/v1/aprobaciones/borrar",
                JsonJs.objetoVacio().put("id", actual.path("id").asInt()).set("anterior", actual)).statusCode());
        assertEquals(actual, lab.leer("/api/v1/aprobaciones").get(0));
    }

    @Test
    void altaCambioYBaja() {
        NavegadorPruebas admin = dentro(ADMIN);
        int siguiente = bd.jdbc().queryForObject("SELECT max(id) + 1 FROM aprobacion", Integer.class);

        // Alta sin ID: el siguiente libre.
        HttpResponse<String> alta = admin.json("POST", "/api/v1/aprobaciones", aprobacion("pending", "  Responsable 01 ", "Ensayo de vibración"));
        assertEquals(200, alta.statusCode(), alta.body());
        JsonNode nueva = JsonJs.leer(alta.body());
        assertEquals(siguiente, nueva.path("id").asInt());
        assertEquals("Pending", nueva.path("raw").asText(), "el estado se guarda como en la lista");
        assertEquals("pending", nueva.path("status").asText());
        assertEquals("amber", nueva.path("color").asText());
        assertEquals("Responsable 01", nueva.path("requester").asText());
        assertEquals(siguiente, admin.leer("/api/v1/aprobaciones").get(0).path("id").asInt(), "la más reciente, la primera");
        String id = String.valueOf(siguiente);
        assertEquals("pending", estadoDe(admin, id));
        assertEquals(1, auditorias(id, "ALTA", ADMIN));

        // Cambio con el valor que se abrió para editar.
        ObjectNode cambio = aprobacion("Approved", "Responsable 01", "Ensayo de vibración");
        cambio.set("anterior", nueva);
        HttpResponse<String> r = admin.json("PUT", "/api/v1/aprobaciones/" + id, cambio);
        assertEquals(200, r.statusCode(), r.body());
        assertEquals("green", JsonJs.leer(r.body()).path("color").asText());
        assertEquals("approved", estadoDe(admin, id));
        assertEquals(1, auditorias(id, "MODIFICACION", ADMIN));

        // Otra persona la había cambiado: se rechaza y no se toca.
        ObjectNode desfasado = aprobacion("Rejected", "Responsable 01", "Ensayo de vibración");
        desfasado.set("anterior", nueva); // todavía dice Pending
        HttpResponse<String> conflicto = admin.json("PUT", "/api/v1/aprobaciones/" + id, desfasado);
        assertEquals(422, conflicto.statusCode());
        assertTrue(JsonJs.leer(conflicto.body()).path("mensaje").asText().contains("Otra persona"));
        assertEquals("approved", estadoDe(admin, id));
        assertEquals(422, admin.json("POST", "/api/v1/aprobaciones/borrar",
                JsonJs.objetoVacio().put("id", siguiente).set("anterior", nueva)).statusCode());

        // Baja: el ID deja de existir para los ensayos que lo usen.
        JsonNode actual = admin.leer("/api/v1/aprobaciones").get(0);
        HttpResponse<String> baja = admin.json("POST", "/api/v1/aprobaciones/borrar",
                JsonJs.objetoVacio().put("id", siguiente).set("anterior", actual));
        assertEquals(200, baja.statusCode(), baja.body());
        assertEquals("not_created", estadoDe(admin, id));
        assertEquals(1, auditorias(id, "BAJA", ADMIN));
        assertEquals(422, admin.json("POST", "/api/v1/aprobaciones/borrar", JsonJs.objetoVacio().put("id", siguiente)).statusCode(),
                "ya no existe");
    }

    @Test
    void altaConIdElegidoYDatosNoValidos() {
        NavegadorPruebas admin = dentro(ADMIN);
        ObjectNode conId = aprobacion("NA", "Responsable 02", null);
        conId.put("id", "5000");
        HttpResponse<String> r = admin.json("POST", "/api/v1/aprobaciones", conId);
        assertEquals(200, r.statusCode(), r.body());
        assertEquals(5000, JsonJs.leer(r.body()).path("id").asInt());
        assertEquals("na", estadoDe(admin, "ID 5000"));

        assertEquals(422, admin.json("POST", "/api/v1/aprobaciones", conId).statusCode(), "ID repetido");
        ObjectNode malId = aprobacion("NA", "Responsable 02", null);
        malId.put("id", "12a");
        assertEquals(422, admin.json("POST", "/api/v1/aprobaciones", malId).statusCode(), "ID no numérico");
        assertEquals(422, admin.json("POST", "/api/v1/aprobaciones", aprobacion("Quizá", "Responsable 02", null)).statusCode(),
                "estado que no existe en la lista");
        assertEquals(422, admin.json("POST", "/api/v1/aprobaciones", aprobacion("Approved", "  ", null)).statusCode(),
                "sin solicitante");
        assertEquals(422, admin.json("PUT", "/api/v1/aprobaciones/999999",
                aprobacion("Approved", "Responsable 02", null).set("anterior", JsonJs.leer(r.body()))).statusCode(),
                "no existe");
    }
}
