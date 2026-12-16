-- =============================================================================
-- TestBenchPlanner · V12 · Retirada de Timing R&T
--
-- El módulo Timing R&T se ha eliminado de la aplicación. Esta migración borra
-- las seis tablas que creaban V6 y V8 y que solo usaba ese módulo, con sus
-- datos: perfiles, equipos, tareas, avances, historial y correspondencias.
--
-- Con cada tabla desaparece también lo que le pertenece: su clave primaria, sus
-- índices (timing_equipo_nombre_ci, timing_tarea_responsable,
-- timing_tarea_tecnico, timing_avance_tarea, timing_historial_tarea), sus
-- restricciones CHECK y UNIQUE, sus claves foráneas (timing_perfil → usuario,
-- timing_avance y timing_historial → timing_tarea), las secuencias de sus
-- columnas IDENTITY y sus permisos.
--
-- Se CONSERVA, porque es de la gestión de proyectos del Planner:
--   · proyecto.numero_proyecto (V6) y la separación nombre/número (V9);
--   · la función y el trigger proyecto_numero_inicial (V6);
--   · la auditoría y el registro de actividad, que son compartidos. Los
--     apuntes de la auditoría con entidad timing_perfil, timing_equipo,
--     timing_importacion o timing_vinculo se limpian, si procede, con el
--     procedimiento aparte de docs/17-retirada-timing-rt.md, tras una copia.
--
-- Sin CASCADE: si algún objeto ajeno a Timing dependiera de estas tablas, la
-- migración fallaría sin borrar nada (Flyway la ejecuta en una transacción) en
-- lugar de llevárselo por delante. IF EXISTS: no depende de que haya datos ni
-- de que la tabla siga existiendo.
--
-- Antes de aplicarla en producción: copia de seguridad verificable (la hace
-- actualizar-servidor.cmd, «antes-de-actualizar»). Volver a la versión
-- anterior del programa exige restaurar esa copia: el programa anterior
-- necesita estas tablas.
-- NUNCA cambiar este fichero una vez aplicado.
-- =============================================================================

-- Primero las que dependen de timing_tarea; después las independientes.
DROP TABLE IF EXISTS timing_avance;
DROP TABLE IF EXISTS timing_historial;
DROP TABLE IF EXISTS timing_tarea;
DROP TABLE IF EXISTS timing_vinculo;
DROP TABLE IF EXISTS timing_equipo;
DROP TABLE IF EXISTS timing_perfil;

-- Comprobación: no queda ninguna tabla, índice, secuencia ni vista de Timing
-- R&T en el esquema de la aplicación.
DO $$
DECLARE
    restos text;
BEGIN
    SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO restos
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = current_schema()
      AND c.relname LIKE 'timing\_%';
    IF restos IS NOT NULL THEN
        RAISE EXCEPTION 'V12: quedan objetos de Timing R&T en el esquema %: %', current_schema(), restos;
    END IF;
END
$$;
