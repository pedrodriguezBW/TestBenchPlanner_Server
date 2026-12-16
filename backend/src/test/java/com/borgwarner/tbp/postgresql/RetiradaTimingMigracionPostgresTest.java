package com.borgwarner.tbp.postgresql;

import com.borgwarner.tbp.infraestructura.postgresql.MigracionesBaseDatos;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Migración V12 (retirada de Timing R&T): en una base que ya tenía Timing con
 * datos borra sus seis tablas y todo lo que les pertenece sin tocar los datos,
 * la estructura ni los permisos del Planner; en una instalación nueva el
 * esquema final tampoco tiene nada de Timing. Las migraciones anteriores no
 * cambian (Flyway las sigue validando).
 */
class RetiradaTimingMigracionPostgresTest {

    /** Tablas del Planner que la migración no puede cambiar (las de V1 a V5 y V11). */
    private static final List<String> TABLAS_PLANNER = List.of("ensayo", "auditoria", "registro_actividad", "responsable",
            "proyecto", "banco", "nombre_area", "configuracion_app", "usuario", "recurso", "bloqueo_recurso", "kpi_semana",
            "aprobacion", "tipo_equipo", "presencia", "calendario", "festivo", "credencial", "horario_ensayo");

    private static final List<String> TABLAS_TIMING = List.of("timing_perfil", "timing_equipo", "timing_tarea",
            "timing_avance", "timing_historial", "timing_vinculo");

    /** Entidades de la auditoría que solo anotaba Timing R&T (limpieza aparte, docs/17-retirada-timing-rt.md). */
    private static final String ENTIDADES_TIMING = "('timing_perfil', 'timing_equipo', 'timing_importacion', 'timing_vinculo')";

