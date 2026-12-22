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

    private static String marco(String titulo, String cuerpo) {
        return "<!DOCTYPE html><html lang=\"es\"><head><meta charset=\"utf-8\">"
                + "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
                + "<link rel=\"icon\" href=\"/favicon.svg\" type=\"image/svg+xml\">"
                + "<title>TestBenchPlanner · " + escapar(titulo) + "</title><style>"
                + ":root{color-scheme:light;--bg:#f1f5f5;--surface:#fff;--line:#dce5e6;--ink:#172e35;"
                + "--muted:#60767b;--accent:#007d6c;--on:#fff;--error:#b64049}"
                + "@media(prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#101e27;--surface:#182b34;"
                + "--line:#2e444e;--ink:#e8f0f1;--muted:#9aafb5;--accent:#51d5bd;--on:#082e2a;--error:#ff8e97}}"
                + "body{margin:0;font:13px 'Segoe UI',system-ui,sans-serif;background:var(--bg);color:var(--ink);"
                + "display:flex;min-height:100vh;align-items:center;justify-content:center}"
                + ".caja{background:var(--surface);border:1px solid var(--line);border-radius:9px;padding:28px;width:min(360px,78vw)}"
                + "h1{font-size:21px;margin:0 0 5px}h2{font-size:14px;font-weight:400;color:var(--muted);margin:0 0 20px}"
                + "label{display:block;color:var(--muted);margin:14px 0 5px}"
                + "input,button{width:100%;box-sizing:border-box;padding:10px;border-radius:6px;border:1px solid var(--line);"
                + "background:var(--surface);color:var(--ink);font:inherit}input:focus{outline:2px solid var(--accent)}"
                + "button{margin-top:20px;background:var(--accent);color:var(--on);font-weight:600;cursor:pointer}"
                + ".aviso{padding:10px;border:1px solid currentColor;border-radius:6px;margin-bottom:6px}"
                + ".error{color:var(--error)}.nota{color:var(--muted);font-size:12px;margin-top:16px;line-height:1.45}"
                + "a,.info{color:var(--accent)}img{display:block;width:220px;max-width:100%;margin-bottom:20px;border-radius:4px}"
                + "</style></head><body><div class=\"caja\">" + cuerpo + "</div></body></html>";
    }

    private static String aviso(String clase, String texto) {
        return texto == null || texto.isEmpty() ? "" : "<div class=\"aviso " + clase + "\">" + escapar(texto) + "</div>";
    }

    private static final String LOGIN = cargarLogin();

    private static String cargarLogin() {
        try {
            return new ClassPathResource("acceso/login.html").getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    static String entrar(String error, String info) {
        return LOGIN.replace("{{avisos}}", aviso("error", error) + aviso("info", info));
    }

    static String cambiar(String nombre, boolean obligatorio, int longitudMinima, String error) {
        String explicacion = obligatorio
                ? "Has entrado con una contraseña temporal. Elige ahora tu contraseña personal para seguir."
                : "Escribe tu contraseña actual y la nueva.";
        return marco("Cambiar contraseña",
                "<h1>Cambiar contraseña</h1><h2>" + escapar(nombre) + "</h2>"
                        + aviso(obligatorio ? "info" : "", obligatorio ? explicacion : "")
                        + aviso("error", error)
                        + "<form method=\"post\" action=\"/cambiar-clave\">"
                        + "<label for=\"actual\">Contraseña actual" + (obligatorio ? " (la temporal)" : "") + "</label>"
                        + "<input id=\"actual\" name=\"actual\" type=\"password\" autocomplete=\"current-password\" required autofocus>"
                        + "<label for=\"nueva\">Contraseña nueva</label>"
                        + "<input id=\"nueva\" name=\"nueva\" type=\"password\" autocomplete=\"new-password\" required minlength=\""
                        + longitudMinima + "\">"
                        + "<label for=\"repetida\">Repite la contraseña nueva</label>"
                        + "<input id=\"repetida\" name=\"repetida\" type=\"password\" autocomplete=\"new-password\" required minlength=\""
                        + longitudMinima + "\">"
                        + "<button type=\"submit\">Guardar contraseña</button></form>"
                        + "<div class=\"nota\">Al menos " + longitudMinima + " caracteres y distinta de tu email. "
                        + "Al cambiarla se cierran tus otras sesiones abiertas."
                        + (obligatorio ? "" : " <a href=\"/\">Volver sin cambiarla</a>")
                        + "</div><form method=\"post\" action=\"/logout\" style=\"margin-top:6px\">"
                        + "<button type=\"submit\" style=\"background:transparent;color:#9fb1c2;margin-top:6px;font-weight:400\">"
                        + "Cerrar sesión</button></form>");
    }
}
