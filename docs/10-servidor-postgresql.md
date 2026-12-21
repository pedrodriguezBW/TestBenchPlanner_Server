# 10 · Servidor local con PostgreSQL — hito S1 (base de datos)

Esta guía cubre la instalación de PostgreSQL, el esquema y la configuración
de TestBenchPlanner. Las pruebas usan la base sintética del repositorio.

## 1. Qué incluye S1

| Pieza | Dónde | Qué hace |
|---|---|---|
| Adaptador PostgreSQL | `infraestructura/postgresql/` | Valor de `planner.almacen` (`postgresql`). Implementa los mismos puertos que `local`; dominio, API y React **no cambian**. |
| Estructura | `src/main/resources/db/migration/V1__esquema_inicial.sql` | Tablas, índices y secuencias. Solo por migraciones Flyway. |
| Instalación | `src/main/resources/db/instalacion/01-…sql`, `02-…sql` y `scripts/servidor/crear-base-de-datos.cmd` | Usuarios `tbp_owner`, `tbp_app`, `tbp_consulta`, base `tbp`, esquema `tbp` y permisos. |
| Flyway al arrancar | `MigracionesBaseDatos` | Con `tbp_owner` aplica lo pendiente y valida; si la base no cuadra, **la aplicación no arranca**. |
| Pruebas | `src/test/java/.../postgresql/` y `integracion/*PostgresTest` | Las mismas pruebas que el almacén local, ahora también contra PostgreSQL real. |

No incluye (hitos siguientes): perfil `servidor`, escuchar en la red y festivos
globales (S2); inicio de sesión y cuentas (S3); servicio de Windows, HTTPS,
copias y logs (S4); piloto y corte (S5).

## 2. Diseño de datos

**Modelo híbrido** en los ensayos: columnas para filtrar/ordenar/cruzar y el
`DataJson` íntegro en `data_json` (**texto**, no `jsonb`: `jsonb` reordena
claves y la aplicación compara el texto exacto para detectar conflictos). Las
columnas relacionales se recalculan del `DataJson` en cada guardado y nunca se
usan para planificar: manda el `DataJson`.

| Tabla | Datos | Clave | Notas |
|---|---|---|---|
| `ensayo` | TestBenchPlanner | `uid` | `data_json`, `version` (concurrencia), `orden`, `banco`, `organizacion`, `tipo`, `responsable`, `proyecto`, `cerrado`, `approval_id`, `disponible`, `inicio_real`, `fin_real`, `fecha_cierre`, `creado_en`, `actualizado_en`, `actualizado_por` |
| `auditoria` | — (nueva) | `id` | Antes/después de **cada** cambio: quién, cuándo, entidad, clave, operación (ALTA, MODIFICACION, BAJA, IMPORTACION). Un ensayo borrado se recupera de aquí. |
| `registro_actividad` | TestBenchActivityLog | `id` | El «Activity log» visible. `huella` evita duplicar filas al repetir la importación. |
| `responsable`, `proyecto`, `banco` | TestBenchResponsibles / Projects / Benches | nombre / título | `seq` como Seq; `proyecto.orden_facturacion` (BillingOrder); `banco.tipo_equipo` (EquipmentType) y `banco.area` (Area, vacío = Thermal). |
| `nombre_area`, `configuracion_app` | TestBenchAppConfig | código / clave | `AreaName:<código>` y `CurrentVersion`. Con áreas gestionadas desde la aplicación (D56), además la clave `Areas` (lista JSON de áreas) y los nombres de las áreas nuevas. Desde V4, `FacturacionHorasDesde` (primer mes de facturación por horas, D60). |
| `usuario` | TestBenchUsers | `email` | Rol Admin / Editor / LabUser (D55) / ReadOnly (texto libre: no hace falta migración). En S3 se añadirán aquí las credenciales (migración V2). |
| `recurso`, `bloqueo_recurso` | TestBenchResources / ResourceBlocks | nombre / id | Los bloqueos conservan su identificador en la base de datos. |
| `kpi_semana` | TestBenchKPIHistory | `id` | `anio`, `cw`, `org` + la fila completa en `fila_json`. |
| `aprobacion` | Services approvals database V2 (otro sitio) | Id | Pasa a tabla propia (pendiente de confirmar su gestión, §9.2 del plan). |
| `tipo_equipo` | TestBenchEquipmentTypes | título+año | Facturación. |
| `presencia` | TestBenchPresence | email | Latidos de los últimos 75 s. |
| `horario_ensayo` | — (nueva, V4) | `ensayo_id` | Working Hours de cada ensayo (D59): jornada, horas de inicio y fin, fines de semana, setup, paradas (`jsonb`), nota, `version` y quién/cuándo. Sin clave foránea a `ensayo`: reimportar no la borra. Ver `docs/15-horario-de-ensayos.md`. |