    private static int contar(Connection c, String sql) throws SQLException {
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery(sql)) {
            rs.next();
            return rs.getInt(1);
        }
    }

    private static List<String> filas(Connection c, String sql) throws SQLException {
        List<String> salida = new ArrayList<>();
        try (Statement s = c.createStatement(); ResultSet rs = s.executeQuery(sql)) {
            int columnas = rs.getMetaData().getColumnCount();
            while (rs.next()) {
                StringBuilder fila = new StringBuilder();
                for (int i = 1; i <= columnas; i++) {
                    fila.append(i == 1 ? "" : "|").append(rs.getString(i));
                }
                salida.add(fila.toString());
            }
        }
        return salida;
    }

    /** Recuento y huella MD5 del contenido de cada tabla del Planner (como las huellas de ImportadorDatos). */
    private static Map<String, String> huellas(PostgresPruebas.Base base) throws SQLException {
        Map<String, String> h = new LinkedHashMap<>();
        try (Connection c = PostgresPruebas.conectar(base, "tbp_owner")) {
            for (String tabla : TABLAS_PLANNER) {
                h.put(tabla, filas(c, "SELECT count(*), md5(coalesce(string_agg(x.fila, '|' ORDER BY x.fila), '')) FROM "
                        + "(SELECT ROW(t.*)::text AS fila FROM tbp." + tabla + " t) x").get(0));
            }
        }
        return h;
    }

    /** Columnas, índices, restricciones, triggers y permisos de las tablas del Planner. */
    private static List<String> estructuraPlanner(PostgresPruebas.Base base) throws SQLException {
        List<String> salida = new ArrayList<>();
        try (Connection c = PostgresPruebas.conectar(base, "tbp_owner")) {
            salida.addAll(filas(c, "SELECT table_name, column_name, data_type, is_nullable, coalesce(column_default, '') "
                    + "FROM information_schema.columns WHERE table_schema = 'tbp' AND table_name NOT LIKE 'timing\\_%' "
                    + "ORDER BY 1, 2"));
            salida.addAll(filas(c, "SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'tbp' "
                    + "AND tablename NOT LIKE 'timing\\_%' ORDER BY 1, 2"));
            salida.addAll(filas(c, "SELECT conrelid::regclass::text, conname, pg_get_constraintdef(oid) FROM pg_constraint "
                    + "WHERE connamespace = 'tbp'::regnamespace AND conrelid::regclass::text NOT LIKE 'timing\\_%' ORDER BY 1, 2"));
            salida.addAll(filas(c, "SELECT tgrelid::regclass::text, tgname FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1, 2"));
            salida.addAll(filas(c, "SELECT table_name, grantee, privilege_type FROM information_schema.role_table_grants "
                    + "WHERE table_schema = 'tbp' AND table_name NOT LIKE 'timing\\_%' ORDER BY 1, 2, 3"));
        }
        return salida;
    }

    /** Objetos con nombre de Timing en el esquema: tablas, índices, secuencias, vistas, tipos, funciones y restricciones. */
    private static int restosDeTiming(Connection c) throws SQLException {
        return contar(c, "SELECT count(*) FROM pg_class WHERE relnamespace = 'tbp'::regnamespace AND relname LIKE 'timing\\_%'")
                + contar(c, "SELECT count(*) FROM pg_type WHERE typnamespace = 'tbp'::regnamespace AND typname LIKE '%timing\\_%'")
                + contar(c, "SELECT count(*) FROM pg_proc WHERE pronamespace = 'tbp'::regnamespace AND proname LIKE '%timing%'")
                + contar(c, "SELECT count(*) FROM pg_constraint WHERE connamespace = 'tbp'::regnamespace AND conname LIKE 'timing\\_%'");
    }

    private static void datosRepresentativos(PostgresPruebas.Base base) throws SQLException {
        try (Connection c = PostgresPruebas.conectar(base, "tbp_app"); Statement s = c.createStatement()) {
            // Planner
            s.execute("INSERT INTO tbp.usuario (email, titulo, rol, nombre_responsable) VALUES "
                    + "('admin@ejemplo.local', 'Admin', 'Admin', 'A. Admin'), "
                    + "('tecnica@ejemplo.local', 'Técnica solo de Timing', 'ReadOnly', NULL)");
            s.execute("INSERT INTO tbp.credencial (email, hash) VALUES ('admin@ejemplo.local', 'hash-1'), "
                    + "('tecnica@ejemplo.local', 'hash-2')");
            s.execute("INSERT INTO tbp.proyecto (titulo, numero_proyecto, orden_facturacion, seq) VALUES "
                    + "('Proyecto conservado', '80000123', 'OF-123', 1)");
            s.execute("INSERT INTO tbp.proyecto (titulo, seq) VALUES ('00042 - Número en el nombre', 2)");
            s.execute("INSERT INTO tbp.ensayo (uid, data_json, proyecto, cerrado) VALUES "
                    + "('rabierto', '{\"uid\":\"rabierto\",\"project\":\"80000123 - Proyecto conservado\"}', '80000123 - Proyecto conservado', false), "
                    + "('rcerrado', '{\"uid\":\"rcerrado\",\"project\":\"80000123 - Proyecto conservado\",\"done\":true}', '80000123 - Proyecto conservado', true)");
            s.execute("INSERT INTO tbp.horario_ensayo (ensayo_id, jornada, turno) VALUES ('rabierto', 8, 'tarde')");
            s.execute("INSERT INTO tbp.calendario (anio, saltar_festivos) VALUES (2026, true)");
            s.execute("INSERT INTO tbp.festivo (fecha, nombre) VALUES (DATE '2026-12-25', 'Navidad')");
            s.execute("INSERT INTO tbp.configuracion_app (clave, valor) VALUES ('CurrentVersion', '5.4.0')");
            s.execute("INSERT INTO tbp.registro_actividad (cuando, email, nombre, accion, detalle) VALUES "
                    + "('2026-12-01T10:00:00Z', 'admin@ejemplo.local', 'Admin', 'edit', 'Proyecto de Timing en un comentario')");
            s.execute("INSERT INTO tbp.auditoria (usuario_email, entidad, clave, operacion, antes, despues) VALUES "
                    + "('admin@ejemplo.local', 'proyecto', '80000123 - Proyecto conservado', 'ALTA', NULL, '{}'), "
                    + "('admin@ejemplo.local', 'usuario', 'tecnica@ejemplo.local', 'MODIFICACION', 'Timing', 'Timing R&T'), "
                    + "('admin@ejemplo.local', 'timing_perfil', 'tecnica@ejemplo.local', 'MODIFICACION', '', 'tecnico'), "
                    + "('admin@ejemplo.local', 'timing_equipo', 'banco/Banco T', 'ALTA', NULL, '{}'), "
                    + "('admin@ejemplo.local', 'timing_importacion', 'admin@ejemplo.local', 'ALTA', NULL, '{}'), "
                    + "('admin@ejemplo.local', 'timing_vinculo', 'persona|Laura', 'ALTA', NULL, '{}')");
            // Timing R&T
            s.execute("INSERT INTO tbp.timing_perfil (email, perfil) VALUES ('tecnica@ejemplo.local', 'tecnico'), "
                    + "('admin@ejemplo.local', 'coordinador')");
            s.execute("INSERT INTO tbp.timing_equipo (clase, nombre) VALUES ('camara', 'Cámara 2')");
            s.execute("INSERT INTO tbp.timing_tarea (id, origen_id, codigo, version_importada, datos) VALUES "
                    + "(1, 900001, 'HEAT-900001', 1, (SELECT jsonb_build_object('proyectoId', id, 'proyecto', titulo, "
                    + "'responsable', 'admin@ejemplo.local', 'tecnico', 'tecnica@ejemplo.local', 'estado', 'en-proceso') "
                    + "FROM tbp.proyecto WHERE titulo = 'Proyecto conservado'))");
            s.execute("INSERT INTO tbp.timing_avance (tarea, autor, fecha, horas, pendientes, comentario) VALUES "
                    + "(1, 'tecnica@ejemplo.local', DATE '2026-12-01', 2, 1, 'Avance')");
            s.execute("INSERT INTO tbp.timing_historial (tarea, autor, accion, datos) VALUES (1, 'admin@ejemplo.local', 'alta', '{}')");
            s.execute("INSERT INTO tbp.timing_vinculo (tipo, origen, nombre, destino, autor) VALUES "
                    + "('proyecto', 'proyecto conservado|80000123', 'Proyecto conservado', 'Proyecto conservado', 'admin@ejemplo.local')");
        }
    }

    @Test
    void actualizaUnaBaseConDatosDeTimingSinTocarLosDelPlanner() throws SQLException {
        var antigua = PostgresPruebas.nuevaBase();
        Flyway.configure().dataSource(antigua.url(), "tbp_owner", PostgresPruebas.CLAVE)
                .schemas("tbp").target("11").load().migrate();
        datosRepresentativos(antigua);
        List<String> historialAntes;
        try (Connection c = PostgresPruebas.conectar(antigua, "tbp_owner")) {
            assertEquals(6, contar(c, "SELECT count(*) FROM pg_tables WHERE schemaname = 'tbp' AND tablename LIKE 'timing\\_%'"));
            assertTrue(restosDeTiming(c) > 0);
            assertEquals(2, contar(c, "SELECT count(*) FROM tbp.timing_equipo"));
            historialAntes = filas(c, "SELECT version, checksum, success FROM tbp.flyway_schema_history ORDER BY installed_rank");
            assertEquals(11, historialAntes.size());
        }
        Map<String, String> antes = huellas(antigua);
        List<String> estructuraAntes = estructuraPlanner(antigua);

        // V12 sola (con el usuario propietario, como al arrancar): V13 (D70, catálogo oficial de proyectos)
        // cambia la tabla proyecto a propósito y tiene su propia prueba (CatalogoOficialMigracionPostgresTest).
        Flyway.configure().dataSource(antigua.url(), "tbp_owner", PostgresPruebas.CLAVE)
                .schemas("tbp").target("12").load().migrate();

        try (Connection c = PostgresPruebas.conectar(antigua, "tbp_owner")) {
            List<String> historial = filas(c, "SELECT version, checksum, success FROM tbp.flyway_schema_history ORDER BY installed_rank");
            assertEquals(historialAntes, historial.subList(0, 11), "las migraciones anteriores no cambian");
            assertEquals(1, contar(c, "SELECT count(*) FROM tbp.flyway_schema_history WHERE version = '12' AND success "
                    + "AND script = 'V12__eliminar_timing_rt.sql'"));
            for (String tabla : TABLAS_TIMING) {
                assertEquals(0, contar(c, "SELECT count(*) FROM pg_class WHERE relname = '" + tabla + "'"), tabla);
            }
            assertEquals(0, restosDeTiming(c));
            // Ninguna clave foránea apunta ya a «usuario» desde fuera del Planner.
            assertEquals(0, contar(c, "SELECT count(*) FROM pg_constraint WHERE contype = 'f' "
                    + "AND confrelid = 'tbp.usuario'::regclass"));
        }
        assertEquals(antes, huellas(antigua), "los datos del Planner no cambian (tampoco la auditoría)");
        assertEquals(estructuraAntes, estructuraPlanner(antigua), "la estructura y los permisos del Planner no cambian");

        try (Connection c = PostgresPruebas.conectar(antigua, "tbp_app"); Statement s = c.createStatement()) {
            // Usuarios y cuentas que solo usaban Timing se conservan (limpieza administrativa aparte).
            assertEquals(1, contar(c, "SELECT count(*) FROM tbp.usuario WHERE email = 'tecnica@ejemplo.local' AND rol = 'ReadOnly'"));
            assertEquals(2, contar(c, "SELECT count(*) FROM tbp.credencial"));
            // Número de proyecto y trigger de V6: siguen funcionando para la gestión de proyectos.
            assertEquals(1, contar(c, "SELECT count(*) FROM tbp.proyecto WHERE titulo = '00042 - Número en el nombre' "
                    + "AND numero_proyecto = '00042'"));
            s.execute("INSERT INTO tbp.proyecto (titulo) VALUES ('00077 - Alta después de V12')");
            assertEquals(1, contar(c, "SELECT count(*) FROM tbp.proyecto WHERE titulo = '00077 - Alta después de V12' "
                    + "AND numero_proyecto = '00077'"));
            s.execute("DELETE FROM tbp.proyecto WHERE titulo = '00077 - Alta después de V12'");
            // Borrar un usuario ya no depende de tablas de Timing.
            s.execute("INSERT INTO tbp.usuario (email, titulo, rol) VALUES ('temporal@ejemplo.local', 'Temporal', 'Editor')");
            s.execute("DELETE FROM tbp.usuario WHERE email = 'temporal@ejemplo.local'");
            // La aplicación sigue sin poder cambiar la estructura.
            assertThrows(SQLException.class, () -> s.execute("CREATE TABLE tbp.timing_tarea (id int)"));
        }
        try (Connection c = PostgresPruebas.conectar(antigua, "tbp_consulta"); Statement s = c.createStatement()) {
            assertEquals(2, contar(c, "SELECT count(*) FROM tbp.ensayo"));
            assertThrows(SQLException.class, () -> s.execute("DELETE FROM tbp.ensayo"));
        }
        // El programa actual aplica lo que falta (V13) al arrancar y después arranca también solo validando,
        // con el usuario de la aplicación.
        MigracionesBaseDatos.preparar(BaseDePruebas.propiedades(antigua, true));
        assertDoesNotThrow(() -> MigracionesBaseDatos.preparar(BaseDePruebas.propiedades(antigua, false)));
        // Repetir el arranque no vuelve a aplicar nada.
        assertDoesNotThrow(() -> MigracionesBaseDatos.preparar(BaseDePruebas.propiedades(antigua, true)));
    }

    @Test
    void laLimpiezaDeLaAuditoriaSoloQuitaLasEntidadesDeTiming() throws SQLException {
        var antigua = PostgresPruebas.nuevaBase();
        Flyway.configure().dataSource(antigua.url(), "tbp_owner", PostgresPruebas.CLAVE)
                .schemas("tbp").target("11").load().migrate();
        datosRepresentativos(antigua);
        MigracionesBaseDatos.preparar(BaseDePruebas.propiedades(antigua, true));
        try (Connection c = PostgresPruebas.conectar(antigua, "tbp_owner"); Statement s = c.createStatement()) {
            assertEquals(6, contar(c, "SELECT count(*) FROM tbp.auditoria"));
            assertEquals(4, contar(c, "SELECT count(*) FROM tbp.auditoria WHERE entidad IN " + ENTIDADES_TIMING));
            // Mismo DELETE que el procedimiento de limpieza (lista explícita de entidades verificadas).
            assertEquals(4, s.executeUpdate("DELETE FROM tbp.auditoria WHERE entidad IN " + ENTIDADES_TIMING));
            assertEquals(2, contar(c, "SELECT count(*) FROM tbp.auditoria"));
            // Los apuntes del Planner que mencionan Timing en el texto se conservan.
            assertEquals(1, contar(c, "SELECT count(*) FROM tbp.auditoria WHERE entidad = 'usuario' AND despues = 'Timing R&T'"));
            assertEquals(1, contar(c, "SELECT count(*) FROM tbp.registro_actividad"));
        }
    }

    @Test
    void unaInstalacionNuevaTerminaSinNadaDeTiming() throws SQLException {
        var nueva = PostgresPruebas.nuevaBase();
        MigracionesBaseDatos.preparar(BaseDePruebas.propiedades(nueva, true));
        try (Connection c = PostgresPruebas.conectar(nueva, "tbp_owner")) {
            assertEquals(13, contar(c, "SELECT count(*) FROM tbp.flyway_schema_history WHERE success AND version IS NOT NULL"),
                    "V1 a V13 (D70: catálogo oficial de proyectos)");
            assertEquals(0, contar(c, "SELECT count(*) FROM tbp.flyway_schema_history WHERE NOT success"));
            assertEquals(0, restosDeTiming(c));
            for (String tabla : TABLAS_PLANNER) {
                assertEquals(1, contar(c, "SELECT count(*) FROM pg_tables WHERE schemaname = 'tbp' AND tablename = '" + tabla + "'"), tabla);
            }
            assertEquals(1, contar(c, "SELECT count(*) FROM information_schema.columns WHERE table_schema = 'tbp' "
                    + "AND table_name = 'proyecto' AND column_name = 'numero_proyecto'"));
            assertEquals(1, contar(c, "SELECT count(*) FROM pg_trigger WHERE tgname = 'proyecto_numero_inicial' "
                    + "AND tgrelid = 'tbp.proyecto'::regclass"));
            assertFalse(filas(c, "SELECT relname FROM pg_class WHERE relnamespace = 'tbp'::regnamespace").stream()
                    .anyMatch(n -> n.startsWith("timing")));
        }
        assertDoesNotThrow(() -> MigracionesBaseDatos.preparar(BaseDePruebas.propiedades(nueva, false)));
    }
}
