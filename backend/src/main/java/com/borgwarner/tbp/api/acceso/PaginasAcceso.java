package com.borgwarner.tbp.api.acceso;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import org.springframework.core.io.ClassPathResource;

/**
 * Páginas del inicio de sesión (HTML sencillo, sin depender de la interfaz
 * React compilada): entrar y cambiar la contraseña.
 */
final class PaginasAcceso {

    private PaginasAcceso() {
    }

    static String escapar(String texto) {
        if (texto == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder(texto.length());
        for (char c : texto.toCharArray()) {
            switch (c) {
                case '<' -> sb.append("&lt;");
                case '>' -> sb.append("&gt;");
                case '&' -> sb.append("&amp;");
                case '"' -> sb.append("&quot;");
                case '\'' -> sb.append("&#39;");
                default -> sb.append(c);
            }
        }
        return sb.toString();
    }

    private static String aviso(String clase, String texto) {
        return texto == null || texto.isEmpty() ? "" : "<div class=\"aviso " + clase + "\">" + escapar(texto) + "</div>";
    }

    private static final String MARCO = cargar("marco");
    private static final String CAMPO = cargar("campo-clave");
    private static final String LOGIN = cargar("entrar");
    private static final String AYUDA = cargar("ayuda");
    private static final String CAMBIO = cargar("cambiar");

    private static String cargar(String recurso) {
        try {
            return new ClassPathResource("acceso/" + recurso + ".html").getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static String campo(String id, String etiqueta, String placeholder, int minimo) {
        boolean nueva = id.equals("nueva") || id.equals("repetida");
        return CAMPO.replace("{{id}}", id).replace("{{etiqueta}}", etiqueta)
                .replace("{{placeholder}}", placeholder)
                .replace("{{autocompletar}}", nueva ? "new-password" : "current-password")
                .replace("{{atributos}}", nueva ? "minlength=\"" + minimo + "\"" : id.equals("actual") ? "autofocus" : "");
    }

    static String entrar(String error, String info) {
        String formulario = LOGIN.replace("{{clave}}", campo("clave", "Contraseña", "Contraseña de Planner", 0))
                .replace("{{avisos}}", aviso("error", error) + aviso("info", info));
        return MARCO.replace("{{titulo}}", "Entrar").replace("{{modo}}", "login")
                .replace("{{ayuda}}", AYUDA).replace("{{formulario}}", formulario);
    }

    static String cambiar(String nombre, boolean obligatorio, int longitudMinima, String error) {
        String formulario = CAMBIO
                .replace("{{instrucciones}}", obligatorio
                        ? aviso("info", "Has entrado con una contraseña temporal. Elige ahora tu contraseña personal para seguir.") : "")
                .replace("{{actual}}", campo("actual", obligatorio ? "Contraseña actual (la temporal)" : "Contraseña actual",
                        obligatorio ? "Contraseña temporal" : "Contraseña de Planner", 0))
                .replace("{{nueva}}", campo("nueva", "Contraseña nueva", "Nueva contraseña", longitudMinima))
                .replace("{{repetida}}", campo("repetida", "Repite la contraseña nueva", "Confirma la contraseña", longitudMinima))
                .replace("{{minimo}}", Integer.toString(longitudMinima))
                .replace("{{volver}}", obligatorio ? "" : "<a href=\"/\">Volver sin cambiarla</a>")
                .replace("{{error}}", aviso("error", error))
                .replace("{{nombre}}", escapar(nombre));
        return MARCO.replace("{{titulo}}", "Cambiar contraseña").replace("{{modo}}", "cambio")
                .replace("{{ayuda}}", "").replace("{{formulario}}", formulario);
    }
}
