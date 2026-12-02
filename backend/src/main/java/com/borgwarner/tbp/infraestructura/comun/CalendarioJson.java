package com.borgwarner.tbp.infraestructura.comun;

import com.borgwarner.tbp.dominio.calendario.ArchivoFestivos;
import com.borgwarner.tbp.dominio.calendario.Festivo;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

public final class CalendarioJson {
    private CalendarioJson() {
    }

    public static List<Festivo> leerFestivos(JsonNode lista) {
        List<Festivo> festivos = new ArrayList<>();
        lista.forEach(f -> festivos.add(new Festivo(f.path("date").asText(), f.path("name").asText(""))));
        return List.copyOf(festivos);
    }

    public static void escribirFestivos(ArrayNode lista, List<Festivo> festivos) {
        festivos.forEach(f -> lista.addObject().put("date", f.date()).put("name", f.name()));
    }

    public static Map<Integer, List<Festivo>> leerArchivo(JsonNode objeto) {
        Map<Integer, List<Festivo>> archivo = new LinkedHashMap<>();
        objeto.fields().forEachRemaining(e -> archivo.put(Integer.parseInt(e.getKey()), leerFestivos(e.getValue())));
        return archivo;
    }

    public static ObjectNode escribirArchivo(ObjectNode objeto, ArchivoFestivos archivo) {
        new TreeMap<>(archivo.porAnio()).forEach((anio, festivos) -> escribirFestivos(objeto.putArray(anio.toString()), festivos));
        return objeto;
    }
}
