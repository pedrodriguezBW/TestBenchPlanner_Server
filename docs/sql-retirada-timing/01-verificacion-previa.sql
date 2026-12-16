-- =============================================================================
-- TestBenchPlanner · Retirada de Timing R&T · 01 · VERIFICACIÓN PREVIA
--
-- SOLO LECTURA. Ejecutar ANTES de instalar la versión con V12 (base en V11),
-- con el servicio parado o sin usuarios, y GUARDAR la salida:
--
--   "C:\Program Files\PostgreSQL\16\bin\psql.exe" -h 127.0.0.1 -p 5432 -U tbp_owner -d tbp ^
--       -f docs\sql-retirada-timing\01-verificacion-previa.sql -o antes-V12.txt
--
-- Se conecta con tbp_owner porque «credencial» no es legible para tbp_consulta;
-- la sesión se pone en solo lectura y no cambia nada.
-- Si la base o el esquema no se llaman «tbp», ajustar -d y el SET search_path.
-- =============================================================================
\set ON_ERROR_STOP on
SET search_path = tbp;
SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY;
\pset footer off

\echo
\echo '== 1. Historial de Flyway (la última debe ser 11; nada fallido)'
SELECT installed_rank, version, description, script, checksum, success
FROM flyway_schema_history ORDER BY installed_rank;

\echo
\echo '== 2. Objetos de Timing R&T en el esquema (tablas, índices, secuencias, vistas)'
SELECT c.relname AS objeto,
       CASE c.relkind WHEN 'r' THEN 'tabla' WHEN 'i' THEN 'índice' WHEN 'S' THEN 'secuencia'
                      WHEN 'v' THEN 'vista' WHEN 'm' THEN 'vista materializada' ELSE c.relkind::text END AS tipo
FROM pg_class c
WHERE c.relnamespace = current_schema()::text::regnamespace AND c.relname LIKE 'timing\_%'
ORDER BY 2, 1;

\echo
\echo '== 3. Registros que borrará V12'
SELECT 'timing_perfil' AS tabla, count(*) AS filas FROM timing_perfil
UNION ALL SELECT 'timing_equipo', count(*) FROM timing_equipo
UNION ALL SELECT 'timing_tarea', count(*) FROM timing_tarea
UNION ALL SELECT 'timing_avance', count(*) FROM timing_avance
UNION ALL SELECT 'timing_historial', count(*) FROM timing_historial
UNION ALL SELECT 'timing_vinculo', count(*) FROM timing_vinculo;

\echo
\echo '== 4. Objetos AJENOS a Timing que dependen de sus tablas (debe salir VACÍO)'
SELECT pg_describe_object(d.classid, d.objid, d.objsubid) AS objeto_dependiente,
       r.relname AS tabla_timing, d.deptype
FROM pg_depend d
JOIN pg_class r ON d.refclassid = 'pg_class'::regclass AND r.oid = d.refobjid
WHERE r.relnamespace = current_schema()::text::regnamespace
  AND r.relname LIKE 'timing\_%'
  AND pg_describe_object(d.classid, d.objid, d.objsubid) NOT LIKE '%timing\_%';

\echo
\echo '== 5. Funciones, vistas y triggers que mencionan Timing (debe salir VACÍO)'
SELECT 'función' AS tipo, p.proname AS nombre FROM pg_proc p
WHERE p.pronamespace = current_schema()::text::regnamespace AND (p.proname ILIKE '%timing%' OR p.prosrc ILIKE '%timing\_%')
UNION ALL
SELECT 'vista', v.viewname FROM pg_views v WHERE v.schemaname = current_schema() AND v.definition ILIKE '%timing\_%'
UNION ALL
SELECT 'vista materializada', m.matviewname FROM pg_matviews m WHERE m.schemaname = current_schema() AND m.definition ILIKE '%timing\_%'
UNION ALL
SELECT 'trigger', t.tgname FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
WHERE NOT t.tgisinternal AND c.relname LIKE 'timing\_%';

\echo
\echo '== 6. Claves foráneas de Timing (esperadas: timing_perfil→usuario, timing_avance y timing_historial→timing_tarea)'
SELECT conname, conrelid::regclass AS tabla, confrelid::regclass AS referencia
FROM pg_constraint
WHERE contype = 'f' AND (conrelid::regclass::text LIKE 'timing\_%' OR confrelid::regclass::text LIKE 'timing\_%')
ORDER BY 1;

\echo
\echo '== 7. Permisos sobre las tablas de Timing (desaparecen con ellas)'
SELECT table_name, grantee, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privilegios
FROM information_schema.role_table_grants
WHERE table_schema = current_schema() AND table_name LIKE 'timing\_%'
GROUP BY 1, 2 ORDER BY 1, 2;

\echo
\echo '== 8. Roles de base de datos (no existe ninguno propio de Timing)'
SELECT rolname FROM pg_roles WHERE rolname LIKE 'tbp\_%' OR rolname ILIKE '%timing%' ORDER BY 1;

\echo
\echo '== 9. Auditoría: apuntes de Timing R&T por entidad (se conservan tras V12; limpieza aparte, 03)'
SELECT entidad, operacion, count(*) AS apuntes, min(cuando) AS primero, max(cuando) AS ultimo
FROM auditoria
WHERE entidad IN ('timing_perfil', 'timing_equipo', 'timing_importacion', 'timing_vinculo')
GROUP BY 1, 2 ORDER BY 1, 2;
\echo '   Otras entidades con «timing» en el nombre (debe salir VACÍO; si sale alguna, revisarla antes de limpiar)'
SELECT entidad, count(*) AS apuntes FROM auditoria
WHERE entidad ILIKE '%timing%' AND entidad NOT IN ('timing_perfil', 'timing_equipo', 'timing_importacion', 'timing_vinculo')
GROUP BY 1;

\echo
\echo '== 10. Configuración con claves de Timing (debe salir VACÍO)'
SELECT clave, valor FROM configuracion_app WHERE clave ILIKE '%timing%';

\echo
\echo '== 11. Candidatos a limpieza administrativa: personas con perfil de Timing (NO se borran)'
\echo '   rol ReadOnly y sin ensayos como responsable = probablemente solo usaban Timing'
SELECT u.email, u.titulo, u.rol,
       string_agg(p.perfil, ', ' ORDER BY p.perfil) AS perfiles_timing,
       (c.email IS NOT NULL) AS tiene_cuenta, c.ultimo_acceso,
       (SELECT count(*) FROM ensayo e
        WHERE e.responsable IN (u.nombre_responsable, u.titulo)) AS ensayos_como_responsable
FROM usuario u
JOIN timing_perfil p ON p.email = u.email
LEFT JOIN credencial c ON c.email = u.email
GROUP BY u.email, u.titulo, u.rol, u.nombre_responsable, c.email, c.ultimo_acceso
ORDER BY (lower(u.rol) = 'readonly') DESC, u.email;

\echo
\echo '== 12. Proyectos: estructuras del Planner que V12 conserva'
SELECT count(*) AS proyectos, count(numero_proyecto) AS con_numero FROM proyecto;
SELECT tgname AS trigger, tgrelid::regclass AS tabla FROM pg_trigger WHERE tgname = 'proyecto_numero_inicial';

\echo
\echo '== 13. Huella de los datos del Planner (guardar; tras V12 debe salir IGUAL)'
\echo '   «presencia» no se incluye (cambia con cada latido); en «credencial» solo email, hash y cambio obligatorio.'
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
