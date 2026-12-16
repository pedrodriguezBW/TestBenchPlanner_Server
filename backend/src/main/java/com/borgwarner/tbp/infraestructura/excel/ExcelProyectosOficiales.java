package com.borgwarner.tbp.infraestructura.excel;

import com.borgwarner.tbp.dominio.operaciones.ReglaNoCumplida;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;
import org.xml.sax.SAXException;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipInputStream;

/**
 * Lee el Excel oficial de proyectos (.xlsx): solo la columna C («Number») y la
 * columna P («Description OK») de la hoja que tiene esas cabeceras en su primera
 * fila. Lee los valores guardados: no refresca conexiones ni calcula fórmulas.
 *
 * Los textos se devuelven tal cual vienen (con los escapes de Excel «_x000D_»
 * ya traducidos); la limpieza (mayúsculas, espacios, prefijo del número) la
 * hace {@code CatalogoOficialProyectos}. Un número guardado como número (no
 * como texto) se devuelve sin decimales ni notación científica (99999.0 →
 * «99999»); los ceros iniciales solo se conservan si la celda es de texto, como
 * en el Excel oficial.
 */
public final class ExcelProyectosOficiales {

    /** Columna del número oficial y su cabecera. */
    public static final String COLUMNA_NUMERO = "C";
    public static final String CABECERA_NUMERO = "Number";
    /** Columna del nombre oficial y su cabecera. */
    public static final String COLUMNA_DESCRIPCION = "P";
    public static final String CABECERA_DESCRIPCION = "Description OK";

    static final int MAX_FILAS = 20000;
    private static final long LIMITE_XML = 64L * 1024 * 1024;
    private static final String REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    private static final Pattern ESCAPE = Pattern.compile("_x([0-9A-Fa-f]{4})_");
    private static final Pattern REFERENCIA = Pattern.compile("^([A-Z]+)([0-9]+)$");

    private ExcelProyectosOficiales() {
    }

    /** Una fila con datos: número de fila del Excel (1 = cabecera) y los dos textos, sin tocar. */
    public record Fila(int fila, String numero, String descripcion) {
    }

    /** Hoja usada y filas con algo en C o en P (sin la cabecera). */
    public record Lectura(String hoja, List<Fila> filas) {
    }

    public static Lectura leer(byte[] contenido) {
        if (contenido == null || contenido.length == 0) {
            throw new ReglaNoCumplida("El fichero está vacío.");
        }
        try {
            Map<String, byte[]> partes = partes(contenido);
            if (!partes.containsKey("xl/workbook.xml")) {
                throw new ReglaNoCumplida("El fichero no es un Excel .xlsx.");
            }
            List<String> compartidos = new ArrayList<>();
            if (partes.containsKey("xl/sharedStrings.xml")) {
                NodeList cadenas = elementos(xml(partes, "xl/sharedStrings.xml").getDocumentElement(), "si");
                for (int n = 0; n < cadenas.getLength(); n++) {
                    compartidos.add(textoRico((Element) cadenas.item(n)));
                }
            }
            Map<String, String> rutas = rutasHojas(partes);
            NodeList hojas = elementos(xml(partes, "xl/workbook.xml").getDocumentElement(), "sheet");
            for (int n = 0; n < hojas.getLength(); n++) {
                Element hoja = (Element) hojas.item(n);
                String ruta = rutas.get(hoja.getAttributeNS(REL, "id"));
                if (ruta == null || !partes.containsKey(ruta)) {
                    continue;
                }
                List<Fila> filas = filas(xml(partes, ruta), compartidos);
                if (filas != null) {
                    return new Lectura(hoja.getAttribute("name"), filas);
                }
            }
        } catch (IOException | SAXException | ParserConfigurationException | IndexOutOfBoundsException | NumberFormatException e) {
            throw new ReglaNoCumplida("No se ha podido leer el Excel. Comprueba que es un .xlsx guardado con Excel.");
        }
        throw new ReglaNoCumplida("El Excel no tiene ninguna hoja con «" + CABECERA_NUMERO + "» en la columna " + COLUMNA_NUMERO
                + " y «" + CABECERA_DESCRIPCION + "» en la columna " + COLUMNA_DESCRIPCION + " de la primera fila.");
    }

