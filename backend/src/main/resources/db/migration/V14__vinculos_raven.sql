ALTER TABLE ensayo ADD COLUMN raven_origen uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE;

CREATE TABLE ensayo_vinculo_raven (
    origen uuid PRIMARY KEY REFERENCES ensayo(raven_origen) ON DELETE CASCADE,
    tarea_id bigint NOT NULL UNIQUE CHECK (tarea_id > 0),
    codigo text NOT NULL CHECK (btrim(codigo) <> ''),
    ruta text NOT NULL CHECK (ruta LIKE '#/ticket/%')
);
