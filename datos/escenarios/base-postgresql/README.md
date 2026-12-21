# Base PostgreSQL de pruebas

Este conjunto contiene datos sintéticos. Las pruebas cargan los mismos bancos, ensayos, catálogos y usuarios en una base PostgreSQL temporal. El modo local puede usar el mismo conjunto para comprobar que ambos adaptadores se comportan igual.

- `planner.json` conserva el `data_json` de cada ensayo en el orden en que lo escribe Planner. Incluye ensayos abiertos para noviembre de 2026 y cierres en junio y octubre para comprobar los rangos de KPI y facturación.
- `configuracion.json` contiene bancos de BW y CTAG, proyectos y responsables. Las pruebas ejercitan cambios de categoría y de área sobre estos registros.
- `usuarios.json` incluye identidades de prueba para administración, edición y solo lectura. Las pruebas de servidor crean sus propias credenciales.
- Los demás ficheros aportan recursos, aprobaciones e histórico de KPI para las pruebas de consulta y exportación.
