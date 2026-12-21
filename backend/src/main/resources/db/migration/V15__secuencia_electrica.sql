ALTER TABLE horario_ensayo ADD COLUMN secuencia jsonb NOT NULL DEFAULT '[]';
ALTER TABLE banco ADD COLUMN tarifa_ee numeric CHECK (tarifa_ee >= 0);
-- Solo para la inicialización. Las modificaciones posteriores conservan la fila del banco.
UPDATE banco SET tarifa_ee = CASE lower(trim(nombre))
    WHEN 'pulse generator - ametek' THEN 44
    WHEN 'arbitrary generator - bolab' THEN 74
    WHEN 'arbitrary generator - spitzenberger' THEN 64
END WHERE area='EMC-EE-STC' AND group_key='ee_xrl';
