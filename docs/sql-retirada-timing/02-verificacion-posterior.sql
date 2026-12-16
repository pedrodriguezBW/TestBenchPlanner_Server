-- =============================================================================
-- TestBenchPlanner · Retirada de Timing R&T · 02 · VERIFICACIÓN POSTERIOR
--
-- SOLO LECTURA. Ejecutar DESPUÉS de arrancar la versión con V12 y comparar con
-- la salida guardada de 01-verificacion-previa.sql:
--
--   "C:\Program Files\PostgreSQL\16\bin\psql.exe" -h 127.0.0.1 -p 5432 -U tbp_owner -d tbp ^
--       -f docs\sql-retirada-timing\02-verificacion-posterior.sql -o despues-V12.txt
-- =============================================================================
\set ON_ERROR_STOP on
SET search_path = tbp;
SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY;
\pset footer off

\echo
\echo '== 1. Flyway: 1 a 11 con los mismos checksums que antes y V12 aplicada con éxito; nada fallido'
SELECT installed_rank, version, description, script, checksum, success, installed_on
FROM flyway_schema_history ORDER BY installed_rank;
SELECT count(*) AS fallidas FROM flyway_schema_history WHERE NOT success;

\echo
\echo '== 2. Restos de Timing R&T (TODAS deben salir a 0)'
SELECT 'tablas, índices, secuencias o vistas' AS objeto, count(*) AS restos FROM pg_class
WHERE relnamespace = current_schema()::text::regnamespace AND relname LIKE 'timing\_%'
UNION ALL SELECT 'tipos', count(*) FROM pg_type
WHERE typnamespace = current_schema()::text::regnamespace AND typname LIKE '%timing\_%'
UNION ALL SELECT 'funciones', count(*) FROM pg_proc
WHERE pronamespace = current_schema()::text::regnamespace AND (proname ILIKE '%timing%' OR prosrc ILIKE '%timing\_%')
UNION ALL SELECT 'restricciones', count(*) FROM pg_constraint
WHERE connamespace = current_schema()::text::regnamespace AND conname LIKE 'timing\_%'
UNION ALL SELECT 'vistas que la mencionan', count(*) FROM pg_views
WHERE schemaname = current_schema() AND definition ILIKE '%timing\_%'
UNION ALL SELECT 'vistas materializadas', count(*) FROM pg_matviews
WHERE schemaname = current_schema() AND definition ILIKE '%timing\_%'
UNION ALL SELECT 'triggers', count(*) FROM pg_trigger WHERE tgname ILIKE '%timing%'
UNION ALL SELECT 'permisos', count(*) FROM information_schema.role_table_grants
WHERE table_schema = current_schema() AND table_name LIKE 'timing\_%'
UNION ALL SELECT 'claves foráneas hacia usuario', count(*) FROM pg_constraint
WHERE contype = 'f' AND confrelid = 'usuario'::regclass
UNION ALL SELECT 'claves de configuración', count(*) FROM configuracion_app WHERE clave ILIKE '%timing%';

\echo
\echo '== 3. Estructuras del Planner conservadas'
SELECT tablename FROM pg_tables WHERE schemaname = current_schema() ORDER BY 1;
SELECT column_name, data_type FROM information_schema.columns
WHERE table_schema = current_schema() AND table_name = 'proyecto' ORDER BY ordinal_position;
SELECT tgname AS trigger, tgrelid::regclass AS tabla FROM pg_trigger WHERE tgname = 'proyecto_numero_inicial';
SELECT count(*) AS proyectos, count(numero_proyecto) AS con_numero FROM proyecto;

\echo
\echo '== 4. Permisos de tbp_app y tbp_consulta sobre las tablas del Planner (los mismos que antes)'
SELECT table_name, grantee, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privilegios
FROM information_schema.role_table_grants
WHERE table_schema = current_schema() AND grantee IN ('tbp_app', 'tbp_consulta')
GROUP BY 1, 2 ORDER BY 1, 2;

\echo
\echo '== 5. Auditoría: apuntes de Timing R&T que quedan (hasta ejecutar 03, si se decide)'
SELECT entidad, count(*) AS apuntes FROM auditoria
WHERE entidad IN ('timing_perfil', 'timing_equipo', 'timing_importacion', 'timing_vinculo')
GROUP BY 1 ORDER BY 1;

\echo
\echo '== 6. Candidatos a limpieza administrativa según la auditoría (perfiles asignados desde la aplicación)'
\echo '   El informe completo es el de la verificación previa (sección 11). NO se borra a nadie.'
SELECT DISTINCT ON (a.clave) a.clave AS email, a.despues AS ultimos_perfiles_timing, a.cuando AS desde,
       u.titulo, u.rol, (c.email IS NOT NULL) AS tiene_cuenta
FROM auditoria a
LEFT JOIN usuario u ON u.email = a.clave
LEFT JOIN credencial c ON c.email = a.clave
WHERE a.entidad = 'timing_perfil'
ORDER BY a.clave, a.id DESC;

\echo
\echo '== 7. Huella de los datos del Planner (debe coincidir con la sección 13 de la verificación previa)'
\echo '   Si alguien ha usado la aplicación entre las dos, pueden cambiar ensayo, auditoria, registro_actividad o kpi_semana.'
SELECT 'ensayo' AS tabla, count(*) AS filas, md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) AS huella FROM ensayo t
UNION ALL SELECT 'auditoria', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM auditoria t
UNION ALL SELECT 'registro_actividad', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM registro_actividad t
UNION ALL SELECT 'responsable', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM responsable t
UNION ALL SELECT 'proyecto', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM proyecto t
UNION ALL SELECT 'banco', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM banco t
UNION ALL SELECT 'nombre_area', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM nombre_area t
UNION ALL SELECT 'configuracion_app', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM configuracion_app t
UNION ALL SELECT 'usuario', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM usuario t
UNION ALL SELECT 'recurso', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM recurso t
UNION ALL SELECT 'bloqueo_recurso', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM bloqueo_recurso t
UNION ALL SELECT 'kpi_semana', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM kpi_semana t
UNION ALL SELECT 'aprobacion', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM aprobacion t
UNION ALL SELECT 'tipo_equipo', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM tipo_equipo t
UNION ALL SELECT 'calendario', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM calendario t
UNION ALL SELECT 'festivo', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM festivo t
UNION ALL SELECT 'horario_ensayo', count(*), md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM horario_ensayo t
UNION ALL SELECT 'credencial', count(*), md5(coalesce(string_agg(ROW(t.email, t.hash, t.debe_cambiar)::text, '|' ORDER BY t.email), '')) FROM credencial t
ORDER BY 1;
