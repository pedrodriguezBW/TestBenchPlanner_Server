# TestBenchPlanner 6.0.0

Versión de desarrollo para validación. La interfaz React utiliza la [referencia V10](docs/design/planner_design_lab_v10.html).
El tema claro u oscuro se elige en la cabecera y se recuerda en el navegador.
En un banco, **Compact** permite desplegar los campos adicionales de cada ensayo.
**Test record** abre la ficha editable, también accesible desde el Gantt.
**All columns** reúne las columnas por secciones y admite orden y ancho personalizados.

**Configuration → Test Benches** permite buscar áreas, categorías y bancos.
La selección delimita las acciones disponibles según el rol y el almacén.

### Cambios acumulados desde 5.4.0

- [Retirada de Timing R&T](docs/17-retirada-timing-rt.md). Se retiraron el módulo y sus perfiles exclusivos. La planificación y la facturación siguen disponibles.
- [Catálogo oficial de proyectos](docs/18-catalogo-oficial-proyectos.md). Importación de Excel con vista previa y conciliación, protección de proyectos oficiales y conservación de históricos.
- [Integración con Raven](docs/19-integracion-raven.md). En servidor PostgreSQL con la integración habilitada, Planner permite crear una tarea, abrir el vínculo y revisar los cambios antes de actualizarla. El alta emplea Comments o el resumen de respaldo. Se comunica el correo del responsable y, cuando corresponde, la cámara climática.

Consulta [la guía de interfaz y validación](docs/20-interfaz-v10.md) y el historial de versiones en **Configuration → About**.

Aplicación de planificación de ensayos y ocupación de bancos con React, Spring Boot y PostgreSQL. El modo local sirve para desarrollar y verificar flujos con un conjunto sintético versionado.

Los cambios históricos se registran en el [changelog](CHANGELOG.md).

## Índice

