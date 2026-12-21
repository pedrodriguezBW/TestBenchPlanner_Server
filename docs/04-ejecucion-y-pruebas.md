# Ejecución y pruebas

> Guía iniciada en H2 y ampliada en cada hito. La lista completa de suites
> Maven está en el README («Pruebas y paridad»).

## Requisitos en el PC de desarrollo

- **JDK 17 o superior.** No hace falta instalarlo: basta con descomprimir un JDK
  portable (p. ej. Eclipse Temurin 17 en .zip) y apuntar `JAVA_HOME` a esa carpeta
  en la ventana de comandos:
  ```bat
  set JAVA_HOME=C:\ruta\jdk-17
  set PATH=%JAVA_HOME%\bin;%PATH%
  ```
- Conexión a Internet la primera vez (descarga Maven y las dependencias).
  Si hay proxy corporativo, configúralo en `%USERPROFILE%\.m2\settings.xml`.
- Para la versión distribuida al equipo, Java irá **empaquetado** (Hito 4): el
  equipo no necesitará instalar nada.

## Compilar y pasar todas las pruebas

Maven prepara bases PostgreSQL temporales con Flyway y carga el escenario
sintético versionado `datos/escenarios/base-postgresql`. Las pruebas de
integración comunes se ejecutan una sola vez, en PostgreSQL. La
[guía V10](20-interfaz-v10.md) describe la prueba de navegador por separado.

```bat
cd backend
mvnw.cmd verify > ..\resultado_mvn.txt 2>&1
```

Guarda `resultado_mvn.txt` en la carpeta compartida de OneDrive para revisarlo.

Pruebas incluidas:

| Prueba | Qué comprueba |
|---|---|
| `ValoresYJsonTest` | Conversión de valores y formato JSON idénticos a JavaScript y Python; festivos; semanas ISO. |
| `ApiPostgresTest` | Backend completo con PostgreSQL: API compatible, API nueva, conflicto 409 y «guardar la mía encima», 422 por regla de negocio, /clasico. |
| `RelojTest` | D7: «hoy» cambia a medianoche de Madrid, también con fecha fija, y cada cálculo usa la fecha del momento. |
| `ProteccionListasTest` | D11: reglas de lectura vacía y de lista vaciada. |
| `ListasProtegidasPostgresTest` | D11 de punta a punta: sin lectura previa, lectura vacía y protección al guardar proyectos, usuarios y recursos. Las escrituras rechazadas dejan las tablas intactas. |
| `ListasProtegidasLocalTest` | Una configuración JSON ilegible invalida la lectura previa e impide sobrescribir el fichero. |

## Desarrollo con PostgreSQL

