-- =============================================================================
-- TestBenchPlanner · D70 · Comprobaciones del catálogo oficial de proyectos
-- SOLO LECTURA (la transacción se abre en modo READ ONLY y se deshace al final).
--
--   psql -h 127.0.0.1 -p 5432 -U tbp_owner -d tbp -f docs\sql-catalogo-oficial\verificacion-catalogo-oficial.sql -o catalogo.txt
-- =============================================================================
\set ON_ERROR_STOP on
SET search_path = tbp;
BEGIN READ ONLY;

\echo
\echo '== 1. Migraciones 12 y 13 (V13 = catálogo oficial; nada fallido)'
SELECT installed_rank, version, description, success, installed_on
FROM flyway_schema_history WHERE version IN ('12', '13') OR NOT success ORDER BY installed_rank;

\echo
\echo '== 2. Proyectos por tipo'
SELECT CASE WHEN oficial THEN 'oficial' ELSE 'histórico' END AS tipo,
       count(*) AS proyectos,
       count(*) FILTER (WHERE oficial AND NOT en_ultimo_catalogo) AS no_en_el_ultimo_excel,
       count(*) FILTER (WHERE coalesce(orden_facturacion, '') <> '') AS con_billing_order
FROM proyecto GROUP BY 1 ORDER BY 1;

\echo
\echo '== 3. Números oficiales repetidos (debe salir VACÍO)'
SELECT numero_proyecto, count(*) FROM proyecto WHERE oficial GROUP BY 1 HAVING count(*) > 1;

\echo
\echo '== 4. Etiquetas «número - nombre» repetidas con algún oficial (debe salir VACÍO)'
WITH etiquetas AS (
    SELECT id, oficial,
           CASE WHEN oficial THEN numero_proyecto || ' - ' || titulo
                WHEN coalesce(btrim(numero_proyecto), '') = '' THEN titulo
                WHEN btrim(titulo) LIKE btrim(numero_proyecto) || '%' THEN titulo
                WHEN titulo ~ '^\s*[0-9]{5,}(\s|-)' THEN titulo
                ELSE btrim(numero_proyecto) || ' - ' || titulo END AS etiqueta
    FROM proyecto)
SELECT etiqueta, string_agg('#' || id || CASE WHEN oficial THEN ' (oficial)' ELSE ' (histórico)' END, ', ' ORDER BY id) AS proyectos
FROM etiquetas GROUP BY etiqueta HAVING count(*) > 1 AND bool_or(oficial);

\echo
\echo '== 5. Históricos con el mismo número que un proyecto oficial (revisar a mano; sus ensayos los siguen usando)'
SELECT h.id, h.titulo AS historico, h.numero_proyecto, o.id AS id_oficial, o.titulo AS oficial
FROM proyecto h JOIN proyecto o ON o.oficial AND o.numero_proyecto = upper(btrim(h.numero_proyecto))
WHERE NOT h.oficial ORDER BY h.numero_proyecto, h.id;

\echo
\echo '== 6. Ensayos por tipo de proyecto'
WITH etiquetas AS (
    SELECT oficial,
           CASE WHEN oficial THEN numero_proyecto || ' - ' || titulo
                WHEN coalesce(btrim(numero_proyecto), '') = '' THEN titulo
                WHEN btrim(titulo) LIKE btrim(numero_proyecto) || '%' THEN titulo
                WHEN titulo ~ '^\s*[0-9]{5,}(\s|-)' THEN titulo
                ELSE btrim(numero_proyecto) || ' - ' || titulo END AS etiqueta
    FROM proyecto)
SELECT t.tipo AS proyecto_del_ensayo, t.cerrado, count(*) AS ensayos FROM (
    SELECT e.uid, e.cerrado,
           CASE WHEN coalesce(btrim(e.proyecto), '') = '' THEN 'sin proyecto'
                WHEN EXISTS (SELECT 1 FROM etiquetas x WHERE x.oficial AND x.etiqueta = btrim(e.proyecto)) THEN 'oficial'
                WHEN EXISTS (SELECT 1 FROM etiquetas x WHERE x.etiqueta = btrim(e.proyecto)) THEN 'histórico'
                ELSE 'texto que no está en el catálogo' END AS tipo
    FROM ensayo e) t
GROUP BY 1, 2 ORDER BY 1, 2;

\echo
\echo '== 7. Últimas importaciones del Excel oficial'
SELECT cuando, usuario_nombre, clave AS fichero, despues AS resumen
FROM auditoria WHERE entidad = 'catalogo_oficial' ORDER BY id DESC LIMIT 5;

ROLLBACK;
