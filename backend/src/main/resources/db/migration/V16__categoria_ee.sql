-- El alta de una categoría genera un sufijo aleatorio para group_key.
-- Mantener la clave histórica y reconocer EE en el área correcta al recrearla.
CREATE FUNCTION tbp_banco_ee(codigo_area text, organizacion text, clave_grupo text, categoria text)
RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT (upper(trim(codigo_area)) = 'EMC-EE-STC' OR (
        upper(trim(organizacion)) = 'STC' AND EXISTS (
            SELECT 1 FROM nombre_area a WHERE a.codigo = codigo_area
              AND regexp_replace(upper(trim(a.nombre)), '[[:space:]]+', '', 'g') = 'EMC-EE-STC'
        )
    )) AND (clave_grupo = 'ee_xrl' OR upper(trim(categoria)) = 'EE')
$$;

-- Solo filas que la V15 no pudo reconocer. Conservar tarifas personalizadas
-- y la herencia seleccionada en bancos que ya reconocía la V15.
UPDATE banco SET tarifa_ee = CASE lower(trim(nombre))
    WHEN 'pulse generator - ametek' THEN 44
    WHEN 'arbitrary generator - bolab' THEN 74
    WHEN 'arbitrary generator - spitzenberger' THEN 64
END
WHERE tbp_banco_ee(area, org, group_key, group_name)
  AND (area = 'EMC-EE-STC' AND group_key = 'ee_xrl') IS NOT TRUE
  AND tarifa_ee IS NULL
  AND lower(trim(nombre)) IN ('pulse generator - ametek', 'arbitrary generator - bolab', 'arbitrary generator - spitzenberger');