Para validar cambios con datos representativos, arranca la aplicación sobre una
copia de desarrollo restaurada según la [guía de PostgreSQL](10-servidor-postgresql.md#52-cargar-datos-existentes).
Usa el perfil `servidor` para comprobar los flujos que dependen de sesión y
permisos. Maven crea sus propias bases para `verify`, también cuando se indica
un servidor de desarrollo mediante `tbp.pruebas.postgresql.url`. La copia queda
disponible para las comprobaciones manuales de la aplicación.

El almacén local de ficheros JSON permite arrancar sin PostgreSQL. Lo usan el
recorrido visual V10, la prueba de ciclo de vida de escritorio y la comparación
de respuestas entre almacenes. El importador de carpetas también usa los
lectores locales para contrastar el contenido antes de confirmar la importación.
Si el desarrollo y la validación se hacen siempre con PostgreSQL, se puede
retirar el modo de ejecución local tras trasladar esos recorridos y decidir si
se mantiene ese formato de importación. Los datos sintéticos pueden seguir
cargándose en PostgreSQL para las pruebas automatizadas.

## Arrancar en modo local

```bat
cd backend
mvnw.cmd spring-boot:run -Dspring-boot.run.arguments="--planner.fecha-fija=2026-11-05 --planner.local.reiniciar-al-arrancar=true"
```

Abre `http://127.0.0.1:5001/`. El backend carga el conjunto sintético
`base-postgresql`. Los cambios se guardan en
`%USERPROFILE%\.testbenchplanner\datos-locales`.

## Variables de configuración

| Propiedad | Por defecto | Para qué |
|---|---|---|
| `planner.almacen` | `local` | `local` o `postgresql` |
| `planner.fecha-fija` | vacío | Simular otro día (aaaa-mm-dd) |
| `planner.carpeta-usuario` | `~/.testbenchplanner` | Calendario, datos locales y perfil de Edge |
| `planner.local.escenario-inicial` | `../datos/escenarios/base-postgresql` | Datos de partida del modo local |
| `planner.local.reiniciar-al-arrancar` | `false` | Volver al escenario al arrancar |
| `planner.local.usuario-email` | `laboratorio@ejemplo.local` | Identidad simulada (su rol sale de usuarios.json) |
| `planner.listas.permitir-vacias` | `false` | D11: permitir guardar sobre listas compartidas vacías (solo instalación nueva) |

## Limitación conocida de /clasico (D12)

`/clasico` es la interfaz 4.9.4 sin cambios y guarda con su contrato original:
el último que guarda gana. El aviso de conflicto (409) y la comprobación de
ETag solo existen en `/api/v1` (interfaz React). Usa `/clasico` solo como
respaldo, no a la vez que la interfaz nueva sobre los mismos ensayos.

---

## Interfaz React (Hito 3)

### Usarla en el PC (sin Node)

1. `cd backend` y `mvnw.cmd clean verify` (como siempre). El jar ya incluye la
   interfaz que viene compilada en `frontend/dist`.
2. Arrancar igual que en H2 (local o PostgreSQL).
3. Abrir `http://127.0.0.1:5001/`. La clásica sigue en `/clasico`.

Si `frontend/dist` no existe, «/» muestra la interfaz clásica como antes.

### Recompilar la interfaz (solo si se cambia `frontend/src`)

- Sin instalar nada: `mvnw.cmd -Pinterfaz clean verify` (necesita salida a
  nodejs.org y al registro de npm).
- Con Node disponible: `cd frontend`, `npm install`, `npm run build`.
  Para desarrollar con recarga automática: `npm run dev` (puerto 5173, reenvía
  `/api` al backend en 5001).

### Pruebas de la interfaz

En `frontend`, ejecuta `npm test` y `npm run build`. Las comprobaciones de navegador se describen en [el laboratorio](../herramientas/laboratorio/README.md).

### Prueba manual en el PC (bloque A)

Con el backend en modo local y `http://127.0.0.1:5001/`:

1. Cambiar de banco en el menú lateral; la dirección cambia a `#/<banco>`.
2. Editar comentario, duración, fechas (calendario con CW, Today, Clear), casillas.
   El indicador pasa a «Saving…» y vuelve a «● Synced».
3. Arrastrar filas por ⠿ (una y varias seleccionadas); duplicar, mover a otro banco, borrar.
4. 📌 por fila, ↩ deshacer, Confirm all.
5. ✔ cerrar un ensayo; lista «Completed»: Reuse, ✎ Corregir, Restore.
6. Conflicto: abrir dos pestañas, cambiar el mismo comentario en las dos en
   menos de 20 s → aparece «Otra persona ha cambiado este ensayo».
7. Comparar visualmente con `/clasico` (mismos datos, mismos colores y textos).

### Prueba manual en el PC (bloque B)

Con el backend en modo local y `http://127.0.0.1:5001/` (se abre en el Dashboard):

1. Comparar con `/clasico` los dos bloques KPI, el plan anual, la gráfica y la tabla de ocupación.
2. ◀ Prev / Next ▶ / Today y el filtro Org. Prev/Next pasan el plan a la semana; «Full year» vuelve.
3. Zoom −/+/100 % y «Focus proyecto» en el plan anual.
4. Gráfica: % / Horas, Org de la tarjeta, CW desde–hasta, Full year y ocultar una serie desde la leyenda.
5. Tabla de ocupación: % / Horas, Org, rango de CW (acumulado), «Año» y «Semana del dashboard».
6. Arrastrar el tirador inferior de una tarjeta (doble clic lo restablece).
7. «By Responsible»: una persona, Manager View (tabla del equipo), Org y zoom.
8. 📊 Update Yearly Status (en modo local escribe en el histórico local) y mensaje de confirmación.


`pruebas-cierre.cjs` verifica presencia, aviso de versión, bienvenida, calendario,
sugerencias y orden de Users. La prueba simula las respuestas
de presencia y versión desde el navegador.

`ExcelGanttTest` compara la hoja y los estilos generados con las referencias en
`herramientas/laboratorio/referencias-excel`.

### Prueba manual en el PC (bloque C)

Con el backend en modo local, menú «📈 KPI History», comparando con `/clasico`:

1. Org ALL / BW / CTAG: tarjetas de la foto semanal, tabla por semana y motivos acumulados.
2. Estadísticas: Año, Año hasta hoy, Trimestre, Mes y un rango con Desde/Hasta.
3. Responsable: una persona y «Todos».
4. «Reload snapshots»: el indicador pasa a «Actualizando…» y vuelve a «Actualizado hh:mm».
5. Cerrar un ensayo en un banco y volver: aparece en las estadísticas.
6. 📊 Update Yearly Status en el Dashboard y volver: la semana aparece en la foto semanal.

### Prueba manual del ciclo de vida (corrección del 6-nov)

1. Abrir la app, minimizar Edge 2-3 minutos y volver: el backend sigue vivo y no hay aviso «Sin backend».
2. Dejar la pestaña en segundo plano (otra pestaña delante) varios minutos y volver: igual.
3. Abrir dos pestañas y cerrar una: el backend sigue.
4. Recargar (F5): el backend sigue.
5. Cerrar la última pestaña: a los ~8 s el log muestra «Sin pestañas abiertas: se cierra el backend».

### Prueba manual en el PC (bloque D)

En modo local, comparando con `/clasico`:

1. Banco MD2: columna «Resources» al final de la tabla; 🔍 abre el selector («Disponibles» / «En uso», búsqueda).
2. Añadir un equipo libre y uno ocupado: con el ocupado aparece el aviso ámbar y la fila muestra «!».
3. Quitar un equipo con «✓ Quitar».
4. «📋 List of Equipments»: Gantt por equipo, Prev/Next/Today, zoom a la semana, foco de proyecto.
5. Admin: «🔒 Bloquear recurso», guardar, ver la barra rayada y la fila en «Bloqueos manuales»; borrarla.
6. Admin: «🔧 Equipments List»: nuevo tipo, nuevo equipo, código (y código repetido), Org, renombrar
   (el nombre cambia en los ensayos) y borrar.

### Prueba manual en el PC (bloque E)

En modo local como Admin, comparando con `/clasico`:

1. Test Benches: añadir categoría (aparece vacía) y añadirle un banco; cambiar color y nombre de categoría; subir/bajar.
2. Renombrar un banco con ensayos: pide confirmación y sus ensayos aparecen en el banco con el nombre nuevo.
3. Cambiar la Org de un banco y moverlo a otra categoría: los ensayos no cambian.
4. Borrar un banco con ensayos: avisa «THIS DELETES DATA» y los ensayos desaparecen.
5. Projects: añadir, pegar una columna, importar un .csv, buscar, borrar uno. «Clear all» debe quedar bloqueado (lista protegida).
6. Users: añadir, editar (✎), quitar. Comprobar que el desplegable Responsible se actualiza.
7. Tools → Calendar: añadir y quitar un festivo, cambiar de año, desmarcar «Skip holidays»; el plan se recalcula.
8. About y Activity log.
9. Como Editor: solo ve Projects en Configuration. Como solo lectura: ninguna pantalla de Configuration salvo About.

## Servidor con PostgreSQL (hito S1)

- `mvnw.cmd clean verify` incluye ahora las pruebas con PostgreSQL: arrancan un
  PostgreSQL temporal (la primera vez Maven descarga unos 10 MB de binarios) y
  crean una base nueva por clase de prueba. Si el antivirus o la red lo
  impiden, se puede usar un PostgreSQL de desarrollo instalado:
  `mvnw.cmd clean verify -Dtbp.pruebas.postgresql.url=jdbc:postgresql://127.0.0.1:5432/postgres -Dtbp.pruebas.postgresql.clave=<clave de postgres>`.
El perfil de pruebas utiliza el esquema temporal de PostgreSQL y el conjunto
`datos/escenarios/base-postgresql`. Para instalación y recuperación con datos
reales, consulta [Despliegue](13-despliegue-servidor.md).

## Modo servidor (hito S2)

- Desde PowerShell, recuerda: `.\mvnw.cmd …` y los `-D…` entre comillas.
- Probarlo en un solo PC: con la base de S1 ya creada,
  `.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=postgresql,servidor"` y
  abrir `http://127.0.0.1:5001` (o el nombre del PC). Para entrar desde otro PC,
  `scripts\servidor\abrir-puerto-firewall.cmd` como administrador.
- En el servidor: `scripts\servidor\arrancar-servidor.cmd` (usa el `.jar`; compilar
  antes con `frontend\dist` presente).
- Prueba de cierre del hito: `docs/11-modo-servidor.md`, apartado 4.

## Inicio de sesión (hito S3)

- Primer Admin (una vez por base): `scripts\servidor\crear-admin.cmd TU_EMAIL`
  (pide la contraseña dos veces). Después, el resto de cuentas desde
  Configuration › Users/Rights Management (🔑).
- Arrancar como en S2 y entrar en `http://localhost:5001` con ese email.
- Pruebas: `InicioSesionPostgresTest`, `InactividadPostgresTest`,
  `CuentasPostgresTest`, `FiltroOrigenTest` y la V3 en `EstructuraYPermisosPostgresTest`.
- Prueba de cierre del hito: `docs/12-inicio-de-sesion.md`, apartado 6.

## Despliegue en el PC servidor (hito S4)

- Compilar con la interfaz: `.\mvnw.cmd -Pinterfaz clean verify` (o con
  `frontend\dist` ya copiado, `.\mvnw.cmd clean verify`).
- Instalar: `scripts\servidor\instalar-servicio.cmd` (administrador; se puede repetir).
- Versión nueva: `scripts\servidor\actualizar-servidor.cmd`.
- En la instalación (`C:\TestBenchPlanner\herramientas\`): `comprobar-servidor.cmd`,
  `copia-seguridad.cmd`, `restaurar-copia.cmd`, `crear-admin.cmd`.
- Pruebas automáticas: salud en `ApiPostgresTest` (PostgreSQL fuera del modo servidor) y en
  `ModoServidorPostgresTest` (sin sesión, sin datos). Los scripts solo se prueban
  en Windows: prueba de cierre en `docs/13-despliegue-servidor.md`, apartado 10.
