package com.borgwarner.tbp.infraestructura.postgresql;

import com.borgwarner.tbp.infraestructura.excel.ExcelProyectosOficiales;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** D70: limpieza y análisis del Excel oficial de proyectos (sin base de datos). */
class CatalogoOficialProyectosTest {

    @Test
    void numeroOficialEnMayusculasSinEspaciosSobrantesYConCerosIniciales() {
        assertEquals("ARA-021", CatalogoOficialProyectos.numeroOficial(" ara-021 "));
        assertEquals("05135", CatalogoOficialProyectos.numeroOficial("05135"));
        assertEquals("NA", CatalogoOficialProyectos.numeroOficial("NA"), "NA es un número literal");
        assertEquals("80002225", CatalogoOficialProyectos.numeroOficial("80002225  "));
        assertEquals("3348CU", CatalogoOficialProyectos.numeroOficial("3348cu"));
        assertEquals("AB 12", CatalogoOficialProyectos.numeroOficial("ab\u00A0  12"));
        assertEquals("", CatalogoOficialProyectos.numeroOficial(null));
    }

    @Test
    void nombreOficialSinElPrefijoQueRepiteElNumero() {
        assertEquals("V2P Visctronic - A44 heavy tractor",
                CatalogoOficialProyectos.nombreOficial("ARA-021", "ARA-021 - V2P Visctronic - A44 heavy tractor "));
        assertEquals("Integration - 2 in 1", CatalogoOficialProyectos.nombreOficial("NA", "NA - Integration - 2 in 1"));
        assertEquals("EGR Cooler - EB2 1.2 Gasoline", CatalogoOficialProyectos.nombreOficial("80002225", "80002225   - EGR Cooler  - EB2 1.2 Gasoline"));
        assertEquals("CC FMEA-Council", CatalogoOficialProyectos.nombreOficial("01592", "01592 -  - CC FMEA-Council"), "producto vacío");
        assertEquals("-Other- - FCAS CC EB.0.81.219", CatalogoOficialProyectos.nombreOficial("11332", "11332 - -Other- - FCAS CC EB.0.81.219"),
                "un guion pegado a una palabra no es un separador");
        assertEquals("N/A", CatalogoOficialProyectos.nombreOficial("11008", "11008 -  - N/A_x000D_\n"));
        assertEquals("V2P", CatalogoOficialProyectos.nombreOficial("ARA-021", "ara-021 - V2P"), "el prefijo sin distinguir mayúsculas");
        assertEquals("VW ID.4", CatalogoOficialProyectos.nombreOficial("80002613", "80002613 VW ID.4"));
        assertEquals("1234 - X", CatalogoOficialProyectos.nombreOficial("123", "1234 - X"), "no es el mismo número");
        assertEquals("Sin prefijo", CatalogoOficialProyectos.nombreOficial("777", "Sin prefijo"));
        assertEquals("", CatalogoOficialProyectos.nombreOficial("5", " 5 "), "solo el número: sin nombre");
    }

    private static ExcelProyectosOficiales.Lectura lectura(String[]... filas) {
        List<ExcelProyectosOficiales.Fila> lista = new java.util.ArrayList<>();
        int n = 1;
        for (String[] f : filas) {
            lista.add(new ExcelProyectosOficiales.Fila(++n, f[0], f[1]));
        }
        return new ExcelProyectosOficiales.Lectura("query", lista);
    }

    @Test
    void agrupaDuplicadosIdenticosYPermiteNombresRepetidos() {
        CatalogoOficialProyectos.Analisis a = CatalogoOficialProyectos.analizar(lectura(
                new String[]{"05135", "05135 - Turbo Actuator - SBA"},
                new String[]{"05135 ", "05135  -  Turbo Actuator - SBA"},
                new String[]{"80002067", "80002067 - HVCH - CX735 400V 5kW"},
                new String[]{"99999", "99999 - HVCH - CX735 400V 5kW"}));
        assertEquals(0, a.filasOmitidas());
        assertEquals(3, a.entradas().size());
        assertEquals(List.of(2, 3), a.entradas().get(0).filas(), "las dos filas iguales se agrupan");
        assertEquals("05135 - Turbo Actuator - SBA", a.entradas().get(0).etiqueta());
        assertEquals(1, a.agrupadas().size());
        assertEquals(a.entradas().get(1).nombre(), a.entradas().get(2).nombre(), "mismo nombre con distinto número");
    }

    @Test
    void mismoNumeroConOtroNombreYFilasSinNumeroSeOmiten() {
        CatalogoOficialProyectos.Analisis a = CatalogoOficialProyectos.analizar(lectura(
                new String[]{"10606", "10606 - EGR Module - Gamma2 1.5L MPI"},
                new String[]{"10606", "10606 - EGR Cooler - Gamma 2 1.5L MPI"},
                new String[]{"01160", "01160 - EGR Valve - WP3 EU-V1"},
                new String[]{"01160", "01160 - EGR Valve - WP3 EUV1"},
                new String[]{"", "Sin número"},
                new String[]{"77", "77"},
                new String[]{"NA", "NA - Integration"}));
        assertEquals(2, a.conflictos().size());
        assertEquals(6, a.filasOmitidas(), "las cuatro filas de los dos números con varios nombres y las dos no válidas");
        assertEquals("10606", a.conflictos().get(0).numero());
        assertEquals(List.of(2), a.conflictos().get(0).variantes().get(0).filas());
        assertEquals(List.of(3), a.conflictos().get(0).variantes().get(1).filas());
        assertEquals(2, a.invalidas().size());
        assertEquals(6, a.invalidas().get(0).fila());
        assertEquals(7, a.invalidas().get(1).fila());
        assertEquals(1, a.entradas().size(), "solo se importa NA");
        assertEquals("NA", a.entradas().get(0).numero());
    }

    @Test
    void numerosConLosQueSeReconoceUnProyectoHistorico() {
        assertTrue(CatalogoOficialProyectos.numerosCandidatos(new CatalogoOficialProyectos.Proyecto(1, "Rimac", "80834", false, false))
                .containsAll(Set.of("80834", "80000834")), "Project Number y su formato largo");
        assertTrue(CatalogoOficialProyectos.numerosCandidatos(new CatalogoOficialProyectos.Proyecto(2, "80001755 - Rimac", "", false, false))
                .contains("80001755"), "número al principio del nombre");
        assertTrue(CatalogoOficialProyectos.numerosCandidatos(new CatalogoOficialProyectos.Proyecto(3, "80001755-Rimac", "", false, false))
                .contains("80001755"), "pegado con guion");
        assertTrue(CatalogoOficialProyectos.numerosCandidatos(new CatalogoOficialProyectos.Proyecto(4, "ara-021 - V2P", "", false, false))
                .contains("ARA-021"), "alfanumérico");
        assertFalse(CatalogoOficialProyectos.numerosCandidatos(new CatalogoOficialProyectos.Proyecto(5, "Integration", "", false, false))
                .contains("INTEGRATION"), "una sola palabra no es un número");
    }

    @Test
    void claveDeNombresSinMayusculasNiAcentos() {
        assertEquals("camara climatica", CatalogoOficialProyectos.claveTexto("  Cámara   CLIMÁTICA "));
    }
}