    /** Traduce los escapes de Excel («_x000D_» = retorno de carro, «_x005F_» = «_»). */
    public static String sinEscapes(String texto) {
        if (texto == null || texto.indexOf("_x") < 0) {
            return texto;
        }
        Matcher m = ESCAPE.matcher(texto);
        StringBuilder salida = new StringBuilder();
        while (m.find()) {
            m.appendReplacement(salida, Matcher.quoteReplacement(String.valueOf((char) Integer.parseInt(m.group(1), 16))));
        }
        m.appendTail(salida);
        return salida.toString();
    }

    /**
     * Filas de la hoja, o null si su primera fila no tiene las cabeceras
     * esperadas en C y P (entonces se prueba la hoja siguiente).
     */
    private static List<Fila> filas(Document hoja, List<String> compartidos) {
        NodeList filas = elementos(hoja.getDocumentElement(), "row");
        List<Fila> salida = new ArrayList<>();
        boolean cabecera = false;
        int anterior = 0;
        for (int n = 0; n < filas.getLength(); n++) {
            Element fila = (Element) filas.item(n);
            int numeroFila = fila.hasAttribute("r") ? Integer.parseInt(fila.getAttribute("r")) : anterior + 1;
            anterior = numeroFila;
            Map<String, String> valores = celdas(fila, compartidos);
            if (!cabecera) {
                // La primera fila de la hoja (con contenido) tiene que ser la cabecera.
                if (valores.isEmpty()) {
                    continue;
                }
                if (!CABECERA_NUMERO.equalsIgnoreCase(limpio(valores.get(COLUMNA_NUMERO)))
                        || !CABECERA_DESCRIPCION.equalsIgnoreCase(limpio(valores.get(COLUMNA_DESCRIPCION)))) {
                    return null;
                }
                cabecera = true;
                continue;
            }
            String numero = valores.getOrDefault(COLUMNA_NUMERO, "");
            String descripcion = valores.getOrDefault(COLUMNA_DESCRIPCION, "");
            if (numero.isBlank() && descripcion.isBlank()) {
                continue;
            }
            if (salida.size() >= MAX_FILAS) {
                throw new ReglaNoCumplida("El Excel tiene más de " + MAX_FILAS + " proyectos: revisa que es el catálogo oficial.");
            }
            salida.add(new Fila(numeroFila, numero, descripcion));
        }
        return cabecera ? salida : null;
    }

    /** Valores de las columnas C y P de una fila (las demás no se leen). */
    private static Map<String, String> celdas(Element fila, List<String> compartidos) {
        Map<String, String> valores = new HashMap<>();
        NodeList celdas = elementos(fila, "c");
        int columnaAnterior = 0;
        for (int c = 0; c < celdas.getLength(); c++) {
            Element celda = (Element) celdas.item(c);
            String columna;
            Matcher r = REFERENCIA.matcher(celda.getAttribute("r"));
            if (r.matches()) {
                columna = r.group(1);
                columnaAnterior = indice(columna);
            } else {
                columnaAnterior++;
                columna = letras(columnaAnterior);
            }
            if (!COLUMNA_NUMERO.equals(columna) && !COLUMNA_DESCRIPCION.equals(columna)) {
                continue;
            }
            String tipo = celda.getAttribute("t");
            String valor;
            switch (tipo) {
                case "s" -> {
                    String v = hijo(celda, "v");
                    valor = v.isBlank() ? "" : compartidos.get(Integer.parseInt(v.trim()));
                }
                case "inlineStr" -> {
                    Element is = primerHijo(celda, "is");
                    valor = is == null ? "" : textoRico(is);
                }
                case "str", "e" -> valor = sinEscapes(hijo(celda, "v"));
                case "b" -> valor = "1".equals(hijo(celda, "v").trim()) ? "TRUE" : "FALSE";
                default -> valor = numero(hijo(celda, "v"));
            }
            valores.put(columna, valor == null ? "" : valor);
        }
        return valores;
    }

    /** Número guardado como número: sin «.0» ni notación científica. */
    private static String numero(String v) {
        String t = v == null ? "" : v.trim();
        if (t.isEmpty()) {
            return "";
        }
        try {
            return new BigDecimal(t).stripTrailingZeros().toPlainString();
        } catch (NumberFormatException e) {
            return t;
        }
    }

    private static String limpio(String texto) {
        return texto == null ? "" : texto.replaceAll("[\\s\\u00A0]+", " ").strip();
    }

