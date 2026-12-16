package com.borgwarner.tbp.postgresql;

import com.borgwarner.tbp.aplicacion.ServicioRaven;
import com.borgwarner.tbp.aplicacion.puertos.VinculosRaven;
import com.borgwarner.tbp.infraestructura.postgresql.VinculosRavenPostgres;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class VinculosRavenPostgresTest {
    @Test
    void conservaVinculoAlMoverPeroNoAlCopiarNiReutilizarElUid() {
        try (var base = new BaseDePruebas()) {
            var vinculos = new VinculosRavenPostgres(base.bd);
            base.bd.jdbc().update("INSERT INTO ensayo(uid, banco, data_json) VALUES ('r1', 'A', '{}')");
            var tarea = new VinculosRaven.Tarea(42, "TEST-42", "#/ticket/42");
            UUID original = vinculos.conEnsayo("A", "r1", "{}", e -> {
                assertNull(e.tarea());
                vinculos.guardar(e.origen(), "r1", tarea, false);
                return e.origen();
            });
            assertEquals(tarea, vinculos.listar("A").get("r1"));

            base.bd.jdbc().update("UPDATE ensayo SET banco = 'B' WHERE uid = 'r1'");
            assertTrue(vinculos.listar("A").isEmpty());
            assertEquals(tarea, vinculos.listar("B").get("r1"));
            assertEquals(409, assertThrows(ServicioRaven.Fallo.class,
                    () -> vinculos.conEnsayo("A", "r1", "{}", e -> fail("No usar banco obsoleto"))).estado());
            assertEquals(409, assertThrows(ServicioRaven.Fallo.class,
                    () -> vinculos.conEnsayo("B", "r1", "{\"anterior\": true}", e -> fail("No usar ensayo desfasado"))).estado());

            base.bd.jdbc().update("INSERT INTO ensayo(uid, banco, data_json) SELECT 'r2', banco, data_json FROM ensayo WHERE uid = 'r1'");
            UUID copia = vinculos.conEnsayo("B", "r2", "{}", e -> {
                assertNull(e.tarea());
                return e.origen();
            });
            assertNotEquals(original, copia);
            assertThrows(DuplicateKeyException.class, () -> vinculos.guardar(copia, "r2", tarea, false));
            assertEquals(409, assertThrows(ServicioRaven.Fallo.class, () ->
                    vinculos.guardar(original, "r1", new VinculosRaven.Tarea(43, "TEST-43", "#/ticket/43"), false)).estado());

            base.bd.jdbc().update("DELETE FROM ensayo WHERE uid = 'r1'");
            assertTrue(vinculos.listar("B").isEmpty());
            base.bd.jdbc().update("INSERT INTO ensayo(uid, banco, data_json) VALUES ('r1', 'B', '{}')");
            assertNotEquals(original, vinculos.conEnsayo("B", "r1", "{}", VinculosRaven.Ensayo::origen));
        }
    }
}
