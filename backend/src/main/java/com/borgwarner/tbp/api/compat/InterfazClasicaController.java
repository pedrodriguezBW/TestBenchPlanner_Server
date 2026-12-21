package com.borgwarner.tbp.api.compat;

import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * Sirve la plantilla de exportación de solo lectura y la vista clásica en modo local.
 * Mientras la interfaz React no exista, la raíz redirige aquí.
 */
@Controller
public class InterfazClasicaController {

    private static final String HTML = "clasico/BW_TestBench_Planner_31_Local.html";

    /**
     * El mismo HTML para «📤 Export read-only» de la interfaz nueva: es la base de
     * la foto de solo lectura que se envía al proveedor. Ruta propia porque en
     * modo servidor /clasico no está disponible.
     */
    @GetMapping("/api/v1/exportaciones/plantilla-solo-lectura")
    public ResponseEntity<String> plantillaSoloLectura() throws IOException {
        return clasico();
    }

    @GetMapping("/clasico")
    public ResponseEntity<String> clasico() throws IOException {
        ClassPathResource recurso = new ClassPathResource(HTML);
        if (!recurso.exists()) {
            return ResponseEntity.notFound().build();
        }
        try (InputStream entrada = recurso.getInputStream()) {
            return ResponseEntity.ok().contentType(new MediaType("text", "html", StandardCharsets.UTF_8))
                    .body(new String(entrada.readAllBytes(), StandardCharsets.UTF_8));
        }
    }

    @GetMapping("/")
    public String inicio() {
        return new ClassPathResource("static/index.html").exists() ? "forward:/index.html" : "redirect:/clasico";
    }
}
