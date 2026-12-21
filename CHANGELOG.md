# Changelog

## Sin publicar

- Working Hours bloquea los ensayos eléctricos que ocupen días no laborables con Weekend = No. Al añadir, repetir o reubicar tras una parada se busca un intervalo continuo permitido dentro de la reserva.

## 6.1.1 · En validación

- Dashboard y By Responsible muestran los ensayos del año siguiente en el Gantt anual, incluidos los de febrero. La exportación Excel usa el mismo intervalo anual.
- El año de referencia sigue la semana seleccionada y cubre desde el 1 de enero, incluso cuando cae en la última semana ISO del año anterior.

## 6.1.0

### Ensayos eléctricos y facturación

- Configuration incorpora Electrical Test Catalogue para la categoría EE de EMC-EE-STC. Los administradores definen valores comunes y pueden ajustar la compatibilidad, la duración y la tarifa horaria de cada tipo por banco.
- Working Hours permite añadir, personalizar, repetir y ordenar ensayos por reserva. Los cambios del catálogo respetan los valores ya registrados. La cuadrícula representa los intervalos y tiempos muertos con precisión de segundos.
- Al introducir una parada que interrumpe un ensayo, la aplicación avisa y busca el siguiente hueco para repetirlo completo desde el inicio.
- Las reservas con secuencia eléctrica facturan exclusivamente el tiempo de ensayo transcurrido y su importe proporcional por periodo, incluso sin Equipment Type. Se conserva el coste cero de Product Line STC y el cálculo habitual para reservas sin secuencia.
- Projects y el catálogo eléctrico usan el desplazamiento de la página y muestran 25, 50 o 100 filas. Projects permite recorrer todos los resultados filtrados, incluidos los posteriores al antiguo límite de 300.

### Planificación y Raven

- Con Weekend = No, las barras del Gantt muestran un tramado diagonal suave en fines de semana y festivos. El ensayo conserva su color y la barra sigue siendo continua.
- Compact muestra acciones en la fila y agrupa los detalles desplegables, incluido Approval ID. Las fechas se alinean y la ficha separa el aviso de retraso del motivo.
- Las columnas se reordenan con ratón o teclado y conservan el orden por vista. All columns adapta los anchos al contenido y limita los comentarios largos.
- Se unifican los desplegables de tareas y las vistas del Gantt del banco. Mejoran el contraste del tema claro y la diferenciación visual de las secciones.
- Raven resuelve el responsable a partir del nombre visible en Planner.

### Servidor y datos

- Flyway V15 añade las tarifas y las secuencias eléctricas. V16 reconoce la categoría EE con claves generadas y recupera las tarifas iniciales omitidas en V15.
- PostgreSQL concentra la operación del servidor. Se retiran el adaptador de SharePoint, la migración histórica y la comparación con el entorno anterior. Las pruebas de integración usan una base sintética versionada.

## 6.0.0

- Renovación visual V10 con temas claro y oscuro, logotipo de BorgWarner, navegación SVG, gestor jerárquico de bancos, planificación compacta y ficha editable.
- Integración de tareas con Raven, catálogo oficial de proyectos y retirada de Timing R&T. El historial anterior se conserva en About.
