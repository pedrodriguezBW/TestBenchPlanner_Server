package com.borgwarner.tbp.postgresql;

import com.borgwarner.tbp.infraestructura.postgresql.MigracionesBaseDatos;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import java.util.LinkedHashMap;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.assertEquals;

class CategoriaElectricaPostgresTest {
    @Test
    void reconoceAltasPosterioresAV15SinAlterarLasTarifasExistentes() throws Exception {
        var base = PostgresPruebas.nuevaBase();
        Flyway.configure().dataSource(base.url(), "tbp_owner", PostgresPruebas.CLAVE)
                .schemas("tbp").target("15").load().migrate();
        try (var c = PostgresPruebas.conectar(base, "tbp_owner"); var s = c.createStatement()) {
            s.execute("INSERT INTO tbp.nombre_area VALUES ('OTRO-CODIGO','EMC-EE - STC')");
            s.execute("""
                INSERT INTO tbp.banco (nombre, area, org, group_key, group_name, tarifa_ee) VALUES
                ('Pulse Generator - Ametek','EMC-EE-STC','STC','ee_71a','EE',null),
                ('Arbitrary Generator - Bolab','EMC-EE-STC','STC','ee_71a','EE',null),
                ('Arbitrary Generator - Spitzenberger','EMC-EE-STC','STC','ee_71a','EE',null),
                ('Otro','OTRO-CODIGO','STC','ee_456','EE',57),
                ('Original','EMC-EE-STC','STC','ee_xrl','Renombrada',null),
                ('Ajeno','THERMAL','STC','ee_71a','EE',null),
                ('EMC','EMC-EE-STC','STC','emc_2','EMC',null)
                """);
        }
        MigracionesBaseDatos.preparar(BaseDePruebas.propiedades(base, true));
        try (var c = PostgresPruebas.conectar(base, "tbp_app"); var s = c.createStatement()) {
            s.execute("SET search_path TO tbp");
            var filas = s.executeQuery("SELECT nombre,coalesce(tarifa_ee,-1) FROM banco WHERE tbp_banco_ee(area,org,group_key,group_name)");
            Map<String,Integer> tarifas = new LinkedHashMap<>();
            while (filas.next()) tarifas.put(filas.getString(1), filas.getInt(2));
            assertEquals(Map.of("Pulse Generator - Ametek",44,"Arbitrary Generator - Bolab",74,
                    "Arbitrary Generator - Spitzenberger",64,"Otro",57,"Original",-1), tarifas);
        }
    }
}
