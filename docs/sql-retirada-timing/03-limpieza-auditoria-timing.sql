-- =============================================================================
-- TestBenchPlanner · Retirada de Timing R&T · 03 · LIMPIEZA SELECTIVA DE LA AUDITORÍA
--
-- OPCIONAL Y SUJETA A REVISIÓN. No forma parte de V12 ni se ejecuta sola.
-- Borra de la tabla compartida «auditoria» SOLO los apuntes de estas entidades,
-- que solo anotaba Timing R&T (verificadas en el código de la versión 5.4.0):
--   timing_perfil       perfiles asignados en Users/Rights Management
--   timing_equipo       bancos y cámaras del catálogo de Timing
--   timing_importacion  importaciones del Excel
--   timing_vinculo      correspondencias manuales de personas y proyectos
-- No toca apuntes de usuarios, proyectos, ensayos ni ninguna otra entidad
-- aunque su texto mencione Timing, ni vacía la tabla.
--
-- Requisitos ANTES de ejecutarla:
--   1. Confirmar que no hay que conservar esos apuntes (política de registros).
--   2. Copia de seguridad verificable: herramientas\copia-seguridad.cmd.
--   3. Haber guardado el informe de candidatos (01, sección 11, o 02, sección 6),
--      que usa estos apuntes.
--
-- Por defecto SIMULA (cuenta, borra y deshace). Para aplicar, a propósito:
--   psql -h 127.0.0.1 -p 5432 -U tbp_owner -d tbp -v confirmar=1 -f docs\sql-retirada-timing\03-limpieza-auditoria-timing.sql
-- =============================================================================
\set ON_ERROR_STOP on
SET search_path = tbp;
\pset footer off

BEGIN;

\echo '== Apuntes que se van a borrar, por entidad'
SELECT entidad, count(*) AS apuntes FROM auditoria
WHERE entidad IN ('timing_perfil', 'timing_equipo', 'timing_importacion', 'timing_vinculo')
GROUP BY 1 ORDER BY 1;
SELECT count(*) AS total_auditoria_antes FROM auditoria;

DELETE FROM auditoria
WHERE entidad IN ('timing_perfil', 'timing_equipo', 'timing_importacion', 'timing_vinculo');

SELECT count(*) AS total_auditoria_despues FROM auditoria;
SELECT count(*) AS restos_timing FROM auditoria
WHERE entidad IN ('timing_perfil', 'timing_equipo', 'timing_importacion', 'timing_vinculo');

\if :{?confirmar}
COMMIT;
\echo 'APLICADO: apuntes de Timing R&T borrados de la auditoría.'
\else
ROLLBACK;
\echo 'SIMULACIÓN: no se ha borrado nada. Para aplicar: -v confirmar=1'
\endif
