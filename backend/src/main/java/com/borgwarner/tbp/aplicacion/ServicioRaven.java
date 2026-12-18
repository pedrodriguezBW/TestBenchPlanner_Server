package com.borgwarner.tbp.aplicacion;

import com.borgwarner.tbp.aplicacion.puertos.AlmacenCatalogos;
import com.borgwarner.tbp.aplicacion.puertos.RavenRemoto;
import com.borgwarner.tbp.aplicacion.puertos.VinculosRaven;
import com.borgwarner.tbp.dominio.calendario.Fechas;
import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.borgwarner.tbp.dominio.ensayo.Duraciones;
import com.borgwarner.tbp.dominio.ensayo.Ensayo;
import com.borgwarner.tbp.dominio.usuarios.Usuario;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

@Service
@ConditionalOnProperty(name = {"planner.raven.habilitada", "planner.servidor.activo"}, havingValue = "true")
public class ServicioRaven {
    private static final int MAX_DESCRIPCION_RAVEN = 1000;
    private static final String BANCO_CLIMATICO_RAVEN = "Cámara Climática";
    private static final Pattern EMAIL = Pattern.compile("[^@\\s]+@[^@\\s]+");

    public static final class Fallo extends RuntimeException {
        private final int estado;

        public Fallo(int estado, String mensaje) {
            super(mensaje);
            this.estado = estado;
        }

        public int estado() { return estado; }
    }

    private final ServicioPlanificacion planificacion;
    private final ServicioSesion sesion;
    private final AlmacenCatalogos catalogos;
    private final VinculosRaven vinculos;
    private final RavenRemoto raven;
    private final Map<String, String> bancos;
    private final Map<String, String> camaras;

    public ServicioRaven(ServicioPlanificacion planificacion, ServicioSesion sesion, AlmacenCatalogos catalogos,
                        VinculosRaven vinculos, RavenRemoto raven, Environment entorno) {
        this.planificacion = planificacion;
        this.sesion = sesion;
        this.catalogos = catalogos;
        this.vinculos = vinculos;
        this.raven = raven;
        var binder = Binder.get(entorno);
        bancos = binder.bind("planner.raven.bancos", Bindable.mapOf(String.class, String.class)).orElse(Map.of());
        camaras = binder.bind("planner.raven.camaras", Bindable.mapOf(String.class, String.class)).orElse(Map.of());
    }

    public ObjectNode listar(String banco) {
        ObjectNode salida = JsonJs.objetoVacio();
        vinculos.listar(banco).forEach((ensayo, tarea) -> salida.set(ensayo, enlace(tarea)));
        return salida;
    }

    public ObjectNode crear(String banco, String id, Usuario actor) {
        sesion.exigirEscritura(actor);
        Vista vista = planificacion.vista();
        Ensayo ensayo = buscar(vista, banco, id);
        return vinculos.conEnsayo(banco, id, vista.planificacion().textoLeido(id), vinculo -> {
            if (vinculo.tarea() != null) return enlace(vinculo.tarea());
            // Si el servidor remoto confirmó un intento anterior, recupera su vínculo antes de validar otra alta.
            JsonNode existente = raven.solicitar("GET", vinculo.origen(), "", actor.email(), null).path("vinculo");
            VinculosRaven.Tarea tarea;
            if (existente.isObject()) {
                tarea = enlaceRemoto(existente);
            } else {
                var cuerpo = JsonJs.objetoVacio().put("descripcion", descripcion(ensayo, banco));
                cuerpo.set("campos", campos(vista, banco, ensayo));
                tarea = enlaceRemoto(raven.solicitar("POST", vinculo.origen(), "", actor.email(), cuerpo).path("vinculo"));
            }
            ObjectNode salida = enlace(tarea);
            vinculos.guardar(vinculo.origen(), id, tarea, false);
            return salida;
        });
    }

    public ObjectNode previsualizar(String banco, String id, Usuario actor) {
        sesion.exigirEscritura(actor);
        Vista vista = planificacion.vista();
        var campos = campos(vista, banco, buscar(vista, banco, id));
        return vinculos.conEnsayo(banco, id, vista.planificacion().textoLeido(id), vinculo -> {
            exigirVinculo(vinculo);
            var previo = raven.solicitar("POST", vinculo.origen(), "/previsualizacion", actor.email(), campos);
            var salida = JsonJs.objetoVacio().put("revision", previo.path("revision").asText()).put("origen", huella(vinculo, campos));
            salida.set("vinculo", enlace(enlaceRemoto(previo.path("vinculo"))));
            salida.set("diferencias", previo.path("diferencias"));
            return salida;
        });
    }

    public ObjectNode actualizar(String banco, String id, Usuario actor, JsonNode revision) {
        sesion.exigirEscritura(actor);
        Vista vista = planificacion.vista();
        var campos = campos(vista, banco, buscar(vista, banco, id));
        return vinculos.conEnsayo(banco, id, vista.planificacion().textoLeido(id), vinculo -> {
            exigirVinculo(vinculo);
            if (!huella(vinculo, campos).equals(revision.path("origen").asText())) {
                throw new Fallo(409, "The trial has changed. Preview the update again.");
            }
            String esperada = revision.path("revision").asText();
            if (!esperada.matches("[a-f0-9]{64}")) throw new Fallo(409, "Preview the update again.");
            var cuerpo = JsonJs.objetoVacio().put("revision", esperada);
            cuerpo.set("campos", campos);
            var tarea = enlaceRemoto(raven.solicitar("PUT", vinculo.origen(), "", actor.email(), cuerpo).path("vinculo"));
            ObjectNode salida = enlace(tarea);
            vinculos.guardar(vinculo.origen(), id, tarea, true);
            return salida;
        });
    }

