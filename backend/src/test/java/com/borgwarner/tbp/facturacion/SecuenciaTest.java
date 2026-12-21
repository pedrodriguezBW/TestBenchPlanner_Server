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
}