- [Funcionalidad](#funcionalidad)
- [Arquitectura](#arquitectura)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Tecnologías](#tecnologías)
- [Puesta en marcha](#puesta-en-marcha)
- [Pruebas](#pruebas)
- [Configuración](#configuración)
- [APIs e interfaces](#apis-e-interfaces)
- [Datos y seguridad](#datos-y-seguridad)
- [Documentación](#documentación)

## Funcionalidad

| Hito | Resultado incorporado al repositorio | Estado |
|---|---|---|
| **H2b · Protección de datos** | Protección frente a lecturas ausentes, fallidas o vacías; reconciliación bloqueada para evitar sobrescrituras destructivas de listas compartidas. | **Integrado en H2** |
| **H3A · React, bloque A** | Vista de banco: tabla de 30 columnas, Gantt, edición, selección, operaciones de cola, aprobaciones, cierre y lista de ensayos cerrados. | **Terminado** |
| **H3B · React, bloque B** | Dashboard (bloques KPI, plan anual por banco, gráfica de ocupación por CW, tabla de ocupación por tipo de banco, 📊 Update Yearly Status) y «By Responsible» (Manager View, carga del equipo, aviso de IDs sin aprobar). | **Terminado** |
| **H3C · React, bloque C** | KPI History: estadísticas de ensayos cerrados (periodo, responsable, por mes, trimestre y motivo, detalle) y foto semanal (medias, tabla por semana, motivos acumulados) por organización. Incluye la corrección del ciclo de vida (minimizar ya no cierra el backend). | **Terminado** |
| **H3D · React, bloque D** | Equipos auxiliares: columna «Resources» y selector de equipos en los bancos, «List of Equipments» (Gantt por equipo, bloqueos manuales) y «Equipments List» (catálogo, solo Admin). Incluye la separación entre controles de consulta y de escritura en solo lectura. | **Terminado** |
| **H3E · React, bloque E** | Configuración: Test Benches (categorías y bancos; renombrar conserva ensayos, borrar los borra), Projects, Users/Rights Management, Tools (calendario de festivos, IDs live, Reset local), About y Activity log. | **Terminado** |
| **H3F · React, bloque F** | Exportaciones e importaciones: 📊 Excel de los Gantt (banco, Dashboard, «By Responsible», equipos; con foco), ⬇️ Exportar CSV de estadísticas, copia de seguridad JSON (exportar e importar) y 📤 Export read-only. El Excel lo genera el backend Java con el mismo aspecto que la 4.9.4. | **Terminado**; validado en el PC |
| **H5 · Facturación** | Módulo «Billing» separado de la planificación: datos de facturación del ensayo (hora real, paradas con fecha y hora, setup, HV, orden, requester, línea de producto, facturable), motor de periodos y tramos, maestros (categorías, tarifas versionadas, reglas, Controlling; orden del proyecto en Projects y categoría del banco en Test Benches), revisión con ajustes trazables y tarifas excepcionales, aprobación con foto inmutable, reapertura, auditoría y exportaciones. Paridad con las 522 filas de 2026 y la hoja Controlling del Excel. | **Código terminado**; pendiente de `mvnw clean verify` y validación |
| **H7 · Áreas de bancos** | Nivel nuevo por encima de las categorías (Thermal Benches, HVCH - CTAG, HVCH - STC): menú lateral por áreas con selector y secciones plegables, Test Benches por áreas, filtro de dos niveles (área y, en Thermal, Org) en Dashboard, «By Responsible», tarjetas y KPI History, foto semanal por área y filtro Org en List of Equipments. Columna nueva `Area` en TestBenchBenches. Ver `docs/08-areas-de-bancos.md`. | **Código terminado**; pendiente de `mvnw clean verify` y validación |
| **H8 · Gantt general rediseñado** | Dashboard y «By Responsible»: color por proyecto y estado por forma, carriles para ensayos simultáneos con aviso «N en paralelo», ocupación por banco, categorías plegables, pasado atenuado, tarjeta de detalle al pasar el ratón (clic abre el ensayo, F enfoca el proyecto) y foco con ficha resumen, bancos resaltados y flechas de trazabilidad. Ver `docs/09-gantt-rediseno.md`. | **Código terminado**; pendiente de validación |
| **H9 · Gantt a altura libre** | Dashboard y «By Responsible»: sin tirador en la tarjeta del Gantt, que ocupa todo el alto que necesita (sin scroll vertical propio), con cabecera y barra horizontal que acompañan al scroll de la página. En la 6.0.0 la tabla tiene altura automática y el Gantt queda debajo sin divisor ajustable. Ver `docs/09-gantt-rediseno.md`. | **Código terminado**; pendiente de validación |
| **S2 · Servidor: modo servidor** | Perfil `servidor` (dirección y puerto configurables, solo PostgreSQL, comprobado al arrancar); sin apagado por pestañas; sin `/clasico` ni API antigua; Export read-only desde `/api/v1/exportaciones/plantilla-solo-lectura`; calendario común en la base (V2) que solo cambia un Admin; Tools › Reset solo del navegador; scripts para arrancar y abrir el puerto. Ver `docs/11-modo-servidor.md`. | **Probado** en el PC corporativo (17-nov-2026); acceso desde otro PC pendiente (en el servidor) |
| **S3 · Servidor: inicio de sesión** | Solo en modo servidor: formulario y sesión (Spring Security), contraseñas BCrypt en `credencial` (V3, no legible por `tbp_consulta`), roles de Users/Rights Management leídos en cada petición, contraseña temporal generada por un Admin con cambio obligatorio, bloqueo temporal tras intentos fallidos, cierre por inactividad real (los sondeos no cuentan), protección de origen, primer Admin con `crear-admin.cmd`, auditoría y registro de actividad con la persona real. Ver `docs/12-inicio-de-sesion.md`. | **Probado** en el PC corporativo (17-nov-2026) |
| **S4 · Servidor: despliegue** | Instalador del servicio de Windows (WinSW, LocalService, inicio automático retrasado tras PostgreSQL, reinicio si cae), Java propio en la instalación, HTTPS obligatorio con certificado autofirmado del servidor, regla de firewall solo dominio/privado, sin suspensión, copia diaria `pg_dump` comprobada y duplicada fuera con 30 días de retención, restauración con vuelta atrás, actualización con copia previa y vuelta al programa anterior, logs con rotación, `/api/v1/salud` y `comprobar-servidor`. Ver `docs/13-despliegue-servidor.md`. | **Código terminado**; pendiente de `mvnw clean verify` y prueba de cierre en el servidor |

### Funcionalidad disponible

- Planificación y edición diaria por banco.
- Cálculo de fechas, estados, sugerencias, cierres, KPI, ocupación y calendario
en el backend; React no duplica reglas de negocio.
- Operaciones sobre la cola: comprometer y deshacer, confirmar todas, arrastrar,
duplicar, mover, borrar y añadir ensayos.
- Cierre, corrección, restauración y reutilización de ensayos.
- Concurrencia optimista en la API React: ante un cambio ajeno se puede ver la
versión remota o forzar la versión local.
- Relectura periódica, cola de guardado y recuperación ante pérdida de conexión.
- Ciclo de vida por pestaña: el backend se cierra solo cuando se cierra la última
pestaña; minimizar el navegador o dejar una pestaña oculta no lo cierra.
- Dashboard: navegación por semanas, filtro Org, bloques «Esta semana» / «Semana
que viene», Gantt de todos los bancos (año o semana, zoom y foco de proyecto),
gráfica de ocupación por CW (% u horas, rango de CW, series ocultables), tabla de
ocupación por tipo de banco (semana o acumulado) y foto semanal del histórico.
- «By Responsible»: planificación de una persona o del equipo (Manager View),
carga por responsable y aviso de ensayos sin Approval ID aprobado.
- KPI History: estadísticas de ensayos cerrados con periodo (año, año hasta hoy,
trimestre, mes o fechas), responsable y Org, y foto semanal del histórico con
medias, tabla por semana y motivos acumulados, y «⬇️ Exportar CSV» de los
ensayos cerrados del periodo (mismo formato que la 4.9.4).
- Equipos auxiliares: columna «Resources» en cada banco con aviso «!» si un
equipo asignado está ocupado en esas fechas, selector «Disponibles / En uso»
con búsqueda, Gantt de ocupación por equipo con bloqueos y solapes, bloqueos
manuales (Admin) y catálogo «Equipments List» (Admin; renombrar un equipo lo
cambia en todos los ensayos).
- Configuración: Test Benches (solo Admin; cada cambio se guarda en el acto y
renombrar o borrar un banco actualiza sus ensayos en el mismo paso), Projects
(Admin y Editor; alta, pegar, importar CSV/TXT, borrar), Users/Rights
Management, Tools (calendario de festivos de este PC, IDs live, Reset local),
About y Activity log.
- Exportaciones: «📊 Excel» en los tres Gantt (banco, Dashboard / «By
Responsible» y equipos), con el foco de proyecto aplicado; «⬇️ Export (JSON
backup)» e «⬆️ Import (JSON)» en Tools (importar: solo Admin, sin confirmación
como hoy, con la protección de listas del backend); «📤 Export read-only» (Admin)
genera la foto HTML de solo lectura para el proveedor.
- Colaboración: burbujas de quién está conectado, aviso de versión antigua
(si la versión publicada es mayor) y bienvenida al entrar, como la 4.9.4.

- Solo lectura: se bloquean únicamente las acciones que modifican datos; filtros,
búsquedas, navegación y consultas siguen disponibles en todas las pantallas.

- Facturación (sección «Billing», H6): Monthly sheet y Configuration (Admin); columnas
Pieces (antes Setup (h); D60), HV y Product Line en cada banco; horario por ensayo y facturación por horas
con PostgreSQL, incluido el catálogo y las secuencias eléctricas de EE, en [Working Hours](docs/15-horario-de-ensayos.md); «Equipment Type» en Test Benches y «Billing order»
en Projects. Ver `docs/07-facturacion.md`. (Texto anterior, H5:) columna «Billing» y ficha «Billing Data» en cada banco y en
los cerrados; sección opcional en la ventana de cierre (el cierre no depende de
los datos económicos); eliminar periodos; columnas «Billing order» en Projects y
«Billing category» en Test Benches. Ver `docs/07-facturacion.md`.
- Áreas de bancos (H7): Thermal Benches, HVCH - CTAG y HVCH - STC por encima de
las categorías; menú lateral agrupado y filtrable por área; filtro Area + Org (Org
solo en Thermal Benches) en todas las pantallas de indicadores; foto semanal por
área; filtro Org en List of Equipments. Ver `docs/08-areas-de-bancos.md`.
- Gantt general rediseñado (H8): color por proyecto y estado por forma, carriles para
ensayos simultáneos, ocupación por banco, categorías plegables, tarjeta al pasar el
ratón y foco con ficha y trazabilidad entre bancos. Ver `docs/09-gantt-rediseno.md`.
- Gantt a altura libre (H9): los Gantt ocupan todo el alto que necesitan, con
cabecera y barra horizontal flotantes; en cada banco, ampliar la tabla desplaza
el Gantt en vez de comprimirlo.
- La aplicación se abre en el Dashboard, como la 4.9.4.
- Interfaz clásica servida en `/clasico` como respaldo hasta la retirada de la
4.9.4 (H4).

## Arquitectura

La aplicación se ejecuta como un **monolito modular local**. Spring Boot escucha
en `127.0.0.1:5001`, sirve la API y publica la compilación de React. El frontend
de desarrollo usa Vite en el puerto `5173` y reenvía `/api` y `/clasico` al
backend.

```text
Navegador
├── /                    React (frontend/dist)
└── /clasico             HTML de compatibilidad
          │
          ▼
Spring Boot · 127.0.0.1:5001
├── /api/v1/*            API de la interfaz React
├── /api/*               API compatible con la 4.9.4
├── dominio              Reglas puras de negocio
├── aplicacion           Casos de uso y puertos
└── infraestructura
    ├── local            Escenarios en disco para desarrollo y pruebas
    ├── postgresql       Base de datos PostgreSQL (servidor, hito S1)
    └── migracion        Formato de los datos de pruebas
```

### Principios de diseño

- **Una única implementación de las reglas:** fechas, estados, validaciones,
sugerencias, cierres e indicadores viven en el backend.
- **Arquitectura por puertos y adaptadores:** el dominio es independiente de Spring y del sistema de persistencia.
- **Compatibilidad durante la migración:** `/api/*` y `/clasico` permiten ejecutar
la 4.9.4 sobre el backend Java.
- **Persistencia intercambiable:** `planner.almacen` selecciona el adaptador
`local` o `postgresql`. La estructura de la base de datos solo
cambia con migraciones Flyway versionadas (`db/migration/V<n>__…sql`).
- **Concurrencia optimista:** `/api/v1` usa la huella de `DataJson`. PostgreSQL bloquea las filas que se escriben dentro de la transacción y actualiza la columna `version`.
- **Conservación de datos:** `DataJson` mantiene campos desconocidos y el orden de
las claves para no reescribir filas sin cambios.

## Estructura del repositorio

```text
TestBenchPlanner/
├── backend/                              Backend Java / Spring Boot
│   ├── .mvn/                             Configuración de Maven Wrapper
│   ├── mvnw · mvnw.cmd                   Maven Wrapper para Linux/macOS y Windows
│   ├── pom.xml                           Dependencias, build y perfil «interfaz»
│   └── src/
│       ├── main/
│       │   ├── java/com/borgwarner/tbp/
│       │   │   ├── api/
│       │   │   │   ├── compat/           API /api/* y servicio de /clasico
│       │   │   │   ├── local/            Reinicio del escenario local para pruebas
│       │   │   │   ├── v1/               Planificación, configuración e indicadores
│       │   │   │   └── comun/            Errores HTTP y ciclo de vida
│       │   │   ├── aplicacion/            Casos de uso, sesión, listas e indicadores
│       │   │   │   └── puertos/           Contratos de persistencia e integración
│       │   │   ├── configuracion/         Selección y propiedades de adaptadores
│       │   │   ├── dominio/
│       │   │   │   ├── calendario/        Festivos, semanas ISO y días laborables
│       │   │   │   ├── comun/             Semántica y serialización JSON compatible
│       │   │   │   ├── ensayo/            Ensayos, duración, estados y motivos
│       │   │   │   ├── facturacion/       Reglas, Equipment Types y hoja mensual de facturación
│       │   │   │   ├── kpi/               KPI, ocupación, fotos e histórico
│       │   │   │   ├── listas/            Protección de listas compartidas
│       │   │   │   ├── operaciones/       Edición, cola y cierre
│       │   │   │   ├── planificacion/     Motor de fechas y sugerencias
│       │   │   │   └── usuarios/          Usuario y roles
│       │   │   └── infraestructura/
│       │   │       ├── comun/             Reloj, calendario, versiones y KPI
│       │   │       ├── local/             Almacenes basados en ficheros
│       │   │       ├── postgresql/         Almacenes en PostgreSQL, Flyway, importador y verificación de paridad
│       │   │       └── migracion/          Formato de la exportación, exportador y tareas de línea de órdenes
│       │   └── resources/
│       │       ├── application.yml         Configuración por defecto
│       │       └── db/
│       │           ├── migration/          Migraciones Flyway (V1__esquema_inicial.sql…)
│       │           └── instalacion/        Usuarios, base y permisos (una vez, con el superusuario)
│       └── test/java/com/borgwarner/tbp/
│           ├── dominio/                   Pruebas unitarias del dominio
│           ├── integracion/               API, almacenes y protecciones (y sus variantes *PostgresTest)
│           ├── postgresql/                Contrato de almacenes, importación, permisos, concurrencia y paridad con PostgreSQL
│           └── paridad/                   Comparación Java ↔ referencias 4.9.4
│
├── frontend/                             Interfaz React de H3
│   ├── public/                            Recursos estáticos
│   ├── dist/                              Build generado; el JAR lo sirve en / si existe
│   ├── package.json                       Scripts y dependencias
│   ├── vite.config.ts                     Puerto 5173 y proxy al backend
│   └── src/
│       ├── api/                           Cliente y tipos de /api/v1
│       ├── bloques/banco/                 Bloque A: tabla, Gantt, cierre y operaciones
│       ├── bloques/panel/                 Bloque B: Dashboard y «By Responsible»
│       ├── bloques/kpi/                   Bloque C: KPI History y estadísticas
│       ├── bloques/recursos/              Bloque D: equipos auxiliares
│       ├── bloques/configuracion/         Bloque E: Test Benches, Projects, Users, Tools, About y Activity log
│       ├── bloques/facturacion/           Facturación: Monthly sheet y Configuration
│       ├── componentes/                   Diálogos, avisos y selector de fecha
│       ├── estado/                        Carga, guardado, conflictos, relectura, Dashboard, equipos y ciclo de vida
│       ├── estilos/                       CSS original y estilos de la nueva interfaz
│       └── utilidades/                    Fechas, textos y preferencias locales
│
├── legacy/                               Plantilla clásica de exportación HTML
│   ├── BW_TestBench_Planner_31_Local.html
│
├── datos/
│   ├── escenarios/base-postgresql/ Datos sintéticos versionados
│   └── privado/                          Datos de instalaciones; excluidos de Git
│
├── herramientas/
│   └── laboratorio/                      Pruebas de navegador y referencias de Excel
│
├── scripts/servidor/                     Instalación, base de datos, cuentas y operación
│   ├── instalar-servicio · actualizar-servidor · desinstalar-servicio   Servicio de Windows (S4)
│   └── servicio/                         Herramientas que se copian a la instalación: copias, restauración, comprobación, primer Admin
│
├── docs/
│   ├── 00-plan-aprobado.md               Alcance e hitos
│   ├── 01-inventario-funcional.md        Inventario de comportamiento 4.9.4
│   ├── 02-discrepancias.md                Diferencias conocidas y decisiones
│   ├── 03-arquitectura.md                 Arquitectura Java y React
│   ├── 04-ejecucion-y-pruebas.md          Guía operativa y de validación
│   ├── 10-servidor-postgresql.md          Servidor con PostgreSQL: datos, Flyway, migración y pruebas (S1)
│   ├── 11-modo-servidor.md                Modo servidor: red, sin /clasico, calendario común (S2)
│   ├── 12-inicio-de-sesion.md             Inicio de sesión: cuentas, roles, bloqueo, inactividad (S3)
│   └── 13-despliegue-servidor.md          Instalación como servicio, HTTPS, copias, actualización (S4)
│
├── .gitignore
└── README.md
```

## Tecnologías

| Área | Tecnología |
|---|---|
| Backend | Java 17, Spring Boot 3.3.5, Maven Wrapper |
| Frontend | React 19.2.5, TypeScript 5.8.3, Vite 7.3.5 |
| Laboratorio web | Node.js y Playwright |
| Persistencia de desarrollo | Ficheros JSON bajo `~/.testbenchplanner` |
| Base de datos del servidor | PostgreSQL 16, JDBC (Spring JDBC, HikariCP), Flyway; pruebas con PostgreSQL temporal (`io.zonky.test:embedded-postgres`) |

## Puesta en marcha

### Requisitos de desarrollo

- **JDK 17 o superior.** Puede usarse un JDK portable; no es obligatorio
instalarlo en el sistema.
- Conexión a Internet en la primera ejecución de Maven para descargar el wrapper
y las dependencias.
- **Node.js solo es necesario si se modifica el frontend** o se ejecutan las
pruebas web. Las entregas de H3 incluyen `frontend/dist` compilado; si falta en un
clon limpio, se puede generar con npm o con el perfil Maven `interfaz`.

En Windows, si se usa un JDK portable:

```bat
set JAVA_HOME=C:\ruta\jdk-17
set PATH=%JAVA_HOME%\bin;%PATH%
```

### Compilar y ejecutar las pruebas

```bat
cd backend
mvnw.cmd clean verify
```

En Linux o macOS:

```bash
cd backend
./mvnw clean verify
```

### Ejecutar en modo local

El conjunto sintético versionado está en `datos/escenarios/base-postgresql/`.
Está excluido de Git. Para probar sin él, consulta la [prueba aislada de la V10](docs/20-interfaz-v10.md).
El reinicio del ejemplo repone el escenario y sustituye los datos locales de trabajo.

```bat
cd backend
mvnw.cmd spring-boot:run -Dspring-boot.run.arguments="--planner.fecha-fija=2026-11-05 --planner.local.reiniciar-al-arrancar=true"
```

Abrir:

- Nueva interfaz: <http://127.0.0.1:5001/>
- Interfaz clásica: <http://127.0.0.1:5001/clasico>

Los datos locales se guardan en `%USERPROFILE%\.testbenchplanner\datos-locales`.

### Desarrollar el frontend

Con el backend Java arrancado en `5001`:

```bash
cd frontend
npm install
npm run dev
```

Vite abre <http://127.0.0.1:5173> y reenvía las rutas del backend.

Para generar `frontend/dist`:

```bash
npm run build
```

También se puede recompilar React desde Maven sin instalar Node globalmente:

```bat
cd backend
mvnw.cmd -Pinterfaz clean verify
```

Este perfil descarga un Node portable en `backend/target`.

### Ejecutar con PostgreSQL

Instalación de la base y configuración del perfil:
`docs/10-servidor-postgresql.md`, apartado 5. Con `backend/config/application-postgresql.yml`:

```bat
cd backend
mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=postgresql
```

En PowerShell: `.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=postgresql"`
(con `.\` y las comillas).

Al arrancar, Flyway crea o actualiza las tablas con `tbp_owner`; si la base no
cuadra con las migraciones, la aplicación no arranca. Fuera del modo servidor la
identidad es la de `planner.postgresql.usuario-email`.

### Ejecutar en modo servidor (S2)

Con la base de S1 y `frontend\dist` presente al compilar:

```bat
scripts\servidor\abrir-puerto-firewall.cmd   (una vez, como administrador)
scripts\servidor\crear-admin.cmd TU_EMAIL    (una vez: primer Admin, pide la contraseña)
scripts\servidor\arrancar-servidor.cmd
```

Equivale a `--spring.profiles.active=postgresql,servidor`. Se entra desde otro PC
con `http://NOMBRE-DEL-SERVIDOR:5001` (el log muestra las direcciones) y cada
persona con su email y su contraseña (S3); las cuentas se dan en Users/Rights
Management. Ver `docs/11-modo-servidor.md` y `docs/12-inicio-de-sesion.md`.

### Instalar en el PC servidor (S4)

Compilado con la interfaz (`mvnw.cmd -Pinterfaz clean verify`) y con
`backend\config\application-postgresql.yml`:

```bat
scripts\servidor\instalar-servicio.cmd      (como administrador; se puede repetir)
scripts\servidor\actualizar-servidor.cmd    (cada versión nueva: copia previa y cambio)
```

Se entra con `https://NOMBRE-DEL-SERVIDOR:5001`. En la carpeta de instalación,
`herramientas\` tiene copia-seguridad, restaurar-copia, comprobar-servidor y
crear-admin. Ver `docs/13-despliegue-servidor.md`.

## Pruebas

### Backend

`mvnw.cmd verify` ejecuta, entre otras, estas suites:

| Suite | Cobertura principal |
|---|---|
| `ValoresYJsonTest` | Valores, JSON, festivos y semanas ISO compatibles con JavaScript/Python. |
| `ApiPostgresTest` | API compatible y API v1, conflicto 409, forzado, reglas 422, `/clasico` y salud (`/api/v1/salud`, S4). |
| `RelojTest` | Cambio de día en la zona `Europe/Madrid` y fecha fija. |
| `ProteccionListasTest` | Protección ante lecturas vacías y listas vaciadas. |
| `ListasProtegidasPostgresTest` | D11 sobre PostgreSQL: una lectura ausente o vacía impide guardar y las escrituras rechazadas dejan las tablas intactas. |
| `ListasProtegidasLocalTest` | Un fichero JSON ilegible invalida la lectura previa y queda intacto. |
| `ReinicioPostgresTest` | Reinicio controlado del escenario de pruebas en PostgreSQL, con cambio de fecha e identidad. |
| `CicloDeVidaTest` | Apagado solo al cerrar la última pestaña: minimizar u ocultar no la da de baja; recargar no apaga. |
| `SoloLecturaPostgresTest` | Como usuario de solo lectura: las consultas de todas las pantallas responden y los filtros cambian el resultado; las escrituras devuelven 403 sin tocar datos. |
| `ExcelGanttTest` | El `.xlsx` generado en Java coincide, XML a XML, con las referencias sacadas del generador Python de la 4.9.4 (banco, Dashboard, responsable, equipos y foco); nombre del fichero y casos límite. |
| `CopiaSeguridadPostgresTest` | Copia JSON: exportar devuelve el estado con el formato de la 4.9.4; importar exige Admin, rechaza ficheros sin `benches`, respeta la protección de listas y una ida y vuelta no cambia nada. |
| `ConfiguracionBancosPostgresTest` | Test Benches: renombrar conserva ensayos, borrar los borra, mover u Org no tocan ensayos, solo Admin, no se renombra a un banco existente ni se vacía la lista. |
| `ManejadorErroresTest` · `FiltroPestanaTest` | Una petición abandonada al recargar no deja avisos; solo las consultas se asocian a la pestaña. |
| `AreasTest` · `AreasPostgresTest` | Áreas de bancos: columna `Area` (vacía = Thermal), Org fija en HVCH, filtros por área y Org, histórico de KPI con semanas antiguas, foto semanal con seis filas y conservación del área al guardar desde `/clasico`. |
| `HojaMensualTest` | Facturación: regresión con enero de 2026 del Excel (25 «Coste total» y las 34 filas de la hoja ENERO) y reglas de la hoja mensual (meses, parada, setup, piezas, STC, proyecto 0, incompletas). |
| `ApiFacturacionTest` | Facturación en local: Equipment Types (guardar, validar), hoja mensual y exportación Excel/HTML. |
| `ContratoAlmacenesPostgresTest` | 15 pruebas del contrato de almacenes en PostgreSQL (orden y texto exacto, conflicto, nada a medias, catálogos, D11, usuarios, recursos, KPI, tipos de equipo, aprobaciones, actividad, versión, presencia). |
| `ImportacionPostgresTest` · `ParidadApiPostgresTest` | Exportar → importar (huellas, verificación, idempotencia, simulación) y paridad de 23 respuestas de la API entre local y PostgreSQL antes y después de las mismas escrituras. |
| `ModoServidorPostgresTest` · `ComprobacionModoServidorTest` · `FiltroModoServidorTest` | Modo servidor (S2): sin `/clasico` ni API antigua, no arranca sin PostgreSQL o con el reinicio de pruebas, calendario común solo Admin con auditoría, plantilla de Export read-only, salud sin sesión y sin datos (S4). `CicloDeVidaTest` comprueba además que en el servidor cerrar pestañas no apaga. |
| `InicioSesionPostgresTest` · `InactividadPostgresTest` · `CuentasPostgresTest` · `FiltroOrigenTest` | Inicio de sesión (S3): sin sesión no se ve nada, rol por persona, auditoría con quien hace el cambio, bloqueo y desbloqueo, contraseña temporal con cambio obligatorio, sesiones cerradas al cambiar la contraseña o salir de la lista, inactividad (los sondeos no cuentan), otro origen rechazado, primer Admin. |
| `EstructuraYPermisosPostgresTest` · `ConcurrenciaPostgresTest` | Flyway y permisos (`tbp_app` sin DDL, `tbp_consulta` solo lectura, migración retocada = no arranca); guardados simultáneos: gana uno, el resto recibe conflicto. |
| `GeneradorIdsTest` · `OperacionesInmediatasPostgresTest` · `ServicioPlanificacionLatenciaTest` | Altas y copias guardadas con el id que la interfaz ya muestra, sin relectura extra y con las reglas de siempre. |

Los casos de integración comunes se ejecutan una sola vez en PostgreSQL. Maven crea bases temporales y carga `datos/escenarios/base-postgresql`, el conjunto sintético versionado. Para validar cambios sobre una copia de la base original, consulta la [guía de desarrollo con PostgreSQL](docs/04-ejecucion-y-pruebas.md#desarrollo-con-postgresql).

### Interfaz React

```bash
cd frontend
npm test
npm run build
```

Las [pruebas de navegador](herramientas/laboratorio/README.md) usan un backend de pruebas y comprueban la interacción con catálogos, ensayos, Gantt y exportaciones.

## Configuración

Propiedades principales de Spring Boot:

| Propiedad | Valor por defecto | Uso |
|---|---|---|
| `planner.almacen` | `local` | Adaptador `local` o `postgresql`. |
| `planner.fecha-fija` | vacío | Simula la fecha actual con formato `aaaa-mm-dd`. |
| `planner.carpeta-usuario` | `~/.testbenchplanner` | Datos locales, calendario y perfil de Edge. |
| `planner.local.escenario-inicial` | `../datos/escenarios/base-postgresql` | Escenario inicial del modo local. |
| `planner.local.reiniciar-al-arrancar` | `false` | Restaura el escenario al iniciar. |
| `planner.local.usuario-email` | `laboratorio@ejemplo.local` | Identidad simulada del modo local. |
| `planner.servidor.activo` | `false` | Modo servidor (lo activa el perfil `servidor`, que además fija `server.address: 0.0.0.0` y `planner.almacen: postgresql`). Ver `docs/11-modo-servidor.md`. |
| `server.address` / `server.port` | `127.0.0.1` / `5001` | Dónde escucha (en el servidor, `config/application-servidor.yml`). |
| `planner.postgresql.*` | ver `docs/10-servidor-postgresql.md` | URL, esquema, usuarios y claves (`tbp_app`, `tbp_owner`), `migrar-al-arrancar`, identidad fuera del modo servidor. |
| `planner.autenticacion.*` | `5` / `15m` / `30m` / `10` | Modo servidor (S3): `intentos-maximos`, `bloqueo`, `inactividad`, `longitud-minima-clave`. Ver `docs/12-inicio-de-sesion.md`. |
| `planner.listas.permitir-vacias` | `false` | Permite guardar sobre listas compartidas vacías solo en una instalación nueva. |

## APIs e interfaces

- **`/`**: frontend React compilado. Si `frontend/dist` no está disponible, se
sirve la interfaz clásica (en modo servidor, un aviso «Falta la interfaz»).
- **`/clasico`**: interfaz clásica de compatibilidad sobre el backend Java. **No disponible en
modo servidor** (D48), igual que la API antigua `/api/*` salvo `/api/heartbeat` y `/api/shutdown`.
- **`GET /api/v1/exportaciones/plantilla-solo-lectura`**: el mismo HTML, base de 📤 Export read-only.
- **`/api/v1/calendario`**: contrato operativo (año activo, regla y festivos que usa el plan).
  `PUT` y `POST /anio` conservan sus acciones históricas; `POST /anio` aún regenera Vigo y activa el año indicado.
- **`/api/v1/calendario/archivo`**: en Calendar, Year y Month consultan únicamente festivos.
  `GET /archivo` muestra el año activo y `GET /archivo/{anio}` consulta otro sin cambiar nada;
  `GET /archivo/{anio}/vigo` previsualiza la plantilla de Vigo (no sustituye la revisión de fechas oficiales).
  **Apply changes** (`PUT /archivo/{anio}`) guarda solo ese año si se envía `festivos`, cambia
  el año operativo solo con `activar: true`, y la regla global solo si se envía `saltarFestivos`.
  Archivar otro año por sí solo no añade festivos al plan. El cálculo previo por fechas explícitas
  (incluso de otro año) se conserva en la lista operativa hasta activar otro año o sustituirla por la API antigua.
  PostgreSQL es común (`compartido: true`); en modo local es de este PC. Todos los perfiles pueden consultar el calendario y seleccionar días. Solo Admin puede escribir en la API v1 en ambos modos.
  V11 copia los festivos existentes al archivo por año de la fecha sin cambiar los datos operativos.
  `calendario.json` mantiene `year`, `skipHolidays` y `holidays` y añade `holidaysByYear` al guardar.
  La exportación JSON 4.9.4 sigue siendo solo del calendario operativo; no es una copia del archivo multianual.
- **`/api/v1/*`**: API usada por React para sesión, planificación, campos,
operaciones, cierre, configuración, aprobaciones, recursos e indicadores
(`/api/v1/indicadores/bloques`, `tabla-ocupacion`, `tendencia`, `foto-semanal`,
`historico`, `estadisticas`), equipos (`/api/v1/recursos`, `recursos/bloqueos`,
`recursos/renombrar`), presencia y versión (`/api/v1/presencia`,
`/api/v1/version`) y exportaciones (`POST /api/v1/exportaciones/gantt`,
`GET /api/v1/exportaciones/copia`, `POST /api/v1/importaciones/copia`).
`/api/export_gantt` (contrato 4.9.4) usa el mismo generador de Excel.
- **`/api/v1/facturacion/*`** (H6): `GET/PUT /tipos-equipo`, `GET /hoja?mes=aaaa-mm[&niveles=…]`,
`GET /hoja/exportar?mes=…&formato=excel|html`. (Antes, H5:) facturación (maestros, periodos, acciones de línea,
envío, aprobación, reapertura, eliminar periodo, exportaciones, auditoría y ficha
«Billing Data»). `GET/PUT /api/v1/catalogos` lleva también `areaNames` y `benches[].area` (H7), `projectOrders`
(columna BillingOrder; cambiarla exige Admin) y `benches[].equipmentType` (columna EquipmentType).
- **`/api/*`**: contrato compatible con el backend Python para mantener operativa
la interfaz 4.9.4.
- **`/api/v1/local/reinicio`**: reinicio del escenario para el laboratorio;
solo existe con `planner.almacen=local` o, para las pruebas, con
`planner.almacen=postgresql` y `planner.postgresql.reinicio-pruebas=true`
(vacía la base y carga el escenario).

> `/clasico` conserva el modelo de concurrencia de la 4.9.4: el último guardado
gana. No debe utilizarse al mismo tiempo que la interfaz React sobre los mismos
ensayos. El aviso de conflicto y la comprobación de versión pertenecen a
`/api/v1`.

## Datos y seguridad

- El modo servidor utiliza PostgreSQL con cuentas de aplicación y de administración separadas. Flyway valida la estructura al arrancar.
- Las pruebas cargan [datos sintéticos versionados](datos/escenarios/base-postgresql), con bancos, ensayos, usuarios y fechas fijas.
- La recuperación de datos reales usa [las copias de seguridad de PostgreSQL](docs/13-despliegue-servidor.md#5-copias-de-seguridad).

## Documentación

- [`docs/00-plan-aprobado.md`](docs/00-plan-aprobado.md): alcance, decisiones e
hitos aprobados.
- [`docs/01-inventario-funcional.md`](docs/01-inventario-funcional.md): inventario
de la versión 4.9.4.
- [`docs/02-discrepancias.md`](docs/02-discrepancias.md): discrepancias conocidas
y resolución adoptada.
- [`docs/03-arquitectura.md`](docs/03-arquitectura.md): detalle de módulos,
correspondencia con la 4.9.4 y diseño de React.
- [`docs/04-ejecucion-y-pruebas.md`](docs/04-ejecucion-y-pruebas.md): comandos de
ejecución, configuración y validación manual.
- [`docs/05-auditoria-cierre.md`](docs/05-auditoria-cierre.md): auditoría función
a función de la 4.9.4 y resolución de los huecos (H3Z).
- [`docs/05-defectos-postmigracion.md`](docs/05-defectos-postmigracion.md):
defectos heredados y mejoras no bloqueantes, con el seguimiento por hito.
- [`docs/07-facturacion.md`](docs/07-facturacion.md): análisis, diseño, reglas,
pantallas, pruebas y pendientes de la facturación (H5).
- [`docs/08-areas-de-bancos.md`](docs/08-areas-de-bancos.md): áreas de bancos
(Thermal Benches, HVCH - CTAG, HVCH - STC): datos, filtros, pantallas, KPI y pruebas (H7).
- [`docs/09-gantt-rediseno.md`](docs/09-gantt-rediseno.md): Gantt general
rediseñado (propuesta A + trazabilidad + tarjetas): qué se ve, cómo se deduce la
trazabilidad, paridad y pruebas (H8).
- [`docs/10-servidor-postgresql.md`](docs/10-servidor-postgresql.md): servidor
con PostgreSQL (S1): diseño de datos, usuarios de base de datos, Flyway,
instalación y pruebas de PostgreSQL.
- [`docs/11-modo-servidor.md`](docs/11-modo-servidor.md): modo servidor (S2):
qué cambia, cómo se activa, puesta en marcha, calendario común y pruebas.
- [`docs/12-inicio-de-sesion.md`](docs/12-inicio-de-sesion.md): inicio de sesión
(S3): cuentas, primer Admin, bloqueo, inactividad, API, prueba de cierre y límites.
- [`docs/13-despliegue-servidor.md`](docs/13-despliegue-servidor.md): despliegue
(S4): instalación como servicio, HTTPS y certificado, copias, restauración,
actualización, logs, salud, prueba de cierre y problemas frecuentes.
- [`docs/17-retirada-timing-rt.md`](docs/17-retirada-timing-rt.md): retirada del
  módulo Timing R&T (migración V12, comprobaciones y limpieza de la auditoría).
- [`docs/18-catalogo-oficial-proyectos.md`](docs/18-catalogo-oficial-proyectos.md): catálogo
  oficial de proyectos (Excel oficial, migración V13, conciliación, protecciones y comprobaciones).
- [`herramientas/laboratorio/README.md`](herramientas/laboratorio/README.md): uso
del laboratorio de paridad.
