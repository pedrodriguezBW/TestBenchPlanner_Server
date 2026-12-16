package com.borgwarner.tbp.postgresql;

import com.borgwarner.tbp.infraestructura.postgresql.MigracionesBaseDatos;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * D70 · V13: la actualización prepara la tabla proyecto para el catálogo
 * oficial sin cambiar ningún dato (todo queda como histórico) y la aplicación
 * arranca antes de la primera importación; el nombre deja de ser único entre
 * oficiales (sigue siéndolo entre históricos) y el número oficial es único.
 */
class CatalogoOficialMigracionPostgresTest {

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

    @Test
    void actualizaSinCambiarDatosYConLasNuevasReglasDeUnicidad() throws SQLException {
        var base = PostgresPruebas.nuevaBase();
        Flyway.configure().dataSource(base.url(), "tbp_owner", PostgresPruebas.CLAVE).schemas("tbp").target("12").load().migrate();
        try (Connection c = PostgresPruebas.conectar(base, "tbp_owner"); Statement s = c.createStatement()) {
            s.execute("INSERT INTO tbp.proyecto (titulo, numero_proyecto, orden_facturacion, seq) VALUES "
                    + "('Proyecto conservado', '80000123', 'OF-123', 1), ('00042 - Número en el nombre', NULL, NULL, 2)");
            s.execute("INSERT INTO tbp.ensayo (uid, data_json, proyecto, cerrado) VALUES "
                    + "('r1', '{\"uid\":\"r1\",\"project\":\"80000123 - Proyecto conservado\"}', '80000123 - Proyecto conservado', true)");
        }
        List<String> proyectosAntes;
        List<String> ensayosAntes;
        try (Connection c = PostgresPruebas.conectar(base, "tbp_owner")) {
            proyectosAntes = filas(c, "SELECT id, titulo, numero_proyecto, orden_facturacion, seq FROM tbp.proyecto ORDER BY id");
            ensayosAntes = filas(c, "SELECT uid, data_json, proyecto, version FROM tbp.ensayo ORDER BY uid");
        }

        // Procedimiento normal: el programa aplica V13 al arrancar y después arranca solo validando.
        MigracionesBaseDatos.preparar(BaseDePruebas.propiedades(base, true));
        assertDoesNotThrow(() -> MigracionesBaseDatos.preparar(BaseDePruebas.propiedades(base, false)));

        try (Connection c = PostgresPruebas.conectar(base, "tbp_owner")) {
            assertEquals(1, contar(c, "SELECT count(*) FROM tbp.flyway_schema_history WHERE version = '13' AND success "
                    + "AND script = 'V13__catalogo_oficial_proyectos.sql'"));
            assertEquals(proyectosAntes, filas(c, "SELECT id, titulo, numero_proyecto, orden_facturacion, seq FROM tbp.proyecto ORDER BY id"),
                    "ningún proyecto cambia");
            assertEquals(ensayosAntes, filas(c, "SELECT uid, data_json, proyecto, version FROM tbp.ensayo ORDER BY uid"));
            assertEquals(0, contar(c, "SELECT count(*) FROM tbp.proyecto WHERE oficial OR en_ultimo_catalogo"), "todo queda como histórico");
            assertEquals(0, contar(c, "SELECT count(*) FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid "
                    + "AND a.attnum = c.conkey[1] WHERE c.conrelid = 'tbp.proyecto'::regclass AND c.contype = 'u' "
                    + "AND array_length(c.conkey, 1) = 1 AND a.attname = 'titulo'"), "sin UNIQUE de titulo en toda la tabla");
            assertEquals(2, contar(c, "SELECT count(*) FROM pg_indexes WHERE schemaname = 'tbp' AND tablename = 'proyecto' "
                    + "AND indexname IN ('proyecto_titulo_historico', 'proyecto_numero_oficial')"));
        }
        try (Connection c = PostgresPruebas.conectar(base, "tbp_app"); Statement s = c.createStatement()) {
            // Históricos: el nombre sigue siendo único.
            assertThrows(SQLException.class, () -> s.execute("INSERT INTO tbp.proyecto (titulo) VALUES ('Proyecto conservado')"));
            // Oficiales: el mismo nombre con distinto número sí; el mismo número no; sin número no.
            s.execute("INSERT INTO tbp.proyecto (titulo, numero_proyecto, oficial, en_ultimo_catalogo) VALUES "
                    + "('HVCH - CX735 400V 5kW', '80002067', true, true), ('HVCH - CX735 400V 5kW', '99999', true, true), "
                    + "('Proyecto conservado', 'ARA-021', true, true)");
            assertThrows(SQLException.class, () -> s.execute("INSERT INTO tbp.proyecto (titulo, numero_proyecto, oficial) "
                    + "VALUES ('Otro', '99999', true)"));
            assertThrows(SQLException.class, () -> s.execute("INSERT INTO tbp.proyecto (titulo, oficial) VALUES ('Sin número', true)"));
            // Un histórico puede tener el número de un oficial (se avisa en la aplicación).
            s.execute("INSERT INTO tbp.proyecto (titulo, numero_proyecto) VALUES ('Histórico con 99999', '99999')");
            // El trigger de V6 sigue funcionando.
            s.execute("INSERT INTO tbp.proyecto (titulo) VALUES ('00077 - Alta después de V13')");
            assertEquals(1, contar(c, "SELECT count(*) FROM tbp.proyecto WHERE titulo = '00077 - Alta después de V13' "
                    + "AND numero_proyecto = '00077' AND NOT oficial"));
            s.execute("UPDATE tbp.proyecto SET en_ultimo_catalogo = false WHERE numero_proyecto = '80002067' AND oficial");
            // La aplicación sigue sin poder cambiar la estructura.
            assertThrows(SQLException.class, () -> s.execute("ALTER TABLE tbp.proyecto DROP COLUMN oficial"));
        }
        try (Connection c = PostgresPruebas.conectar(base, "tbp_consulta")) {
            assertEquals(3, contar(c, "SELECT count(*) FROM tbp.proyecto WHERE oficial"), "consulta ve las columnas nuevas");
        }
    }
}
