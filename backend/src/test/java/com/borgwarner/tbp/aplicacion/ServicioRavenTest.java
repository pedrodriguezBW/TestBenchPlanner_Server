package com.borgwarner.tbp.aplicacion;

import com.borgwarner.tbp.aplicacion.puertos.AlmacenCatalogos;
import com.borgwarner.tbp.aplicacion.puertos.RavenRemoto;
import com.borgwarner.tbp.aplicacion.puertos.VinculosRaven;
import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.borgwarner.tbp.dominio.ensayo.Ensayo;
import com.borgwarner.tbp.dominio.planificacion.Planificacion;
import com.borgwarner.tbp.dominio.usuarios.Usuario;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.env.MockEnvironment;

import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ServicioRavenTest {
    private static final String ID = "ensayo-1";
    private static final String BANCO = "Equipo 07";
    private static final UUID ORIGEN = UUID.fromString("8488a40b-260d-41c4-86b4-13e1df0b06da");
    private static final Usuario ACTOR = new Usuario("operador@test.example", "Operador", "", Usuario.EDITOR);
    private static final String RESPONSABLE = "Nombre en Planner";
    private static final String EMAIL = "responsable@test.example";

    private final ServicioPlanificacion planificacion = mock(ServicioPlanificacion.class);
    private final ServicioSesion sesion = mock(ServicioSesion.class);
    private final AlmacenCatalogos catalogos = mock(AlmacenCatalogos.class);
    private final VinculosRaven vinculos = mock(VinculosRaven.class);
    private final RavenRemoto raven = mock(RavenRemoto.class);
    private final MockEnvironment entorno = new MockEnvironment();
    private final ArrayNode usuarios = JsonJs.mapper().createArrayNode();
    private Ensayo ensayo;
    private VinculosRaven.Tarea vinculo;

    @BeforeEach
    void preparar() {
        var datos = JsonJs.objetoVacio().put("id", ID).put("resp", RESPONSABLE).put("type", "Functional")
                .put("project", "P1 - Oficial").put("actualStart", "2026-12-17").put("durManual", 1);
        datos.putArray("resources").add("Recurso auxiliar");
        ensayo = new Ensayo(datos);
        var plan = mock(Planificacion.class);
        when(plan.buscar(BANCO, ID)).thenReturn(Optional.of(ensayo));
        when(plan.textoLeido(ID)).thenReturn("ensayo");
        when(planificacion.vista()).thenReturn(new Vista(plan, null, null));
        when(catalogos.numeroOficial("P1 - Oficial")).thenReturn(Optional.of("P1"));
        tipoEquipo("Climatic Chamber");
        usuarios.addObject().put("responsibleName", RESPONSABLE).put("email", EMAIL.toUpperCase(java.util.Locale.ROOT));
        when(sesion.usuarios()).thenReturn(usuarios);
        when(vinculos.conEnsayo(eq(BANCO), eq(ID), eq("ensayo"), any())).thenAnswer(llamada ->
                llamada.<Function<VinculosRaven.Ensayo, ObjectNode>>getArgument(3).apply(new VinculosRaven.Ensayo(ORIGEN, vinculo)));
        when(raven.solicitar("GET", ORIGEN, "", ACTOR.email(), null)).thenReturn(JsonJs.objetoVacio().putNull("vinculo"));
        var enlace = JsonJs.objetoVacio();
        enlace.putObject("vinculo").put("id", 1).put("codigo", "TEST-1").put("ruta", "#/ticket/1");
        when(raven.solicitar(eq("POST"), eq(ORIGEN), eq(""), eq(ACTOR.email()), any(JsonNode.class))).thenReturn(enlace);
        when(raven.solicitar(eq("PUT"), eq(ORIGEN), eq(""), eq(ACTOR.email()), any(JsonNode.class))).thenReturn(enlace);
        var previo = enlace.deepCopy().put("revision", "0".repeat(64));
        previo.putArray("diferencias");
        when(raven.solicitar(eq("POST"), eq(ORIGEN), eq("/previsualizacion"), eq(ACTOR.email()), any(JsonNode.class))).thenReturn(previo);
    }

    @Test
    void usaElNombreDelBancoComoCamaraYEnviaElCorreoEnElAlta() {
        servicio().crear(BANCO, ID, ACTOR);
        verify(raven).solicitar(eq("POST"), eq(ORIGEN), eq(""), eq(ACTOR.email()),
                argThat(alta -> corresponde(alta.path("campos"), "Cámara Climática", BANCO)));
    }

    @Test
    void resuelveElNombreVisibleDelResponsableSinConfundirloConLaIdentidadDelActor() {
        String nombreVisible = "Nombre completo en Planner";
        ((ObjectNode) usuarios.get(0)).put("title", nombreVisible);
        ensayo.poner("resp", nombreVisible);
        var servicio = servicio();

        servicio.crear(BANCO, ID, ACTOR);
        verify(raven).solicitar(eq("POST"), eq(ORIGEN), eq(""), eq(ACTOR.email()),
                argThat(alta -> EMAIL.equals(alta.path("campos").path("responsable").asText())));

        vinculo = new VinculosRaven.Tarea(1, "TEST-1", "#/ticket/1");
        var previo = servicio.previsualizar(BANCO, ID, ACTOR);
        servicio.actualizar(BANCO, ID, ACTOR, previo);
        verify(raven).solicitar(eq("POST"), eq(ORIGEN), eq("/previsualizacion"), eq(ACTOR.email()),
                argThat(campos -> EMAIL.equals(campos.path("responsable").asText())));
        verify(raven).solicitar(eq("PUT"), eq(ORIGEN), eq(""), eq(ACTOR.email()),
                argThat(cuerpo -> EMAIL.equals(cuerpo.path("campos").path("responsable").asText())));
    }

    @Test
    void enviaLosComentariosComoDescripcionAlCrear() {
        String comentarios = "Check coolant pressure.\nRepeat at nominal flow.";
        ensayo.poner("comments", comentarios);
        servicio().crear(BANCO, ID, ACTOR);
        verify(raven).solicitar(eq("POST"), eq(ORIGEN), eq(""), eq(ACTOR.email()),
                argThat(alta -> comentarios.equals(alta.path("descripcion").asText())));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", " \t\n "})
    void conservaElResumenCuandoLosComentariosEstanVacios(String comentarios) {
        ensayo.poner("comments", comentarios);
        servicio().crear(BANCO, ID, ACTOR);
        String esperado = """
                TestBenchPlanner test ensayo-1
                Project: P1 - Oficial
                Test type: Functional
                Test bench: Equipo 07""";
        verify(raven).solicitar(eq("POST"), eq(ORIGEN), eq(""), eq(ACTOR.email()),
                argThat(alta -> esperado.equals(alta.path("descripcion").asText())));
    }

    @Test
    void aceptaComentariosJustoEnElLimiteDeRaven() {
        String comentarios = "x".repeat(1000);
        ensayo.poner("comments", comentarios);
        servicio().crear(BANCO, ID, ACTOR);
        verify(raven).solicitar(eq("POST"), eq(ORIGEN), eq(""), eq(ACTOR.email()),
                argThat(alta -> comentarios.equals(alta.path("descripcion").asText())));
    }

    @Test
    void rechazaComentariosQueSuperanElLimiteSinSolicitarElAlta() {
        ensayo.poner("comments", "x".repeat(1001));
        var error = assertThrows(ServicioRaven.Fallo.class, () -> servicio().crear(BANCO, ID, ACTOR));
        assertEquals(422, error.estado());
        assertTrue(error.getMessage().contains("1000"));
        verify(raven, never()).solicitar(eq("POST"), any(), anyString(), anyString(), any());
    }

    @Test
    void reconoceOvenYUsaLaEquivalenciaAlPrevisualizarYConfirmar() {
        tipoEquipo(" oven ");
        ensayo.poner("comments", "Updated comments must stay in Planner.");
        entorno.withProperty("planner.raven.camaras.[" + BANCO + "]", "Raven Oven");
        entorno.withProperty("planner.raven.bancos.[" + BANCO + "]", "Banco convencional");
        vinculo = new VinculosRaven.Tarea(1, "TEST-1", "#/ticket/1");
        var servicio = servicio();
        var previo = servicio.previsualizar(BANCO, ID, ACTOR);
        servicio.actualizar(BANCO, ID, ACTOR, previo);
        verify(raven).solicitar(eq("POST"), eq(ORIGEN), eq("/previsualizacion"), eq(ACTOR.email()),
                argThat(campos -> corresponde(campos, "Cámara Climática", "Raven Oven") && !campos.has("descripcion")));
        verify(raven).solicitar(eq("PUT"), eq(ORIGEN), eq(""), eq(ACTOR.email()),
                argThat(cuerpo -> corresponde(cuerpo.path("campos"), "Cámara Climática", "Raven Oven")
                        && !cuerpo.has("descripcion") && !cuerpo.path("campos").has("descripcion")));
    }

    @Test
    void respetaElBancoConvencionalAunqueElEnsayoTengaRecursos() {
        tipoEquipo("Thermal Bench");
        entorno.withProperty("planner.raven.bancos.[" + BANCO + "]", "Raven Bench");
        entorno.withProperty("planner.raven.camaras.[Recurso auxiliar]", "Raven Chamber");
        ensayo.poner("resp", EMAIL);
        servicio().crear(BANCO, ID, ACTOR);
        verify(raven).solicitar(eq("POST"), eq(ORIGEN), eq(""), eq(ACTOR.email()),
                argThat(alta -> corresponde(alta.path("campos"), "Raven Bench", "")));
    }

    @Test
    void rechazaResponsableSinCoincidenciaExactaOConCorreoInvalido() {
        ensayo.poner("resp", "Nombre en");
        var sinMatch = assertThrows(ServicioRaven.Fallo.class, () -> servicio().crear(BANCO, ID, ACTOR));
        assertEquals(422, sinMatch.estado());
        assertTrue(sinMatch.getMessage().contains("no match"));
        ensayo.poner("resp", RESPONSABLE);
        ((ObjectNode) usuarios.get(0)).put("email", "sin correo");
        var invalido = assertThrows(ServicioRaven.Fallo.class, () -> servicio().crear(BANCO, ID, ACTOR));
        assertEquals(422, invalido.estado());
        assertTrue(invalido.getMessage().contains("no valid email"));
        verify(raven, never()).solicitar(eq("POST"), any(), anyString(), anyString(), any());
    }

    @ParameterizedTest
    @ValueSource(strings = {"responsibleName", "title"})
    void rechazaDosUsuariosConElMismoNombreOAlias(String campo) {
        usuarios.addObject().put(campo, RESPONSABLE).put("email", "otro@test.example");
        vinculo = new VinculosRaven.Tarea(1, "TEST-1", "#/ticket/1");
        var ambiguo = assertThrows(ServicioRaven.Fallo.class, () -> servicio().previsualizar(BANCO, ID, ACTOR));
        assertEquals(422, ambiguo.estado());
        assertTrue(ambiguo.getMessage().contains("more than one"));
        verifyNoInteractions(raven);
    }

    private ServicioRaven servicio() {
        return new ServicioRaven(planificacion, sesion, catalogos, vinculos, raven, entorno);
    }

    private void tipoEquipo(String tipo) {
        var catalogo = JsonJs.objetoVacio();
        catalogo.putArray("benches").addObject().put("name", BANCO).put("equipmentType", tipo);
        when(catalogos.leer()).thenReturn(catalogo);
    }

    private static boolean corresponde(JsonNode campos, String banco, String camara) {
        return EMAIL.equals(campos.path("responsable").asText())
                && banco.equals(campos.path("banco").asText()) && camara.equals(campos.path("camara").asText());
    }
}
