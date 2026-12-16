package com.borgwarner.tbp.infraestructura.excel;

import com.borgwarner.tbp.dominio.operaciones.ReglaNoCumplida;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static com.borgwarner.tbp.infraestructura.excel.ExcelDePrueba.compartida;
import static com.borgwarner.tbp.infraestructura.excel.ExcelDePrueba.numero;
import static com.borgwarner.tbp.infraestructura.excel.ExcelDePrueba.texto;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** D70: lectura del Excel oficial de proyectos (solo columnas C y P). */
class ExcelProyectosOficialesTest {

    @Test
    void leeSoloLasColumnasCYPDeLaHojaConLasCabeceras() {
        byte[] xlsx = ExcelDePrueba.catalogo(new String[]{"ARA-021", "ARA-021 - V2P Visctronic"}, new String[]{"05135", "05135 - Turbo"});
        ExcelProyectosOficiales.Lectura l = ExcelProyectosOficiales.leer(xlsx);
        assertEquals("query (13)", l.hoja());
        assertEquals(List.of(new ExcelProyectosOficiales.Fila(2, "ARA-021", "ARA-021 - V2P Visctronic"),
                new ExcelProyectosOficiales.Fila(3, "05135", "05135 - Turbo")), l.filas());
    }

    @Test
    void cadenasCompartidasRicasEscapesYNumeros() {
        Map<String, List<List<ExcelDePrueba.Celda>>> hojas = new LinkedHashMap<>();
        // Primera hoja sin las cabeceras: se salta.
        hojas.put("Notas", List.of(List.of(texto("A", "Leeme")), List.of(texto("C", "x"))));
        hojas.put("Proyectos", List.of(
                List.of(texto("C", " number "), texto("P", "DESCRIPTION OK")),
                List.of(numero("C", "99999.0"), compartida("P", 0)),
                List.of(compartida("C", 1), compartida("P", 2)),
                List.of(texto("A", "sin C ni P")),
                List.of(numero("C", "1.2345E4"), texto("P", ""))));
        List<String> compartidas = List.of(
                "<si><t xml:space=\"preserve\">99999 - Soporte_x000D_\n</t></si>",
                "<si><t>NA</t></si>",
                "<si><r><t>NA - </t></r><r><rPr><b/></rPr><t>Integración</t></r><rPh sb=\"0\" eb=\"1\"><t>ふりがな</t></rPh></si>");
        ExcelProyectosOficiales.Lectura l = ExcelProyectosOficiales.leer(ExcelDePrueba.libro(hojas, compartidas));
        assertEquals("Proyectos", l.hoja());
        assertEquals(3, l.filas().size(), l.filas().toString());
        assertEquals(new ExcelProyectosOficiales.Fila(2, "99999", "99999 - Soporte\r\n"), l.filas().get(0));
        assertEquals(new ExcelProyectosOficiales.Fila(3, "NA", "NA - Integración"), l.filas().get(1), "sin la guía fonética");
        assertEquals(new ExcelProyectosOficiales.Fila(5, "12345", ""), l.filas().get(2), "número sin notación científica");
    }

    @Test
    void sinCabecerasOSinExcelNoSeLee() {
        Map<String, List<List<ExcelDePrueba.Celda>>> hojas = new LinkedHashMap<>();
        hojas.put("Hoja1", List.of(List.of(texto("A", "Number"), texto("B", "Description OK"))));
        ReglaNoCumplida sinCabeceras = assertThrows(ReglaNoCumplida.class,
                () -> ExcelProyectosOficiales.leer(ExcelDePrueba.libro(hojas, List.of())));
        assertEquals(true, sinCabeceras.getMessage().contains("columna C"), sinCabeceras.getMessage());
        assertThrows(ReglaNoCumplida.class, () -> ExcelProyectosOficiales.leer("no es un excel".getBytes(StandardCharsets.UTF_8)));
        assertThrows(ReglaNoCumplida.class, () -> ExcelProyectosOficiales.leer(new byte[0]));
    }

    @Test
    void escapesDeExcel() {
        assertEquals("a\rb_c", ExcelProyectosOficiales.sinEscapes("a_x000D_b_x005F_c"));
        assertEquals("sin escapes", ExcelProyectosOficiales.sinEscapes("sin escapes"));
    }
}
