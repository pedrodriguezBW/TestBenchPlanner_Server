package com.borgwarner.tbp.infraestructura.comun;

import com.borgwarner.tbp.aplicacion.puertos.AlmacenCalendario;
import com.borgwarner.tbp.dominio.calendario.ArchivoFestivos;
import com.borgwarner.tbp.dominio.calendario.Calendario;
import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.LocalDate;

/** Calendario operativo y archivo anual de este PC, en el mismo calendario.json. */
public class AlmacenCalendarioArchivo implements AlmacenCalendario {
    private final Path fichero;

    public AlmacenCalendarioArchivo(Path carpetaUsuario) {
        this.fichero = carpetaUsuario.resolve("calendario.json");
    }

    @Override
    public synchronized Calendario leer(LocalDate hoy) {
        ArchivoFestivos guardado = leerGuardado(hoy.getYear());
        if (guardado != null) return guardado.activo();
        ArchivoFestivos nuevo = ArchivoFestivos.legado(Calendario.porDefecto(hoy));
        escribir(nuevo);
        return nuevo.activo();
    }

    @Override
    public synchronized ArchivoFestivos leerArchivo(LocalDate hoy) {
        ArchivoFestivos guardado = leerGuardado(hoy.getYear());
        return guardado == null ? ArchivoFestivos.legado(Calendario.porDefecto(hoy)) : guardado;
    }

    private ArchivoFestivos leerGuardado(int anioPorDefecto) {
        if (!Files.exists(fichero)) return null;
        try {
            JsonNode raiz = JsonJs.mapper().readTree(fichero.toFile());
            Calendario activo = new Calendario(raiz.path("year").asInt(anioPorDefecto),
                    raiz.path("skipHolidays").asBoolean(true), CalendarioJson.leerFestivos(raiz.path("holidays")));
            return raiz.path("holidaysByYear").isObject()
                    ? new ArchivoFestivos(activo, CalendarioJson.leerArchivo(raiz.path("holidaysByYear")))
                    : ArchivoFestivos.legado(activo);
        } catch (IOException e) {
            throw new UncheckedIOException("No se puede leer " + fichero, e);
        }
    }

    @Override
    public synchronized void guardar(Calendario calendario) {
        ArchivoFestivos anterior = leerGuardado(calendario.anio());
        escribir(anterior == null ? ArchivoFestivos.legado(calendario) : anterior.conActivo(calendario));
    }

    @Override
    public synchronized ArchivoFestivos aplicarAnio(LocalDate hoy, int anio, ArchivoFestivos.Cambio cambio) {
        ArchivoFestivos nuevo = leerArchivo(hoy).aplicar(anio, cambio);
        escribir(nuevo);
        return nuevo;
    }

    private void escribir(ArchivoFestivos archivo) {
        Calendario calendario = archivo.activo();
        ObjectNode raiz = JsonJs.objetoVacio().put("year", calendario.anio()).put("skipHolidays", calendario.saltarFestivos());
        CalendarioJson.escribirFestivos(raiz.putArray("holidays"), calendario.festivos());
        CalendarioJson.escribirArchivo(raiz.putObject("holidaysByYear"), archivo);
        Path pendiente = fichero.resolveSibling(fichero.getFileName() + ".pendiente");
        try {
            Files.createDirectories(fichero.getParent());
            JsonJs.mapper().writerWithDefaultPrettyPrinter().writeValue(pendiente.toFile(), raiz);
            try {
                Files.move(pendiente, fichero, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(pendiente, fichero, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException e) {
            throw new UncheckedIOException("No se puede guardar " + fichero, e);
        }
    }
}
