package com.borgwarner.tbp.infraestructura.excel;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * D70: Excel (.xlsx) mínimo para las pruebas del catálogo oficial de proyectos,
 * hecho a mano con la estructura de Office (libro, relaciones, cadenas
 * compartidas y hojas). Así las pruebas no dependen de ninguna librería.
 */
public final class ExcelDePrueba {

    private static final String MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private static final String REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

    private ExcelDePrueba() {
    }

    /** Una celda: texto en línea, número o índice de una cadena compartida. */
    public record Celda(String columna, String tipo, String valor) {
    }

    public static Celda texto(String columna, String valor) {
        return new Celda(columna, "inlineStr", valor);
    }

    public static Celda numero(String columna, String valor) {
        return new Celda(columna, "n", valor);
    }

    public static Celda compartida(String columna, int indice) {
        return new Celda(columna, "s", String.valueOf(indice));
    }

    /**
     * Catálogo oficial como el de verdad: cabecera Number (C) y Description OK
     * (P), con otras columnas alrededor. Cada proyecto: {número, descripción}.
     */
    public static byte[] catalogo(String[]... proyectos) {
        List<List<Celda>> filas = new ArrayList<>();
        filas.add(List.of(texto("A", "Customer"), texto("C", "Number"), texto("D", "Description"), texto("P", "Description OK"),
                texto("Q", "Item Type")));
        for (String[] p : proyectos) {
            filas.add(List.of(texto("A", "Cliente"), texto("C", p[0]), texto("D", "otra columna que no se usa"), texto("P", p[1]),
                    texto("Q", "Elemento")));
        }
        Map<String, List<List<Celda>>> hojas = new LinkedHashMap<>();
        hojas.put("query (13)", filas);
        return libro(hojas, List.of());
    }

    /** Libro con varias hojas (en su orden) y las cadenas compartidas dadas (XML de cada «si»). */
    public static byte[] libro(Map<String, List<List<Celda>>> hojas, List<String> compartidas) {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bytes)) {
            StringBuilder libro = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                    + "<workbook xmlns=\"" + MAIN + "\" xmlns:r=\"" + REL + "\"><sheets>");
            StringBuilder relaciones = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                    + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">");
            int n = 0;
            for (Map.Entry<String, List<List<Celda>>> hoja : hojas.entrySet()) {
                n++;
                libro.append("<sheet name=\"").append(xml(hoja.getKey())).append("\" sheetId=\"").append(n).append("\" r:id=\"rId")
                        .append(n).append("\"/>");
                relaciones.append("<Relationship Id=\"rId").append(n).append("\" Type=\"").append(REL)
                        .append("/worksheet\" Target=\"worksheets/sheet").append(n).append(".xml\"/>");
                poner(zip, "xl/worksheets/sheet" + n + ".xml", hoja(hoja.getValue()));
            }
            libro.append("</sheets></workbook>");
            relaciones.append("</Relationships>");
            poner(zip, "[Content_Types].xml", "<?xml version=\"1.0\" encoding=\"UTF-8\"?><Types "
                    + "xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"/>");
            poner(zip, "xl/workbook.xml", libro.toString());
            poner(zip, "xl/_rels/workbook.xml.rels", relaciones.toString());
            if (!compartidas.isEmpty()) {
                poner(zip, "xl/sharedStrings.xml", "<?xml version=\"1.0\" encoding=\"UTF-8\"?><sst xmlns=\"" + MAIN + "\">"
                        + String.join("", compartidas) + "</sst>");
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return bytes.toByteArray();
    }

    private static String hoja(List<List<Celda>> filas) {
        StringBuilder s = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?><worksheet xmlns=\"" + MAIN + "\"><sheetData>");
        int r = 0;
        for (List<Celda> fila : filas) {
            r++;
            s.append("<row r=\"").append(r).append("\">");
            for (Celda c : fila) {
                String ref = c.columna() + r;
                switch (c.tipo()) {
                    case "inlineStr" -> s.append("<c r=\"").append(ref).append("\" t=\"inlineStr\"><is><t xml:space=\"preserve\">")
                            .append(xml(c.valor())).append("</t></is></c>");
                    case "s" -> s.append("<c r=\"").append(ref).append("\" t=\"s\"><v>").append(c.valor()).append("</v></c>");
                    default -> s.append("<c r=\"").append(ref).append("\"><v>").append(c.valor()).append("</v></c>");
                }
            }
            s.append("</row>");
        }
        return s.append("</sheetData></worksheet>").toString();
    }

    private static void poner(ZipOutputStream zip, String nombre, String contenido) throws IOException {
        zip.putNextEntry(new ZipEntry(nombre));
        zip.write(contenido.getBytes(StandardCharsets.UTF_8));
        zip.closeEntry();
    }

    static String xml(String texto) {
        return texto.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }
}
