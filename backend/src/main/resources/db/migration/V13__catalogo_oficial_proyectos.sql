-- =============================================================================
-- TestBenchPlanner · V13 · Catálogo oficial de proyectos (D70)
--
-- Prepara la tabla «proyecto» para el Excel oficial de proyectos. No cambia
-- ningún dato: todos los proyectos que ya existen quedan como «históricos»
-- (oficial = false) y la aplicación funciona igual que antes hasta que se
-- importe el Excel desde Configuration › Projects.
--
--  · oficial: el proyecto viene del catálogo oficial. Su número
--    (numero_proyecto) es el número oficial, único entre los oficiales, en
--    mayúsculas y tal cual (admite letras y ceros iniciales: ARA-021, 05135,
--    NA). No se edita ni se borra a mano.
--  · en_ultimo_catalogo: estaba en el último Excel importado. Los oficiales que
--    dejan de venir se conservan con este valor a false.
--  · El nombre (titulo) ya no es único en toda la tabla: en el catálogo oficial
--    hay proyectos con el mismo nombre y distinto número. Sigue siendo único
--    entre los históricos (la lista de proyectos se guarda por nombre).
--  · La etiqueta «número - nombre» (lo que guardan los ensayos) sigue siendo
--    única: la aplicación lo comprueba al importar y al editar.
--
-- Los permisos de tbp_app y tbp_consulta sobre la tabla cubren las columnas
-- nuevas. Volver a la versión anterior del programa exige restaurar la copia
-- previa (Flyway no arranca con una migración que no conoce).
-- NUNCA cambiar este fichero una vez aplicado.
-- =============================================================================

ALTER TABLE proyecto ADD COLUMN oficial boolean NOT NULL DEFAULT false;
ALTER TABLE proyecto ADD COLUMN en_ultimo_catalogo boolean NOT NULL DEFAULT false;

-- El UNIQUE de titulo (V1) se sustituye por uno solo de los históricos.
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
        WHERE c.conrelid = 'proyecto'::regclass AND c.contype = 'u'
          AND array_length(c.conkey, 1) = 1 AND a.attname = 'titulo'
    LOOP
        EXECUTE format('ALTER TABLE proyecto DROP CONSTRAINT %I', r.conname);
    END LOOP;
END
$$;

CREATE UNIQUE INDEX proyecto_titulo_historico ON proyecto (titulo) WHERE NOT oficial;
CREATE UNIQUE INDEX proyecto_numero_oficial ON proyecto (numero_proyecto) WHERE oficial;
ALTER TABLE proyecto ADD CONSTRAINT proyecto_oficial_con_numero
    CHECK (NOT oficial OR (numero_proyecto IS NOT NULL AND numero_proyecto <> ''));

-- Comprobación: tiene que quedar el índice de los históricos y ningún UNIQUE sobre titulo solo.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
        WHERE c.conrelid = 'proyecto'::regclass AND c.contype = 'u'
          AND array_length(c.conkey, 1) = 1 AND a.attname = 'titulo'
    ) THEN
        RAISE EXCEPTION 'V13: sigue el UNIQUE de proyecto.titulo';
    END IF;
END
$$;