### Proyectos: número y nombre por separado (servidor)

- Cada proyecto guarda el **nombre sin número** (`proyecto.titulo`) y el
  **número** (`proyecto.numero_proyecto`, V6). Hacia fuera la etiqueta sigue
  siendo «número - nombre» (`NombresProyecto.etiqueta`): es lo que guardan los
  ensayos, lo que sale en el desplegable Project y de donde la facturación saca
  el número.
- El trigger `proyecto_numero_inicial` (V6) rellena el número al dar de alta un
  proyecto con título «número - nombre» y sin número.
- Migración V9: separó los títulos con la forma exacta «número - nombre» (si el
  número guardado coincidía, no había choque de nombres y la etiqueta volvía a
  dar el mismo texto). El resto se marca con ⚠️ en Configuración › Projects para
  corregirlo a mano.
- Configuración › Projects: columnas # · Project Number · Name · Billing order.
  Admin y Lab User editan número y nombre en la fila (`PUT /api/v1/proyectos/editar`).
  El cambio conserva id, orden de facturación y posición y se aplica en la misma
  transacción a todos los ensayos que usan el proyecto (abiertos y cerrados,
  solo el campo «project»). Queda en la auditoría.
- Números de la serie 8 en **formato largo** (8 cifras): 80834 → 80000834,
  801786 → 80001786, 800001786 → 80001786. Se aplica al escribir un número en
  Projects. Otras series (10766, 00877…) no se tocan.

- **Catálogo oficial (D70, V13)**: los proyectos importados del Excel oficial
  (`proyecto.oficial`) tienen el número oficial como clave única (alfanumérico,
  con ceros iniciales, «NA» literal) y su etiqueta es siempre «número - nombre».
  El guardado del catálogo conserva los proyectos oficiales y permite ajustar su Billing order; los demás son «históricos» y siguen como hasta ahora. El nombre ya solo
  es único entre los históricos. Con catálogo oficial, un proyecto NUEVO en un
  ensayo tiene que ser oficial. Ver `docs/18-catalogo-oficial-proyectos.md`.

**Campos nuevos**: pueden empezar dentro del `DataJson` sin migración; cuando
haga falta filtrar por ellos, migración nueva con la columna y una línea en
`ColumnasEnsayo`.

### Concurrencia

Cada guardado de ensayos es **una transacción**: se bloquean las filas
afectadas (`SELECT … FOR UPDATE`, en orden de `uid`), se comprueba que su
`DataJson` sigue siendo el que vio el usuario y, si no, se devuelve el mismo
409 de siempre («Otra persona ha cambiado este ensayo») **sin escribir nada**.
Cada escritura suma 1 a `version`. Dos altas del mismo id a la vez también se
detectan. Las listas que se guardan por reconciliación (bancos, proyectos,
usuarios, recursos, KPI, tipos de equipo) se serializan con un cerrojo por
lista.

## 3. Usuarios de base de datos

| Usuario | Uso | Permisos |
|---|---|---|
| `tbp_owner` | Flyway al arrancar | Dueño de la base y del esquema (DDL). |
| `tbp_app` | Aplicación | `SELECT, INSERT, UPDATE, DELETE` en tablas; secuencias. **Sin DDL.** |
| `tbp_consulta` | pgAdmin / DBeaver | Solo `SELECT`; además sus sesiones son de solo lectura. |

