package com.borgwarner.tbp.configuracion;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configuración de la aplicación (application.yml o argumentos --planner.…).
 * Los valores sensibles se proporcionan en la configuración de cada instalación.
 */
@ConfigurationProperties(prefix = "planner")
public record PropiedadesPlanner(
        /* local | postgresql */
        String almacen,
        /* Fecha fija (aaaa-mm-dd) para reproducir un día concreto; vacío = hoy. */
        String fechaFija,
        /* Carpeta de los datos de este PC (calendario, perfil…). */
        String carpetaUsuario,
        Local local,
        PostgreSql postgresql,
        Servidor servidor) {

    /** Valores de serie para las secciones que no vengan en la configuración. */
    public PropiedadesPlanner {
        postgresql = postgresql == null
                ? new PostgreSql(null, null, null, null, null, null, true, null, null, null, false) : postgresql;
        servidor = servidor == null ? new Servidor(false) : servidor;
    }

    /**
     * Modo servidor (hito S2, perfil «servidor»): una sola instancia en el PC
     * servidor a la que se entra desde el navegador de otros PCs. Exige
     * PostgreSQL, no se apaga al cerrar pestañas y no ofrece /clasico.
     */
    public record Servidor(boolean activo) {
    }

    /** Almacenamiento local en disco (desarrollo y pruebas). */
    public record Local(
            String carpetaDatos,
            String escenarioInicial,
            boolean reiniciarAlArrancar,
            String usuarioEmail,
            String usuarioNombre) {
    }

    /**
     * Base de datos PostgreSQL (planner.almacen=postgresql). Dos usuarios: el
     * propietario solo para Flyway (estructura) y el de la aplicación para el
     * día a día (datos, sin DDL). Las claves nunca van en el repositorio.
     */
    public record PostgreSql(
            String url,
            String esquema,
            String usuarioApp,
            String claveApp,
            String usuarioPropietario,
            String clavePropietario,
            /* true: Flyway aplica lo pendiente al arrancar; false: solo valida */
            boolean migrarAlArrancar,
            Integer conexionesMaximas,
            /* Identidad provisional hasta el inicio de sesión (hito S3). */
            String usuarioEmail,
            String usuarioNombre,
            /* Solo pruebas/laboratorio: habilita /api/v1/local/reinicio sobre la base. */
            boolean reinicioPruebas) {

        public String urlEfectiva() {
            return url == null || url.isBlank() ? "jdbc:postgresql://127.0.0.1:5432/tbp" : url.trim();
        }

        public String esquemaEfectivo() {
            return esquema == null || esquema.isBlank() ? "tbp" : esquema.trim();
        }

        public String usuarioAppEfectivo() {
            return usuarioApp == null || usuarioApp.isBlank() ? "tbp_app" : usuarioApp.trim();
        }

        public String usuarioPropietarioEfectivo() {
            return usuarioPropietario == null || usuarioPropietario.isBlank() ? "tbp_owner" : usuarioPropietario.trim();
        }

        public int conexionesMaximasEfectivas() {
            return conexionesMaximas == null ? 10 : Math.max(2, Math.min(50, conexionesMaximas));
        }
    }
}
