package com.borgwarner.tbp.infraestructura.comun;

import com.borgwarner.tbp.dominio.calendario.ArchivoFestivos;
import com.borgwarner.tbp.dominio.calendario.Calendario;
import com.borgwarner.tbp.dominio.calendario.Festivo;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AlmacenCalendarioArchivoTest {
    private static final LocalDate HOY = LocalDate.of(2026, 12, 30);
    private static final LocalDate FESTIVO_LEGADO = LocalDate.of(2027, 1, 1);
    private static final LocalDate FESTIVO_NUEVO = LocalDate.of(2027, 1, 4);

    @TempDir Path carpeta;

    @Test
    void soloConsultarNoCreaNiReescribeElFichero() throws Exception {
        var almacen = new AlmacenCalendarioArchivo(carpeta);
        Path fichero = carpeta.resolve("calendario.json");
        assertFalse(almacen.leerArchivo(HOY).festivos(2026).isEmpty());
        assertTrue(almacen.leerArchivo(HOY).festivos(2027).isEmpty());
        assertFalse(Files.exists(fichero));

        String json = guardarLegado(fichero);
        assertEquals(List.of(new Festivo("2027-01-01", "Cruza año")), almacen.leerArchivo(HOY).festivos(2027));
        assertEquals(json, Files.readString(fichero));
    }

    @Test
    void archivarNoCambiaElCalculoYActivarEsExplicito() throws Exception {
        Path fichero = carpeta.resolve("calendario.json");
        guardarLegado(fichero);
        var almacen = new AlmacenCalendarioArchivo(carpeta);
        assertEquals(FESTIVO_NUEVO, almacen.leer(HOY).sumarLaborables(HOY, 1));
        List<Festivo> nuevos = List.of(new Festivo(FESTIVO_NUEVO.toString(), "Nuevo"));
        almacen.aplicarAnio(HOY, 2027, new ArchivoFestivos.Cambio(nuevos, false, null));

        var recargado = new AlmacenCalendarioArchivo(carpeta);
        assertEquals(nuevos, recargado.leerArchivo(HOY).festivos(2027));
        assertEquals(2026, recargado.leer(HOY).anio());
        assertTrue(recargado.leer(HOY).esFestivo(FESTIVO_LEGADO));
        assertFalse(recargado.leer(HOY).esFestivo(FESTIVO_NUEVO));
        assertEquals(FESTIVO_NUEVO, recargado.leer(HOY).sumarLaborables(HOY, 1));

        recargado.aplicarAnio(HOY, 2027, new ArchivoFestivos.Cambio(null, true, null));
        assertEquals(2027, recargado.leer(HOY).anio());
        assertFalse(recargado.leer(HOY).esFestivo(FESTIVO_LEGADO));
        assertTrue(recargado.leer(HOY).esFestivo(FESTIVO_NUEVO));
        assertEquals(LocalDate.of(2026, 12, 31), recargado.leer(HOY).sumarLaborables(HOY, 1));
        assertEquals(1, recargado.leerArchivo(HOY).festivos(2026).size());
        Calendario activo = recargado.leer(HOY);
        recargado.guardar(new Calendario(2026, false, List.of()));
        assertFalse(recargado.leer(HOY).saltarFestivos());
        assertEquals(activo.festivos(), recargado.leerArchivo(HOY).festivos(2027));
    }

    private static String guardarLegado(Path fichero) throws Exception {
        String json = """
                {"year":2026,"skipHolidays":true,"holidays":[
                  {"date":"2026-12-31","name":"Fin de año"}, {"date":"2027-01-01","name":"Cruza año"}]}
                """;
        Files.writeString(fichero, json);
        return json;
    }
}
