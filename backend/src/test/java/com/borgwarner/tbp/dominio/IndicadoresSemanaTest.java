package com.borgwarner.tbp.dominio;

import com.borgwarner.tbp.dominio.calendario.Calendario;
import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.borgwarner.tbp.dominio.kpi.FiltroOrganizacion;
import com.borgwarner.tbp.dominio.kpi.FotoSoloLectura;
import com.borgwarner.tbp.dominio.kpi.IndicadoresSemana;
import com.borgwarner.tbp.dominio.planificacion.ConfiguracionBancos;
import com.borgwarner.tbp.dominio.planificacion.ContextoPlan;
import com.borgwarner.tbp.dominio.planificacion.FilaGuardada;
import com.borgwarner.tbp.dominio.planificacion.Grupo;
import com.borgwarner.tbp.dominio.planificacion.Planificacion;
import com.borgwarner.tbp.dominio.planificacion.ResultadoPlan;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

class IndicadoresSemanaTest {

    @Test
    void avisaUnaVezPorEnsayoYRespetaSemanaOrganizacionYResponsable() {
        LocalDate lunes = LocalDate.parse("2026-11-02");
        LocalDate hoy = lunes.plusDays(2);
        var config = new ConfiguracionBancos(List.of(new Grupo("termicos", "Térmicos", "#fff", List.of("Banco BW", "Banco CTAG"))),
                Map.of("Banco BW", "BW", "Banco CTAG", "CTAG"));
        var planificacion = Planificacion.desdeFilas(List.of(
                fila("solapa", datos("Banco BW").put("endLock", true).put("endOverride", "2026-11-06")
                        .put("confirmedStart", "2026-10-19")),
                fila("especial", datos("Banco BW").put("confirmedStart", "2026-11-03").put("type", "Maintenance")),
                fila("compromiso", datos("Banco BW").put("confirmedStart", "2026-11-03")),
                fila("otra-semana", datos("Banco BW").put("confirmedStart", "2026-11-09")),
                fila("sin-semana", datos("Banco BW")),
                fila("cerrado", datos("Banco BW").put("confirmedStart", "2026-11-03").put("done", true)),
                fila("declarado", datos("Banco BW").put("confirmedStart", "2026-11-03").put("manualState", "delayed")),
                fila("otra-org", datos("Banco CTAG").put("confirmedStart", "2026-11-03"))
        ), config);
        var plan = ResultadoPlan.calcular(planificacion, new ContextoPlan(hoy, new Calendario(2026, false, List.of())));
        var filtro = FiltroOrganizacion.de("BW", config);

        var bloque = IndicadoresSemana.bloque(planificacion, plan, lunes, filtro);
        assertEquals(List.of(
                new IndicadoresSemana.AvisoSugerencia("Banco BW", "solapa", "Proyecto A", "Durability"),
                new IndicadoresSemana.AvisoSugerencia("Banco BW", "compromiso", "Proyecto A", "Durability")
        ), bloque.sugerencias());
        assertEquals(2, bloque.sug());
        assertEquals(List.of("otra-semana"), IndicadoresSemana.bloque(planificacion, plan, lunes.plusWeeks(1), filtro)
                .sugerencias().stream().map(IndicadoresSemana.AvisoSugerencia::id).toList());
        assertEquals(0, IndicadoresSemana.bloque(planificacion, plan, lunes, filtro, e -> e.texto("resp").equals("Otra persona")).sug());

        var foto = FotoSoloLectura.porBanco(planificacion, plan, List.of(lunes), filtro).get("Banco BW").get(0);
        assertEquals(bloque.sugerencias(), foto.sugerencias());
        assertEquals(bloque.sug(), foto.kpi()[3]);
        assertEquals(bloque.sug(), foto.porResponsable().get("Ana")[3]);

        JsonNode json = JsonJs.mapper().valueToTree(bloque);
        assertEquals(2, json.path("sug").asInt());
        assertFalse(json.has("sugerencias"), "el contrato por defecto mantiene solo el contador");
    }

    private static ObjectNode datos(String banco) {
        return JsonJs.objetoVacio().put("_bench", banco).put("project", "Proyecto A").put("type", "Durability")
                .put("resp", "Ana").put("actualStart", "2026-10-20");
    }

    private static FilaGuardada fila(String id, ObjectNode datos) {
        return new FilaGuardada(id, JsonJs.escribir(datos));
    }
}