    private ObjectNode campos(Vista vista, String banco, Ensayo ensayo) {
        if (ensayo.esTipoEspecial()) throw new Fallo(422, "Bench blocks cannot be sent to Raven.");
        String proyecto = catalogos.numeroOficial(ensayo.texto("project").strip())
                .orElseThrow(() -> new Fallo(422, "Select an official Planner project for this test."));
        String responsable = correoResponsable(ensayo.texto("resp").strip());
        LocalDate inicio = Fechas.dia(ensayo.texto("actualStart"));
        if (inicio == null && ensayo.cerrado()) inicio = Fechas.dia(ensayo.texto("histStart"));
        if (inicio == null) inicio = vista.plan().de(ensayo).inicio();
        if (inicio == null) inicio = Fechas.dia(ensayo.texto("confirmedStart"));
        if (inicio == null) throw new Fallo(422, "Schedule the test before sending it to Raven.");
        double duracion = Duraciones.diasNominales(ensayo) * 24;
        if (!Double.isFinite(duracion) || duracion <= 0) throw new Fallo(422, "Enter a positive nominal test duration.");
        BigDecimal horas = BigDecimal.valueOf(duracion).setScale(6, RoundingMode.HALF_UP).stripTrailingZeros();
        if (horas.signum() <= 0) throw new Fallo(422, "The nominal duration is too small for Raven.");
        boolean climatico = esBancoClimatico(banco);
        return JsonJs.objetoVacio().put("proyecto", proyecto).put("responsable", responsable)
                .put("banco", climatico ? BANCO_CLIMATICO_RAVEN : bancos.getOrDefault(banco, banco))
                .put("camara", climatico ? camaras.getOrDefault(banco, banco) : "")
                .put("fecha", inicio.toString()).put("horas", horas);
    }

    private boolean esBancoClimatico(String banco) {
        for (JsonNode ficha : catalogos.leer().path("benches")) {
            if (banco.equals(ficha.path("name").asText())) {
                String tipo = ficha.path("equipmentType").asText().strip();
                return tipo.equalsIgnoreCase("Climatic Chamber") || tipo.equalsIgnoreCase("Oven");
            }
        }
        return false;
    }

    private String correoResponsable(String responsable) {
        if (responsable.isEmpty()) throw new Fallo(422, "Select a test owner in Planner.");
        boolean porCorreo = EMAIL.matcher(responsable).matches();
        String encontrado = null;
        for (JsonNode usuario : sesion.usuarios()) {
            String correo = usuario.path("email").asText().strip();
            boolean coincide = porCorreo ? correo.equalsIgnoreCase(responsable)
                    : responsable.equals(usuario.path("responsibleName").asText().strip())
                    || responsable.equals(usuario.path("title").asText().strip());
            if (!coincide) continue;
            if (encontrado != null) {
                throw new Fallo(422, "The test owner matches more than one Planner user. Check names and ResponsibleName in Users/Rights Management.");
            }
            encontrado = correo;
        }
        if (encontrado == null) {
            throw new Fallo(422, "The test owner has no match in the Planner user directory.");
        }
        if (encontrado.length() > 320 || !EMAIL.matcher(encontrado).matches()) {
            throw new Fallo(422, "The Planner user for the test owner has no valid email address.");
        }
        return encontrado.toLowerCase(Locale.ROOT);
    }

    private static String descripcion(Ensayo ensayo, String banco) {
        String comentarios = ensayo.texto("comments");
        if (!comentarios.isBlank()) {
            if (comentarios.length() > MAX_DESCRIPCION_RAVEN) {
                throw new Fallo(422, "Shorten Comments to " + MAX_DESCRIPCION_RAVEN + " characters before creating the Raven task.");
            }
            return comentarios;
        }
        String texto = "TestBenchPlanner test " + ensayo.id() + "\nProject: " + ensayo.texto("project")
                + "\nTest type: " + ensayo.texto("type") + "\nTest bench: " + banco;
        String aprobacion = ensayo.texto("approvalId").strip();
        if (!aprobacion.isEmpty()) texto += "\nApproval ID: " + aprobacion;
        return texto.substring(0, Math.min(MAX_DESCRIPCION_RAVEN, texto.length()));
    }

    private static Ensayo buscar(Vista vista, String banco, String id) {
        return vista.planificacion().buscar(banco, id)
                .orElseThrow(() -> new Fallo(404, "The trial is no longer in this test bench."));
    }

    private static void exigirVinculo(VinculosRaven.Ensayo vinculo) {
        if (vinculo.tarea() == null) throw new Fallo(404, "This trial has no linked Raven task.");
    }

    private ObjectNode enlace(VinculosRaven.Tarea tarea) {
        return JsonJs.objetoVacio().put("id", tarea.id()).put("codigo", tarea.codigo()).put("url", raven.enlace(tarea.ruta()));
    }

    private static VinculosRaven.Tarea enlaceRemoto(JsonNode respuesta) {
        long id = respuesta.path("id").asLong();
        String codigo = respuesta.path("codigo").asText();
        String ruta = respuesta.path("ruta").asText();
        if (id <= 0 || codigo.isBlank()) throw new Fallo(503, "Raven returned an invalid task link.");
        return new VinculosRaven.Tarea(id, codigo, ruta);
    }

    private static String huella(VinculosRaven.Ensayo ensayo, ObjectNode campos) {
        try {
            var sha = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(sha.digest((ensayo.origen() + ":" + campos).getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
