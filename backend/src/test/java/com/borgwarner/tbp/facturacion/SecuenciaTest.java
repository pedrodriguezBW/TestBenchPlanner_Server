package com.borgwarner.tbp.facturacion;

import com.borgwarner.tbp.dominio.facturacion.*;
import com.borgwarner.tbp.dominio.operaciones.ReglaNoCumplida;
import com.borgwarner.tbp.dominio.comun.JsonJs;
import org.junit.jupiter.api.Test;
import java.time.*;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class SecuenciaTest {
    private static final LocalDate DIA = LocalDate.of(2026, 11, 20);
    private static final YearMonth MES = YearMonth.from(DIA);
    private static final HorarioEnsayo H = HorarioEnsayo.desdeJson(JsonJs.leer("""
        {"jornada":8,"secuencia":[
          {"nombre":"A","inicio":"2026-11-20T23:55","segundos":600,"precio":20,"tarifa":64},
          {"nombre":"A","inicio":"2026-11-21T00:15","segundos":603,"precio":10.72,"tarifa":64}]}
        """));

    @Test void respetaDiasExcluidosYFinExactoAMedianoche() {
        var lunes = DIA.plusDays(3);
        java.util.function.Predicate<LocalDate> laboral = d -> d.getDayOfWeek().getValue() <= 5;
        var sin = java.util.List.<HorasTrabajo.Tramo>of();
        assertThrows(ReglaNoCumplida.class, () -> H.prepararSecuencia(sin, lunes, false, laboral));
        assertSame(H, H.prepararSecuencia(sin, lunes, true, laboral));
        var viernes = HorarioEnsayo.desdeJson(JsonJs.leer("""
            {"jornada":24,"finDeSemana":"no","secuencia":[
            {"nombre":"A","inicio":"2026-11-20T23:55","segundos":300,"precio":20,"tarifa":64}]}
            """));
        assertSame(viernes, viernes.prepararSecuencia(sin, lunes, true, laboral));
        assertThrows(ReglaNoCumplida.class, () -> viernes.prepararSecuencia(sin, lunes, true, d -> false));
        var parada = java.util.List.of(new HorasTrabajo.Tramo(DIA.atTime(23,56), DIA.atTime(23,59)));
        assertEquals(lunes.atStartOfDay(), viernes.prepararSecuencia(parada, lunes, true, laboral).secuencia().get(0).desde());
        assertThrows(ReglaNoCumplida.class, () -> viernes.prepararSecuencia(parada, DIA.plusDays(2), true, laboral));
    }

    private HojaMensual.Linea linea(int periodo, String planta, String proyecto, LocalDateTime ahora) {
        var entrada = new HojaMensual.Entrada("EE","id",proyecto,"tipo","persona",planta,"",5d,2,
                DIA,DIA.plusDays(1),false,H);
        return HojaMensual.linea(entrada,MES.plusMonths(periodo),"",Map.of(),Map.of(),
                new HojaMensual.ReglasHoras(MES, d -> false, ahora));
    }

    @Test void reparteSinTipoNiSetupNiTiemposMuertos() {
        var fin = DIA.plusDays(2).atStartOfDay();
        var a = linea(0,"Vigo","123",fin);
        assertTrue(a.faltas().isEmpty());
        assertEquals(10, a.coste(), 1e-8);
        var b = linea(1,"Vigo","123",fin);
        assertEquals(20.72,b.coste(),1e-8);
        assertEquals(1203d/3600,a.horasNetas()+b.horasNetas(),1e-8);
        assertEquals(0,linea(1,"STC","123",fin).coste());
        assertEquals(0,linea(1,"Vigo","00000 - General",fin).coste());
        assertNull(linea(0,"Vigo","123",DIA.atTime(23,55)));
        assertEquals(5,linea(0,"Vigo","123",DIA.atTime(23,57,30)).coste());
    }

    @Test void limitesYSolapamientos() {
        assertEquals(H, HorarioEnsayo.desdeJson(H.json()).validar(DIA,DIA.plusDays(1)));
        assertThrows(ReglaNoCumplida.class, () -> H.validar(DIA,DIA));
        var invalido = H.json();
        ((com.fasterxml.jackson.databind.node.ObjectNode) invalido.path("secuencia").get(1)).put("inicio","2026-11-21T00:04:59");
        assertThrows(ReglaNoCumplida.class, () -> HorarioEnsayo.desdeJson(invalido));
    }

    @Test void reiniciaTrasParadasYRespetaElOrden() {
        var inicio = DIA.atTime(23,56);
        var manana = DIA.plusDays(1);
        var bloques = java.util.List.of(new HorasTrabajo.Tramo(inicio,manana.atStartOfDay()),
                new HorasTrabajo.Tramo(manana.atTime(0,9),manana.atTime(0,30)));
        var nuevo = H.reubicar(bloques,manana);
        assertEquals(manana.atTime(0,30),nuevo.secuencia().get(0).desde());
        assertEquals(manana.atTime(0,40),nuevo.secuencia().get(1).desde());
        assertEquals(20,nuevo.secuencia().get(0).precio());
        assertSame(nuevo,nuevo.reubicar(bloques,manana));
        assertThrows(ReglaNoCumplida.class, () -> H.reubicar(bloques,DIA));
    }

    @Test void dosHorasCompletasDespuesDeLaParada() {
        for (String parada : java.util.List.of(
                "\"metodo\":\"franjas\",\"fin\":\"2026-11-20T08:00\"",
                "\"metodo\":\"horas\",\"horas\":1.5,\"afectaTurnos\":true",
                "\"metodo\":\"horas\",\"horas\":1.5,\"afectaTurnos\":false")) {
            var h = HorarioEnsayo.desdeJson(JsonJs.leer("""
                {"jornada":8,"paradas":[{"inicio":"2026-11-20T06:30",%s}],
                 "secuencia":[{"nombre":"E-01","inicio":"2026-11-20T06:00","segundos":7200,"precio":140,"tarifa":70}]}
                """.formatted(parada))).validar(DIA,DIA);
            var turno = new HorasTrabajo(h,DIA,DIA,true,d -> true);
            var paso = h.reubicar(turno.paradas(),DIA).secuencia().get(0);
            assertEquals(DIA.atTime(8,0),paso.desde());
            assertEquals(DIA.atTime(10,0),paso.hasta());
            assertEquals(140,paso.precio());
        }
    }
}
