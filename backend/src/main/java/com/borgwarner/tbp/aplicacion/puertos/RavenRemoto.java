package com.borgwarner.tbp.aplicacion.puertos;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.UUID;

public interface RavenRemoto {
    JsonNode solicitar(String metodo, UUID ensayo, String sufijo, String actor, JsonNode datos);
    String enlace(String ruta);
}
