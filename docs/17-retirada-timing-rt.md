# 17 · Retirada de Timing R&T (D69)

Timing R&T (gestión de tareas del laboratorio, versiones 5.3–5.4) se ha
**eliminado** de TestBenchPlanner el 16-dic-2026. No está oculto ni
desactivado: no queda interfaz, API, clases, permisos, configuración ni tablas
del módulo. Este documento es la referencia técnica de la retirada; la
documentación funcional del módulo (`docs/16-timing-rt.md`) se ha borrado.

## 1. Qué se ha quitado

| Capa | Elementos |
|---|---|
| Interfaz | Selector de aplicaciones «TestBenchPlanner / Timing R&T», rutas `#/timing/…`, `bloques/timing/` (6 ficheros), hojas `timing.css`, `timing-listas.css` y `timing-detalle.css`, perfiles Solicitante/Técnico/Coordinador en Users/Rights Management, avisos y contadores de tareas en Projects, claves de sesión del navegador `tbp-timing-destino`, `tbp-ultima-timing` y `tbp-ultima-planner`, envío de ficheros (`FormData`) en el cliente HTTP. |
| API | Todo `/api/v1/timing/*` (opciones, tareas, operaciones, orden diario, equipos, vinculación, correspondencias, importación del Excel); `timingRoles` en `/api/v1/sesion` y `/api/v1/usuarios`; `timingTasks` en `PUT /api/v1/proyectos/editar`; `timingVinculadas` en `PUT /api/v1/usuarios` y `PUT /api/v1/catalogos`. |
| Backend | `TimingController`, `TimingPostgres`, `ImportadorTiming`, `VinculacionTiming`, `ExcelTiming`; la vinculación automática al arrancar y al guardar usuarios o proyectos; el script de la página de entrada que guardaba enlaces de Timing; el límite de subida de ficheros de `application-servidor.yml` (solo lo usaba la importación del Excel). |
| PostgreSQL | Migración **V12** `V12__eliminar_timing_rt.sql`: borra `timing_avance`, `timing_historial`, `timing_tarea`, `timing_vinculo`, `timing_equipo` y `timing_perfil`, y con ellas sus índices, restricciones, claves foráneas (también la de `timing_perfil` → `usuario`), secuencias IDENTITY, tipos de fila y permisos. |
| Pruebas | `TimingPostgresTest`, `TimingVinculacionPostgresTest`, `frontend/test/timing.test.mjs` y el envío de Excel de `NavegadorPruebas`. |

## 2. Qué se conserva y por qué

- **Proyectos con número y nombre por separado** (V6 + V9): `proyecto.numero_proyecto`,
  el trigger y la función `proyecto_numero_inicial`, `NombresProyecto`, la
  edición en Configuration › Projects y su propagación a los ensayos abiertos y
  cerrados. Llegaron con Timing pero hoy son del Planner (ensayos, desplegable
  Project, facturación). Ver `docs/10-servidor-postgresql.md` §2.
- **Migraciones V6–V10**: no se tocan (Flyway valida sus checksums). En una
  instalación nueva crean las tablas de Timing un momento y V12 las borra.
- **Usuarios y cuentas**: nadie se borra por haber tenido un perfil de Timing,
  aunque su rol del Planner sea Read only. Hay un informe de candidatos a
  limpieza administrativa (§5).
- **Auditoría y registro de actividad**: tablas compartidas; V12 no las toca.
  Los apuntes de Timing tienen un procedimiento de limpieza aparte (§4).
- **Fusión de tres vías (D65)**: sigue igual, pero ya solo protege a los
  usuarios con cuenta, y la red de seguridad vigila `credencial`,
  `horario_ensayo`, `festivo` y `calendario`.

## 3. Migración V12

- Se aplica sola al arrancar, con `tbp_owner`, como cualquier migración
  (`migrar-al-arrancar: true`). Es transaccional: si algo falla no se borra nada
  y el programa no arranca.
- Orden: primero las tablas que dependen de `timing_tarea` (avances, historial),
  después el resto. `DROP TABLE IF EXISTS` **sin CASCADE**: si algún objeto
  ajeno dependiera de ellas, falla en lugar de borrarlo.
- Al final comprueba que no queda ninguna relación `timing_*` en el esquema.
- No depende de que haya tareas, perfiles ni datos.
- **Destructiva**: los datos de Timing solo se pueden recuperar desde una copia
  hecha antes (`actualizar-servidor.cmd` la hace siempre: «antes-de-actualizar»).

## 4. Auditoría: limpieza selectiva (opcional)

Entidades que solo anotaba Timing (comprobadas en el código 5.4.0):
`timing_perfil`, `timing_equipo`, `timing_importacion`, `timing_vinculo`.
`docs/sql-retirada-timing/03-limpieza-auditoria-timing.sql` borra solo esas
entidades, en una transacción, y por defecto **simula** (`-v confirmar=1` para
aplicar). Requisitos: decisión sobre la conservación de registros, copia de
seguridad previa y haber guardado el informe de candidatos (usa esos apuntes).
No se borran apuntes de usuarios, proyectos ni ensayos aunque su texto
mencione Timing, ni se vacía la tabla.

## 5. Comprobaciones (solo lectura)

| Script | Cuándo | Qué |
|---|---|---|
| `docs/sql-retirada-timing/01-verificacion-previa.sql` | Antes de actualizar (base en V11) | Flyway, objetos de Timing, registros que se borrarán, dependencias ajenas (debe salir vacío), funciones/vistas/triggers, claves foráneas, permisos, roles, auditoría, **candidatos a limpieza administrativa**, estructuras de proyectos y huella de los datos del Planner. |
| `docs/sql-retirada-timing/02-verificacion-posterior.sql` | Después | V12 aplicada y 1–11 iguales, restos de Timing (todo a 0), estructuras y permisos del Planner, auditoría pendiente, candidatos según la auditoría y la misma huella de datos. |

Se ejecutan con `psql` y `tbp_owner`; ponen la sesión en solo lectura.

## 6. Volver atrás

El programa anterior necesita las tablas de Timing: arrancaría y respondería a
la comprobación de salud, pero fallaría al leer la sesión (`timingRoles`) y la
lista de usuarios. Por eso, si ya se ha aplicado V12, la opción «¿Volver al
programa anterior?» de `actualizar-servidor.cmd` **no basta** y volver exige
**las dos cosas**: poner el programa
anterior (`app\testbenchplanner.anterior.jar`) **y** restaurar la copia
«antes-de-actualizar» con `herramientas\restaurar-copia.cmd`. Restaurar solo el
programa no basta, y restaurar solo la base dejaría un programa que vuelve a
aplicar V12 al arrancar.

## 7. Pruebas

- `RetiradaTimingMigracionPostgresTest`: base en V11 con datos representativos
  del Planner y de Timing → V12 borra lo de Timing; los datos (huella por tabla),
  la estructura, los permisos y el historial de Flyway del Planner no cambian;
  trigger de proyectos operativo; validación con `tbp_app`; instalación nueva sin
  nada de Timing; limpieza selectiva de la auditoría.
- `RetiradaTimingPostgresTest`: modo servidor sin `/api/v1/timing` (404/405),
  sin `timingRoles`, gestión de usuarios y cuentas igual (también si una
  interfaz antigua envía `timingRoles`) y renombrado de un proyecto en ensayos
  abiertos y cerrados (caso trasladado de `TimingVinculacionPostgresTest`).
- `ReconciliacionTresViasPostgresTest.noBorraUsuariosConCuentaEnElServidor`
  (sustituye a la prueba de usuarios con perfil de Timing).
