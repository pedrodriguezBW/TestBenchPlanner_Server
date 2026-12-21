# Interfaz V10 · TestBenchPlanner 6.0.0

## Estructura

- `App.tsx` conserva la navegación por hash, la visibilidad por rol y la exportación de solo lectura. El selector aplica `data-theme` al documento y guarda `tbp_theme` en el navegador. Las páginas de acceso servidas por Java siguen la preferencia del sistema.
- `estilos/v10.css` define las paletas, asigna los nombres de color existentes a los nuevos valores y da estilo a navegación, tablas, formularios, diálogos, KPI y Gantt. `estilos/catalogo.css` contiene las reglas del gestor jerárquico.
- `componentes/Icono.tsx` reúne los trazos SVG de la referencia y el logotipo BorgWarner trazado a partir de la imagen facilitada. La exportación HTML incluye el logotipo en el módulo React.
- `TablaEnsayos.tsx` compone la tabla, el detalle y la ficha a partir de `COLUMNAS`. Los controles conservan sus acciones, validaciones y guardado automático. Cerrar la ficha no descarta cambios. Antes de recargar, espera a que el indicador confirme la sincronización.
- La preferencia `tbp_compacta` guarda la vista elegida. En **All columns**, el orden personalizado prevalece sobre la agrupación inicial. El ajuste de ancho de columnas se conserva.
- `CalendarioBanco.tsx` dibuja las fechas y el progreso recibidos del motor. El color identifica el proyecto y los iconos indican el estado. **Full schedule** conserva la vista diaria con zoom. El Excel sigue usando la matriz de planificación existente.
- `ConfigBancos.tsx` y `GestorAreas.tsx` comparten la selección de área. El buscador recorre el catálogo en memoria, también durante el guardado de cambios. Las operaciones de área requieren PostgreSQL y el rol adecuado.

## Comprobación local reproducible

Con JDK 17 o superior, Node compatible con Vite 7 y Chromium, ejecuta desde la raíz en Linux.

```sh
(cd frontend && npm ci && npm test && npm run build)
(cd backend && sh mvnw -DskipTests package)
(cd herramientas/laboratorio && npm install --no-package-lock)
CHROMIUM_PATH=/usr/bin/chromium node herramientas/laboratorio/pruebas-v10.cjs
```

El ensayo arranca el JAR en la interfaz de bucle local con un puerto libre y ficheros temporales. Comprueba los dos temas, About, búsqueda, edición, persistencia tras recarga y vistas del Gantt. También descarga y abre el HTML de solo lectura con las peticiones de red bloqueadas y comprueba la ficha y el logotipo. Usa un banco de prueba aislado y elimina su directorio al terminar.

Con el escenario anonimizado original, ejecuta además `sh mvnw verify` en `backend` y las [comparaciones históricas](../herramientas/laboratorio/README.md). La prueba aislada no cubre el catálogo corporativo, el servicio de Raven ni los usuarios de producción.
