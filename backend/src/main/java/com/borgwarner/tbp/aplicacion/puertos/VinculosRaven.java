package com.borgwarner.tbp.aplicacion.puertos;

import java.util.Map;
import java.util.UUID;
import java.util.function.Function;

public interface VinculosRaven {
    record Tarea(long id, String codigo, String ruta) {}
    record Ensayo(UUID origen, Tarea tarea) {}

    Map<String, Tarea> listar(String banco);

    <T> T conEnsayo(String banco, String id, String textoLeido, Function<Ensayo, T> operacion);

    void guardar(UUID origen, String idEnsayo, Tarea tarea, boolean actualizacion);
}
