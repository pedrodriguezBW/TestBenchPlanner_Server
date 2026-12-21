# Interfaz React de TestBenchPlanner

La [interfaz 6.1.1](../docs/20-interfaz-v10.md) usa los estilos comunes de
`src/estilos/v10.css` y los componentes SVG de `src/componentes/Icono.tsx`.
El prototipo está en `docs/design/planner_design_lab_v10.html`.
La lógica de negocio vive en el backend Java; aquí solo se pinta lo que
devuelve `/api/v1` y se envían los cambios.

- `npm ci` · `npm run build` → `dist/` (Maven lo mete en el jar).
- `npm run dev` → http://127.0.0.1:5173 con el backend arrancado en 5001.
- Sin Node en el PC: `cd ../backend && mvnw.cmd -Pinterfaz clean verify`.

Ejecuta `npm test` antes de empaquetar. El laboratorio puede comprobar el JAR con `node herramientas/laboratorio/pruebas-v10.cjs` desde la raíz.

En el Dashboard, abre el aviso de sugerencias de cualquiera de las dos semanas
para ver los ensayos que cuentan con el filtro Org activo. Cada botón abre el
banco y resalta el ensayo sin modificarlo. Las fotos nuevas de solo lectura
incluyen el detalle; las antiguas siguen mostrando solo el contador.

**Configuration → Approval IDs**: catálogo con búsqueda, filtro Global status
y paginación. Pulsa ID o Requester name para alternar entre orden ascendente y
descendente. En PostgreSQL, Admin puede crear, editar y borrar en la misma
página; Lab User solo puede editar registros existentes. Editor y ReadOnly
pueden consultar el catálogo, al igual que todos los roles en los demás modos.
La lupa de cada ensayo sigue siendo el selector para asignarle un ID.

**By Responsible**: despliega el aviso de aprobación para distinguir los ensayos
sin ID de los que tienen un ID no aprobado. Cada enlace abre el banco y resalta
el ensayo. By Responsible y las estadísticas de KPI ofrecen cuentas Admin y
Editor en el filtro; Manager View y la edición de ensayos conservan los nombres
de los registros existentes.

**Configuration → Calendar** permite consultar y seleccionar cualquier día a todos los perfiles. Solo Admin puede añadir, renombrar o quitar un festivo y aplicar los cambios, incluso en modo local. Tools mantiene Reset; el respaldo JSON conserva su formato.
