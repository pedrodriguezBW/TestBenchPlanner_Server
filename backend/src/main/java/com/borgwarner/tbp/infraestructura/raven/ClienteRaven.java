package com.borgwarner.tbp.infraestructura.raven;

import com.borgwarner.tbp.aplicacion.ServicioRaven.Fallo;
import com.borgwarner.tbp.aplicacion.puertos.RavenRemoto;
import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Set;
import java.util.UUID;

@Component
@ConditionalOnProperty(name = {"planner.raven.habilitada", "planner.servidor.activo"}, havingValue = "true")
class ClienteRaven implements RavenRemoto {
    private static final Set<String> LOOPBACK = Set.of("127.0.0.1", "localhost", "[::1]");
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    private final String base;
    private final String publica;
    private final String token;

    ClienteRaven(@Value("${planner.raven.url:}") String url, @Value("${planner.raven.url-publica:}") String publica,
                 @Value("${planner.raven.token:}") String token,
                 @Value("${planner.raven.permitir-http-local:false}") boolean httpLocal) {
        this.base = validarUrl(url, httpLocal);
        this.publica = publica.isBlank() ? base : validarUrl(publica, httpLocal);
        if (!token.matches("[A-Za-z0-9_-]{43,128}")) throw new IllegalStateException("Configure the Raven integration token.");
        this.token = token;
    }

    private static String validarUrl(String valor, boolean httpLocal) {
        URI uri = URI.create(valor.strip());
        boolean tls = "https".equalsIgnoreCase(uri.getScheme());
        boolean local = httpLocal && "http".equals(uri.getScheme()) && uri.getHost() != null && LOOPBACK.contains(uri.getHost());
        if (uri.getHost() == null || uri.getRawUserInfo() != null || uri.getRawQuery() != null || uri.getRawFragment() != null
                || !(tls || local)) throw new IllegalStateException("Configure an HTTPS base URL for Raven.");
        return uri.toString().replaceFirst("/+$", "");
    }

    @Override
    public JsonNode solicitar(String metodo, UUID ensayo, String sufijo, String actor, JsonNode datos) {
        var builder = HttpRequest.newBuilder(URI.create(base + "/api/v1/testlab/integraciones/planner/ensayos/" + ensayo + sufijo))
                .header("Authorization", "Bearer " + token).header("X-Planner-Actor", actor)
                .header("Accept", "application/json").timeout(Duration.ofSeconds(5));
        if (datos != null) builder.header("Content-Type", "application/json");
        try {
            var r = http.send(builder.method(metodo, datos == null ? HttpRequest.BodyPublishers.noBody()
                    : HttpRequest.BodyPublishers.ofString(datos.toString())).build(), HttpResponse.BodyHandlers.ofString());
            int estado = r.statusCode();
            if (estado == 200) {
                JsonNode cuerpo = JsonJs.mapper().readTree(r.body());
                if (cuerpo == null || !cuerpo.isObject()) throw new Fallo(503, "Raven returned an invalid response.");
                return cuerpo;
            }
            if (Set.of(403, 404, 409, 422).contains(estado)) {
                JsonNode cuerpo = JsonJs.mapper().readTree(r.body());
                String mensaje = cuerpo == null ? "Raven rejected the operation." : cuerpo.path("mensaje").asText("Raven rejected the operation.");
                throw new Fallo(estado, mensaje.substring(0, Math.min(350, mensaje.length())));
            }
            throw new Fallo(503, "Raven is unavailable or the service credential was rejected.");
        } catch (IOException e) {
            throw new Fallo(503, "Raven did not respond. Retry from the same trial.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new Fallo(503, "The connection to Raven was interrupted.");
        }
    }

    @Override
    public String enlace(String ruta) {
        if (!ruta.matches("#/ticket/[1-9][0-9]*(\\?servicio=[A-Za-z0-9_.%+~-]+)?")) {
            throw new Fallo(503, "Raven returned an invalid task link.");
        }
        return publica + "/" + ruta;
    }
}
