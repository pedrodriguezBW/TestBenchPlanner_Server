-- Conserva el año activo y la lista operativa de V2. El archivo es independiente.
ALTER TABLE calendario ADD COLUMN festivos_por_anio jsonb NOT NULL DEFAULT '{}'::jsonb;

WITH por_anio AS (
    SELECT EXTRACT(YEAR FROM fecha)::integer AS anio,
           jsonb_agg(jsonb_build_object('date', to_char(fecha, 'YYYY-MM-DD'), 'name', nombre) ORDER BY fecha) AS festivos
    FROM festivo
    GROUP BY 1
), archivo AS (
    SELECT COALESCE(jsonb_object_agg(anio, festivos), '{}'::jsonb) AS datos FROM por_anio
)
UPDATE calendario c
SET festivos_por_anio = jsonb_build_object(c.anio::text, '[]'::jsonb) || archivo.datos
FROM archivo;
