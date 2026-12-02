package com.borgwarner.tbp.dominio.calendario;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/** Archivo navegable, separado de la lista operativa que consume el planificador. */
public record ArchivoFestivos(Calendario activo, Map<Integer, List<Festivo>> porAnio) {
    public ArchivoFestivos {
        porAnio = Map.copyOf(porAnio);
    }

    public static ArchivoFestivos legado(Calendario activo) {
        Map<Integer, Map<LocalDate, Festivo>> agrupados = new LinkedHashMap<>();
        agrupados.put(activo.anio(), new TreeMap<>());
        for (Festivo festivo : activo.festivos()) {
            LocalDate fecha = Fechas.dia(festivo.date());
            if (fecha != null) {
                agrupados.computeIfAbsent(fecha.getYear(), a -> new TreeMap<>())
                        .putIfAbsent(fecha, new Festivo(fecha.toString(), festivo.name()));
            }
        }
        Map<Integer, List<Festivo>> archivo = new LinkedHashMap<>();
        agrupados.forEach((anio, lista) -> archivo.put(anio, List.copyOf(lista.values())));
        return new ArchivoFestivos(activo, archivo);
    }

    public List<Festivo> festivos(int anio) {
        return porAnio.getOrDefault(anio, List.of());
    }

    /** PUT/POST antiguos: mantienen la lista operativa original y no vacían otros años del archivo. */
    public ArchivoFestivos conActivo(Calendario nuevo) {
        Map<Integer, List<Festivo>> archivo = new LinkedHashMap<>(porAnio);
        ArchivoFestivos antes = legado(activo);
        ArchivoFestivos despues = legado(nuevo);
        archivo.put(nuevo.anio(), despues.festivos(nuevo.anio()));
        despues.porAnio.forEach((anio, nuevos) -> {
            if (anio == nuevo.anio()) return;
            Map<String, Festivo> combinados = new TreeMap<>();
            festivos(anio).forEach(f -> combinados.put(f.date(), f));
            nuevos.stream().filter(f -> !antes.festivos(anio).contains(f)).forEach(f -> combinados.put(f.date(), f));
            if (!combinados.isEmpty()) archivo.put(anio, List.copyOf(combinados.values()));
        });
        return new ArchivoFestivos(nuevo, archivo);
    }

    public record Cambio(List<Festivo> festivos, boolean activar, Boolean saltarFestivos) {
    }

    public ArchivoFestivos aplicar(int anio, Cambio cambio) {
        Map<Integer, List<Festivo>> archivo = new LinkedHashMap<>(porAnio);
        if (cambio.festivos() != null || cambio.activar()) {
            archivo.put(anio, cambio.festivos() == null ? festivos(anio) : List.copyOf(cambio.festivos()));
        }
        List<Festivo> operativos = activo.festivos();
        if (cambio.activar() && anio != activo.anio()) {
            operativos = archivo.get(anio);
        } else if (anio == activo.anio() && cambio.festivos() != null) {
            operativos = new ArrayList<>(cambio.festivos());
            // Las fechas legadas de otros años ya participaban en el cálculo: no se pierden al editar este año.
            for (Festivo anterior : activo.festivos()) {
                LocalDate fecha = Fechas.dia(anterior.date());
                if (fecha == null || fecha.getYear() != anio) operativos.add(anterior);
            }
        }
        return new ArchivoFestivos(new Calendario(cambio.activar() ? anio : activo.anio(),
                cambio.saltarFestivos() == null ? activo.saltarFestivos() : cambio.saltarFestivos(), operativos), archivo);
    }
}
