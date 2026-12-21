# Changelog

## Sin publicar

- V16 reconoce la categoría EE aunque Test Benches genere otra clave al crearla y recupera las tarifas iniciales de los tres modelos omitidos por V15.
- Working Hours en PostgreSQL incorpora un catálogo eléctrico y tarifas por banco para EE de EMC-EE-STC. Las secuencias registradas facturan solo los intervalos transcurridos y reparten el importe entre periodos. Flyway V15 añade las tarifas y las secuencias.
- PostgreSQL concentra la operación del servidor. Se ha retirado el acceso a SharePoint, la migración histórica y la comparación con el entorno anterior.
- Las pruebas cargan una base sintética versionada con datos de planificación, catálogos, usuarios y aprobaciones.