    /** Texto de un «si» o un «is»: sus «t» directos y los de sus tramos «r» (no la guía fonética «rPh»). */
    private static String textoRico(Element elemento) {
        StringBuilder texto = new StringBuilder();
        for (Node n = elemento.getFirstChild(); n != null; n = n.getNextSibling()) {
            if (!(n instanceof Element e)) {
                continue;
            }
            if ("t".equals(e.getLocalName())) {
                texto.append(e.getTextContent());
            } else if ("r".equals(e.getLocalName())) {
                Element t = primerHijo(e, "t");
                if (t != null) {
                    texto.append(t.getTextContent());
                }
            }
        }
        return sinEscapes(texto.toString());
    }

    private static Element primerHijo(Element padre, String nombre) {
        for (Node n = padre.getFirstChild(); n != null; n = n.getNextSibling()) {
            if (n instanceof Element e && nombre.equals(e.getLocalName())) {
                return e;
            }
        }
        return null;
    }

    private static String hijo(Element padre, String nombre) {
        Element e = primerHijo(padre, nombre);
        return e == null ? "" : e.getTextContent();
    }

    private static int indice(String letras) {
        int n = 0;
        for (char c : letras.toCharArray()) {
            n = n * 26 + (c - 'A' + 1);
        }
        return n;
    }

    private static String letras(int indice) {
        StringBuilder s = new StringBuilder();
        for (int n = indice; n > 0; n = (n - 1) / 26) {
            s.insert(0, (char) ('A' + (n - 1) % 26));
        }
        return s.toString();
    }

    private static Map<String, byte[]> partes(byte[] contenido) throws IOException {
        Map<String, byte[]> partes = new HashMap<>();
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(contenido))) {
            byte[] bloque = new byte[8192];
            long total = 0;
            int entradas = 0;
            for (var entrada = zip.getNextEntry(); entrada != null; entrada = zip.getNextEntry()) {
                if (++entradas > 512) {
                    throw new IOException("Demasiadas entradas");
                }
                String nombre = entrada.getName();
                boolean guardar = nombre.matches("xl/(workbook\\.xml|_rels/workbook\\.xml\\.rels|sharedStrings\\.xml|worksheets/[\\w.-]+\\.xml)");
                ByteArrayOutputStream bytes = guardar ? new ByteArrayOutputStream() : null;
                for (int n = zip.read(bloque); n != -1; n = zip.read(bloque)) {
                    total += n;
                    if (total > LIMITE_XML) {
                        throw new ReglaNoCumplida("El Excel es demasiado grande.");
                    }
                    if (bytes != null) {
                        bytes.write(bloque, 0, n);
                    }
                }
                if (bytes != null && partes.putIfAbsent(nombre, bytes.toByteArray()) != null) {
                    throw new IOException("Entrada duplicada");
                }
            }
        }
        return partes;
    }

    /** Id de relación → ruta de la hoja dentro del .xlsx. */
    private static Map<String, String> rutasHojas(Map<String, byte[]> partes)
            throws IOException, SAXException, ParserConfigurationException {
        Map<String, String> rutas = new HashMap<>();
        if (!partes.containsKey("xl/_rels/workbook.xml.rels")) {
            return rutas;
        }
        NodeList relaciones = elementos(xml(partes, "xl/_rels/workbook.xml.rels").getDocumentElement(), "Relationship");
        for (int n = 0; n < relaciones.getLength(); n++) {
            Element r = (Element) relaciones.item(n);
            if ("External".equals(r.getAttribute("TargetMode"))) {
                continue;
            }
            String destino = r.getAttribute("Target");
            String ruta = destino.startsWith("/") ? destino.substring(1) : "xl/" + destino;
            if (ruta.matches("xl/worksheets/[\\w.-]+\\.xml")) {
                rutas.put(r.getAttribute("Id"), ruta);
            }
        }
        return rutas;
    }

    private static Document xml(Map<String, byte[]> partes, String ruta)
            throws IOException, SAXException, ParserConfigurationException {
        byte[] bytes = partes.get(ruta);
        if (bytes == null) {
            throw new IOException("Falta " + ruta);
        }
        DocumentBuilderFactory fabrica = DocumentBuilderFactory.newInstance();
        fabrica.setNamespaceAware(true);
        fabrica.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        fabrica.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        fabrica.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        fabrica.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
        fabrica.setXIncludeAware(false);
        fabrica.setExpandEntityReferences(false);
        return fabrica.newDocumentBuilder().parse(new ByteArrayInputStream(bytes));
    }

    private static NodeList elementos(Element elemento, String nombre) {
        return elemento.getElementsByTagNameNS("*", nombre);
    }
}
