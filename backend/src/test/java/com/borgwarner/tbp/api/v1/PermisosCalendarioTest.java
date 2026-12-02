package com.borgwarner.tbp.api.v1;

import com.borgwarner.tbp.api.comun.ManejadorErrores;
import com.borgwarner.tbp.aplicacion.ServicioSesion;
import com.borgwarner.tbp.aplicacion.puertos.AlmacenCalendario;
import com.borgwarner.tbp.aplicacion.puertos.Reloj;
import com.borgwarner.tbp.dominio.calendario.ArchivoFestivos;
import com.borgwarner.tbp.dominio.calendario.Calendario;
import com.borgwarner.tbp.dominio.usuarios.Usuario;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PermisosCalendarioTest {
    private static final String CALENDARIO = "/api/v1/calendario";
    private static final String ARCHIVO = CALENDARIO + "/archivo";
    private static final LocalDate HOY = LocalDate.of(2026, 11, 26);
    private static final Calendario ACTIVO = new Calendario(2026, true, List.of());

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void todosLosRolesPuedenConsultarSinEscribirPeroSoloAdminPuedeModificar(boolean compartido) throws Exception {
        AlmacenCalendario calendario = almacen(compartido);
        for (String rol : List.of(Usuario.ADMIN, Usuario.EDITOR, Usuario.LAB_USER, Usuario.SOLO_LECTURA)) {
            MockMvc api = api(calendario, rol);
            api.perform(get(CALENDARIO)).andExpect(status().isOk()).andExpect(jsonPath("$.compartido").value(compartido));
            api.perform(get(ARCHIVO)).andExpect(status().isOk()).andExpect(jsonPath("$.anio").value(2026));
            api.perform(get(ARCHIVO + "/2027")).andExpect(status().isOk()).andExpect(jsonPath("$.anioActivo").value(2026));
            api.perform(get(ARCHIVO + "/2027/vigo")).andExpect(status().isOk()).andExpect(jsonPath("$[0].fecha").exists());
            if (Usuario.ADMIN.equals(rol)) continue;
            api.perform(put(CALENDARIO).contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("sin-permiso"));
            api.perform(post(CALENDARIO + "/anio").contentType(MediaType.APPLICATION_JSON).content("{\"anio\":2027}"))
                    .andExpect(status().isForbidden());
            api.perform(put(ARCHIVO + "/2027").contentType(MediaType.APPLICATION_JSON).content("{\"activar\":true}"))
                    .andExpect(status().isForbidden());
        }
        verify(calendario, never()).guardar(any());
        verify(calendario, never()).aplicarAnio(any(), eq(2027), any());
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void adminConservaCompatibilidadSinEscribirCambiosVacios(boolean compartido) throws Exception {
        AlmacenCalendario calendario = almacen(compartido);
        MockMvc api = api(calendario, Usuario.ADMIN);
        api.perform(put(ARCHIVO + "/2027").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk());
        verify(calendario, never()).aplicarAnio(any(), eq(2027), any());
        api.perform(put(CALENDARIO).contentType(MediaType.APPLICATION_JSON).content("{\"anio\":2026,\"festivos\":[]}"))
                .andExpect(status().isOk());
        api.perform(post(CALENDARIO + "/anio").contentType(MediaType.APPLICATION_JSON).content("{\"anio\":2027}"))
                .andExpect(status().isOk());
        api.perform(put(ARCHIVO + "/2027").contentType(MediaType.APPLICATION_JSON).content("{\"activar\":true}"))
                .andExpect(status().isOk());
        verify(calendario, times(2)).guardar(any());
        verify(calendario).aplicarAnio(eq(HOY), eq(2027), any());
    }

    private static AlmacenCalendario almacen(boolean compartido) {
        AlmacenCalendario calendario = mock(AlmacenCalendario.class);
        ArchivoFestivos archivo = ArchivoFestivos.legado(ACTIVO);
        when(calendario.compartido()).thenReturn(compartido);
        when(calendario.leer(HOY)).thenReturn(ACTIVO);
        when(calendario.leerArchivo(HOY)).thenReturn(archivo);
        when(calendario.aplicarAnio(eq(HOY), eq(2027), any())).thenReturn(archivo);
        return calendario;
    }

    private static MockMvc api(AlmacenCalendario calendario, String rol) {
        ServicioSesion sesion = new ServicioSesion(null, null, null, null) {
            @Override public Usuario usuarioActual() { return new Usuario("prueba@ejemplo.local", "Prueba", "", rol); }
        };
        Reloj reloj = mock(Reloj.class);
        when(reloj.hoy()).thenReturn(HOY);
        return MockMvcBuilders.standaloneSetup(new ConfiguracionController(null, null, null, calendario,
                null, null, sesion, reloj, null, null)).setControllerAdvice(new ManejadorErrores()).build();
    }
}
