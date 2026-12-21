# Changelog

## Sin publicar

- El catálogo eléctrico permite configurar compatibilidad, duración y tarifa por ensayo y banco. Working Hours ofrece solo los tipos activos compatibles y conserva los valores de las secuencias existentes.
- Configuration incorpora Electrical Test Catalogue con tarifas fijas por hora. Working Hours permite ajustar cada secuencia por reserva y reinicia los ensayos completos tras paradas, con aviso antes de guardar.
- Half-hour grid muestra los intervalos eléctricos y sus huecos con precisión de segundos, incluidos ensayos de menos de media hora.
- V16 reconoce la categoría EE aunque Test Benches genere otra clave al crearla y recupera las tarifas iniciales de los tres modelos omitidos por V15.
- Working Hours en PostgreSQL incorpora un catálogo eléctrico y tarifas por banco para EE de EMC-EE-STC. Las secuencias registradas facturan solo los intervalos transcurridos y reparten el importe entre periodos. Flyway V15 añade las tarifas y las secuencias.
- PostgreSQL concentra la operación del servidor. Se ha retirado el acceso a SharePoint, la migración histórica y la comparación con el entorno anterior.
- Las pruebas cargan una base sintética versionada con datos de planificación, catálogos, usuarios y aprobaciones.
