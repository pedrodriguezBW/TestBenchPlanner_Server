package com.borgwarner.tbp.dominio.facturacion;

import com.borgwarner.tbp.dominio.operaciones.ReglaNoCumplida;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.*;
import java.util.ArrayList;
import java.util.List;

/** El precio es el del intervalo completo, independiente del catálogo vigente. */
public record Secuencia(String nombre, String inicio, int segundos, double precio, double tarifa) {
    public LocalDateTime desde() { return LocalDateTime.parse(inicio); }
    public LocalDateTime hasta() { return desde().plusSeconds(segundos); }

    static List<Secuencia> leer(JsonNode datos) {
        if (datos == null || !datos.has("secuencia")) return List.of();
        JsonNode lista = datos.get("secuencia");
        if (!lista.isArray() || lista.size() > 2000) throw new ReglaNoCumplida("Secuencia incorrecta");
        List<Secuencia> pasos = new ArrayList<>();
        LocalDateTime fin = null;
        for (JsonNode p : lista) {
            var paso = new Secuencia(p.path("nombre").asText("").trim(), p.path("inicio").asText(),
                    p.path("segundos").asInt(), p.path("precio").asDouble(-1), p.path("tarifa").asDouble(-1));
            if (paso.nombre.isBlank() || paso.nombre.length() > 200 || !p.path("segundos").isIntegralNumber()
                    || !p.path("segundos").canConvertToInt() || paso.segundos < 1 || paso.segundos > 316224000
                    || !importe(p.get("precio")) || !importe(p.get("tarifa"))) {
                throw new ReglaNoCumplida("Revisa nombre, duración, precio y tarifa del ensayo eléctrico");
            }
            try {
                if (paso.desde().getNano() != 0 || fin != null && paso.desde().isBefore(fin))
                    throw new ReglaNoCumplida("Secuencia desordenada o con solapamientos");
                fin = paso.hasta();
            } catch (DateTimeException ex) {
                throw new ReglaNoCumplida("Inicio eléctrico incorrecto");
            }
            pasos.add(paso);
        }
        return List.copyOf(pasos);
    }

    public static boolean importe(JsonNode n) {
        return n != null && n.isNumber() && n.asDouble() >= 0 && Double.isFinite(n.asDouble());
    }

    public record Total(double horas, double coste, LocalDateTime primero) {}

    public static Total total(List<Secuencia> pasos, YearMonth mes, LocalDateTime ahora, boolean gratis) {
        var a = HojaMensual.inicioPeriodo(mes).atStartOfDay();
        var b = HojaMensual.finPeriodo(mes).plusDays(1).atStartOfDay();
        if (ahora.isBefore(b)) b = ahora;
        long segundos = 0;
        double euros = 0;
        LocalDateTime primero = null;
        for (var p : pasos) {
            var inicio = p.desde().isBefore(a) ? a : p.desde();
            var fin = p.hasta().isAfter(b) ? b : p.hasta();
            long parte = Duration.between(inicio, fin).getSeconds();
            if (parte <= 0) continue;
            if (primero == null) primero = inicio;
            segundos += parte;
            euros += p.precio * ((double) parte / p.segundos);
        }
        return new Total(segundos / 3600d, gratis ? 0 : euros, primero);
    }
}
