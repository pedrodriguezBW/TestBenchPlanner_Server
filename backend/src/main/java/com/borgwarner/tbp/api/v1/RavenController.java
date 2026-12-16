package com.borgwarner.tbp.api.v1;

import com.borgwarner.tbp.api.acceso.IdentidadSesion;
import com.borgwarner.tbp.aplicacion.ServicioRaven;
import com.borgwarner.tbp.aplicacion.ServicioSesion;
import com.borgwarner.tbp.aplicacion.SinPermiso;
import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.borgwarner.tbp.dominio.usuarios.Usuario;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/raven/bancos/{banco}")
@ConditionalOnProperty(name = {"planner.raven.habilitada", "planner.servidor.activo"}, havingValue = "true")
class RavenController {
    private final ServicioRaven raven;
    private final ServicioSesion sesion;

    RavenController(ServicioRaven raven, ServicioSesion sesion) {
        this.raven = raven;
        this.sesion = sesion;
    }

    @GetMapping
    ObjectNode listar(@PathVariable String banco) {
        usuario();
        return raven.listar(banco);
    }

    @PostMapping("/ensayos/{id}")
    ObjectNode crear(@PathVariable String banco, @PathVariable String id) {
        return raven.crear(banco, id, usuario());
    }

    @PostMapping("/ensayos/{id}/previsualizacion")
    ObjectNode previsualizar(@PathVariable String banco, @PathVariable String id) {
        return raven.previsualizar(banco, id, usuario());
    }

    @PutMapping("/ensayos/{id}")
    ObjectNode actualizar(@PathVariable String banco, @PathVariable String id, @RequestBody JsonNode revision) {
        return raven.actualizar(banco, id, usuario(), revision);
    }

    private Usuario usuario() {
        var cuenta = IdentidadSesion.cuenta().orElseThrow(() -> new SinPermiso("Sign in to Planner."));
        Usuario usuario = sesion.usuarioActual();
        if (!cuenta.email().equalsIgnoreCase(usuario.email())) throw new SinPermiso("The session is invalid.");
        return usuario;
    }

    @ExceptionHandler(ServicioRaven.Fallo.class)
    ResponseEntity<ObjectNode> error(ServicioRaven.Fallo fallo) {
        return ResponseEntity.status(fallo.estado()).body(JsonJs.objetoVacio().put("error", "raven").put("mensaje", fallo.getMessage()));
    }
}