Los permisos de `tbp_app` y `tbp_consulta` se conceden **solos** a cada tabla
que cree Flyway (`ALTER DEFAULT PRIVILEGES`), así que las migraciones no llevan
`GRANT`. Escribir desde pgAdmin queda para un administrador y emergencias: se
salta validaciones, `version` y auditoría.

## 4. Cambios de estructura (Flyway)

1. Prototipar en un PostgreSQL de desarrollo (pgAdmin) y quedarse con el SQL.
2. Guardarlo como `backend/src/main/resources/db/migration/V<n>__<descripcion>.sql`
   (V2, V3…). **Nunca** editar una migración ya aplicada. Aplicadas: V1 estructura
   inicial, V2 calendario común, V3 cuentas, V4 horario de los ensayos y
   `FacturacionHorasDesde` (D59, D60), V5 turno, V6–V10 Timing R&T (históricas:
   V6 añadió además `proyecto.numero_proyecto` y V9 separó número y nombre, que
   se conservan), V11 archivo de festivos por año, V12 retirada de Timing R&T
   (borra sus tablas; ver `docs/17-retirada-timing-rt.md`) y V13 catálogo
   oficial de proyectos (columnas `oficial` y `en_ultimo_catalogo`, nombre único
   solo entre históricos, número oficial único; ver `docs/18-catalogo-oficial-proyectos.md`).
3. Adaptar el código y probar (`mvnw clean verify` crea bases nuevas con todas las migraciones).
4. Desplegar: copia de seguridad → arrancar → Flyway aplica lo pendiente y lo
   anota en `tbp.flyway_schema_history`.
5. Al arrancar se valida siempre: si la estructura no cuadra (migración
   retocada, falta alguna con `migrar-al-arrancar=false`…), la aplicación **no
   arranca** y lo dice en el log.

## 5. Instalación y migración de datos

### 5.1 PostgreSQL (una vez, en el PC servidor)

1. Instalar PostgreSQL 16 (instalador oficial para Windows; incluye pgAdmin).
   En `postgresql.conf` dejar `listen_addresses = 'localhost'` (valor por defecto).
2. `scripts\servidor\crear-base-de-datos.cmd`: pide la clave del superusuario
   `postgres` y las tres claves nuevas, y crea usuarios, base y esquema.
3. Crear `backend\config\application-postgresql.yml` (no se versiona) a partir de
   `scripts\servidor\application-postgresql.yml.ejemplo` con las claves de
   `tbp_app` y `tbp_owner`.
4. Arrancar una vez con el perfil `postgresql`: Flyway crea las tablas.
   ```powershell
   cd backend
   .\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=postgresql"
   ```
   En **PowerShell** hacen falta `.\` y las comillas (sin ellas corta el parámetro por
   el punto: «Unknown lifecycle phase ".run.profiles=postgresql"»). En `cmd` vale
   `mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=postgresql`.

### 5.2 Cargar datos existentes

Restaura una copia de PostgreSQL siguiendo el [procedimiento de recuperación](13-despliegue-servidor.md#6-restaurar-una-copia).

## 7. Pruebas

`mvnw.cmd clean verify` arranca un **PostgreSQL temporal** (binarios
`io.zonky.test`, ~10 MB, se descargan de Maven Central la primera vez; no hace
falta instalar nada ni Docker). Para usar un PostgreSQL instalado de desarrollo:

```bat
mvnw.cmd clean verify -Dtbp.pruebas.postgresql.url=jdbc:postgresql://127.0.0.1:5432/postgres -Dtbp.pruebas.postgresql.clave=<clave de postgres>
```

| Prueba | Qué comprueba |
|---|---|
| `ContratoAlmacenesLocalTest` / `ContratoAlmacenesPostgresTest` | **Las mismas 15 pruebas** contra los dos almacenes: orden y texto exacto, conflicto, nada a medias, altas repetidas, último gana, catálogos (columnas de facturación y área, `/clasico` no las borra), D11, usuarios, recursos y bloqueos, foto KPI, tipos de equipo, aprobaciones, actividad, versión, presencia. |
| `ApiPostgresTest`, `AreasPostgresTest`, `ConfiguracionBancosPostgresTest`, `CopiaSeguridadPostgresTest`, `OperacionesInmediatasPostgresTest`, `SoloLecturaPostgresTest`, `ReinicioPostgresTest` | Las pruebas de integración del almacén local (heredan sus casos) con `planner.almacen=postgresql`. |
| `ListasProtegidasPostgresTest` | D11 de punta a punta mirando las tablas (equivale a `ListasProtegidasTest`, que mira ficheros). |
| `ImportacionPostgresTest` | Exportar → importar: manifiesto con huellas, verificación, idempotencia (2.ª importación = 0 cambios y mismas versiones), deshacer cambios hechos en la base, simulación, fichero retocado, ficheros obligatorios, carpeta no vacía, columnas relacionales. |
| `RetiradaTimingMigracionPostgresTest` | V12 sobre una base en V11 con datos de Timing: borra sus seis tablas y todo lo suyo, no cambia datos, estructura ni permisos del Planner ni las migraciones anteriores; instalación nueva sin nada de Timing; limpieza selectiva de la auditoría. |
| `RetiradaTimingPostgresTest` | Modo servidor sin Timing: sin `/api/v1/timing`, sin `timingRoles`, usuarios y cuentas como siempre y renombrado de proyectos en ensayos abiertos y cerrados. |
| `CatalogoOficialMigracionPostgresTest` | V13 sobre una base en V12: no cambia ningún proyecto ni ensayo (todo histórico), arranca solo validando, nombre único solo entre históricos, número oficial único y obligatorio, permisos. |
| `CatalogoOficialProyectosPostgresTest` | Catálogo oficial por la API en modo servidor: previsualizar sin escribir, importar, reimportar sin cambios, números con dos descripciones omitidos (y el oficial que ya existía, conservado), huella de la previsualización, permisos, conciliación con id conservado y facturación idéntica, ambigüedades sin resolver, oficiales que dejan de venir, protecciones y asignación de proyectos a los ensayos. |
| `CatalogoOficialProyectosTest`, `ExcelProyectosOficialesTest` | Limpieza de números y nombres, agrupación de duplicados, números omitidos y lectura del .xlsx (solo columnas C y P), sin base de datos. |
| `EstructuraYPermisosPostgresTest` | Flyway registra V1 y V2 (calendario común, S2); `tbp_app` no puede crear/alterar/borrar tablas; `tbp_consulta` solo lee; validar con `tbp_app`; migración retocada o esquema ausente = no arranca. |
| `ConcurrenciaPostgresTest` | 5 personas guardan a la vez el mismo ensayo: gana 1, 4 conflictos, `version` +1. 4 altas simultáneas del mismo id: 1 fila. |
| `ParidadApiPostgresTest` | Equivalencia de respuestas entre el almacén local y PostgreSQL. |

## 8. Configuración

| Propiedad | Por defecto | Uso |
|---|---|---|
| `planner.almacen` | `local` | `postgresql` para la base de datos. |
| `planner.postgresql.url` | `jdbc:postgresql://127.0.0.1:5432/tbp` | Servidor y base. |
| `planner.postgresql.esquema` | `tbp` | Esquema. |
| `planner.postgresql.usuario-app` / `clave-app` | `tbp_app` / vacío | Conexión del día a día. |
| `planner.postgresql.usuario-propietario` / `clave-propietario` | `tbp_owner` / vacío | Solo Flyway. |
| `planner.postgresql.migrar-al-arrancar` | `true` | `false`: solo valida (con `tbp_app`) y no arranca si falta algo. |
| `planner.postgresql.conexiones-maximas` | `10` | Tamaño del grupo de conexiones. |
| `planner.postgresql.usuario-email` / `usuario-nombre` | `planner.local.usuario-email` | **Provisional hasta S3**: identidad de quien usa la aplicación. |
| `planner.postgresql.reinicio-pruebas` | `false` | Solo pruebas: `/api/v1/local/reinicio` vacía la base y carga un escenario. |

Las claves pueden ir también en variables de entorno: `PLANNER_POSTGRESQL_CLAVEAPP`,
`PLANNER_POSTGRESQL_CLAVEPROPIETARIO`.
