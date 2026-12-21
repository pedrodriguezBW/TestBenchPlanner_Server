# 18 · Catálogo oficial de proyectos (D70)

> Estado (16-dic-2026): **código terminado**; frontend comprobado (tipos, 41 pruebas,
> compilación y navegador con API simulada). Pendiente: `mvnw.cmd clean verify` y la
> prueba con la base de desarrollo y el Excel real (ver
> `_ENTREGA/INSTRUCCIONES_ACTUALIZACION.md` de la entrega).

## 1. Qué cambia

El catálogo de proyectos de TestBenchPlanner_Server pasa a alimentarse del **Excel
oficial de proyectos**. Del Excel solo se usan:

| Columna | Cabecera | Uso |
|---|---|---|
| C | `Number` | Número oficial: identificador común del proyecto para futuras integraciones (independiente del id interno). |
| P | `Description OK` | Nombre oficial. |

El resto de columnas no se leen. La hoja que se usa es la primera cuya fila 1 tiene esas
dos cabeceras (en el Excel actual, `query (13)`).

## 2. Reglas de limpieza

- **Número**: sin espacios a los lados, espacios internos reducidos a uno y en
  mayúsculas. Se admiten letras y guiones (`ARA-021`, `D-0183`, `3348CU`) y se
  conservan los ceros iniciales (`05135`, `00255`): la columna es de texto. Un número
  guardado como número en Excel se lee sin decimales. `NA` es un número como cualquier
  otro. Máximo 40 caracteres.
- **Nombre**: espacios reducidos (también los saltos de línea `_x000D_` que trae el
  Excel) y **sin el prefijo que repite el número** («ARA-021 - V2P Visctronic - A44
  heavy tractor» → «V2P Visctronic - A44 heavy tractor»). El prefijo se quita con su
  separador («-», «–», «—» o «:» seguidos de espacio) y los separadores vacíos que lo
  siguen («01592 -  - CC FMEA-Council» → «CC FMEA-Council»); un guion pegado a una
  palabra no es separador («11332 - -Other- - …» → «-Other- - …»).
- **Etiqueta** (lo que guardan los ensayos y se ve en la aplicación): siempre
  `número - nombre` (`NombresProyecto.etiquetaOficial`).
- **Nombres repetidos** con distinto número: permitidos (en el Excel actual hay 23).
- **Duplicados idénticos** (mismo número y mismo nombre ya limpio): se agrupan en uno
  (el informe dice qué filas).
- **Se omiten** (no se importan y se listan en la previsualización, con sus filas):
  - los números que vienen con dos o más descripciones distintas (actualización del
    16-dic-2026: antes bloqueaban la importación). Si ese número ya era oficial por una
    importación anterior, se conserva tal cual: no se renombra ni se marca como
    «not in last Excel»;
  - las filas sin número o sin nombre (o con un número de más de 40 caracteres).
- **Bloquea la importación** (no se importa nada) solo una etiqueta oficial que
  coincidiría con la de un proyecto histórico: hay que renombrar o borrar el histórico.

## 3. Base de datos (V13)

`V13__catalogo_oficial_proyectos.sql` (no cambia ningún dato):

| Cambio | Para qué |
|---|---|
| `proyecto.oficial boolean NOT NULL DEFAULT false` | Proyecto del catálogo oficial. Todo lo que ya existía queda como **histórico**. |
| `proyecto.en_ultimo_catalogo boolean NOT NULL DEFAULT false` | Estaba en el último Excel importado (los que dejan de venir se conservan con `false`). |
| Fuera el `UNIQUE (titulo)` de V1; `proyecto_titulo_historico` (único `WHERE NOT oficial`) | El nombre puede repetirse entre oficiales; entre históricos sigue siendo único (la lista se guarda por nombre). |
| `proyecto_numero_oficial` (único `numero_proyecto WHERE oficial`) | El número oficial no se repite. |
| `CHECK proyecto_oficial_con_numero` | Un oficial siempre tiene número. |

Sin tablas nuevas: la importación queda en `auditoria` (entidad `catalogo_oficial`, con
el resumen y la huella SHA-256 del fichero) y cada alta o cambio de proyecto con su
apunte de siempre (entidad `proyecto`). Los permisos de `tbp_app` y `tbp_consulta`
sobre la tabla cubren las columnas nuevas.

La aplicación arranca y funciona igual que antes **hasta la primera importación**: sin
proyectos oficiales no hay buscador nuevo, ni restricciones, ni cambios en la lista.

## 4. Importación (Configuration › Projects, Admin o Lab User)

1. **Import official Excel** → se elige el `.xlsx`.
2. **Previsualización** (`POST /api/v1/proyectos/oficiales/previsualizar`, no escribe
   nada): filas leídas, números, duplicados agrupados, números y filas omitidos,
   etiquetas repetidas (bloquean), proyectos nuevos,
   cambios de nombre, históricos que pasan a oficiales, oficiales que vuelven o que ya
   no vienen, sin cambios, ensayos que cambiarán de etiqueta, ambigüedades y
   coincidencias solo por nombre, con el detalle de cada lista.
3. **Confirm import** (`POST /api/v1/proyectos/oficiales/importar`): una sola
   transacción, con el cerrojo de los catálogos. Lleva la **huella** de la
   previsualización: si el fichero o el catálogo han cambiado entre medias, se rechaza
   y hay que volver a previsualizar.

Importaciones posteriores: actualizan los oficiales **por su número** (nuevo nombre →
se renombra y sus ensayos pasan a la nueva etiqueta), añaden los nuevos y conservan
los que no vienen (marcados «not in last Excel»; si vuelven, se desmarcan). Importar
otra vez el mismo Excel no cambia nada (`SIN_CAMBIOS`, ni siquiera un apunte).

La importación **nunca** toca la orden de facturación (Billing Order) ni borra
proyectos.

## 5. Conciliación con los proyectos que ya había

Para cada número del Excel que aún no es oficial se buscan proyectos históricos con
ese número: en Project Number, en su formato largo (serie 8: 80834 → 80000834) o al
principio del nombre o de la etiqueta («80001755 - …», «80001755-…», «ARA-021 - …»).

| Caso | Qué se hace |
|---|---|
| Un único histórico con ese número (y sin otro número oficial) | Pasa a **oficial conservando su id**, su orden de facturación y su posición; toma el número y el nombre oficiales y sus ensayos (abiertos y cerrados, solo el campo `project`) pasan a la etiqueta oficial. |
| Varios históricos con ese número, y uno con la etiqueta exactamente igual a la oficial | Se concilia ese; los demás se conservan y se avisa. |
| Varios históricos sin uno exacto, o uno que coincide con más de un número oficial | **No se resuelve**: se crea el oficial, los históricos se conservan con sus ensayos y se avisa («Ambiguous matches»). En Projects quedan marcados «same number as an official». |
| Ningún histórico con ese número | Se crea el oficial. Si un histórico **sin número** se llama igual, se avisa («Same name only») y no se concilia (los nombres se repiten). |
| Históricos sin correspondencia | Se conservan como históricos: se siguen consultando y editando, igual que sus ensayos. |

## 6. Protecciones

- Los oficiales no se editan ni se borran a mano: `PUT /api/v1/proyectos/editar` y
  `/proyectos/numero` responden 422; en la pantalla no hay casillas ni papelera.
- Guardar la lista (`PUT /api/v1/catalogos`, también desde Test Benches o al
  restaurar una copia) no crea, renombra ni borra oficiales aunque falten en la lista;
  solo guarda su Billing order (Admin). Con catálogo oficial, las etiquetas nuevas que
  lleguen en la lista se ignoran (`ignoredNew`): los proyectos nuevos solo llegan del
  Excel. Los históricos se guardan, renombran y borran como siempre.
- Importación del origen anterior y fusión de tres vías: los oficiales solo existen en el
  servidor; la importación nunca los crea, renombra ni borra (de lo fusionado solo toma
  su Billing order), la fusión no puede borrarlos (están protegidos como los usuarios
  con cuenta) y la verificación de paridad compara los históricos en su orden y los
  oficiales como conjunto.

## 7. Ensayos

- Con catálogo oficial, el proyecto de un ensayo se elige con un **buscador**: cualquier
  trozo del número o del nombre, varias palabras en cualquier orden, sin distinguir
  mayúsculas ni acentos; primero el número exacto. Solo se pueden elegir oficiales. Se
  guarda al elegir (Enter, clic o Tab con un número o etiqueta exactos), no al escribir.
- El backend lo exige: un proyecto **nuevo** distinto de un oficial responde 422.
  Dejarlo como está (aunque sea histórico) o vaciarlo se admite, así que los ensayos
  históricos se siguen editando en sus demás campos. Duplicar o reutilizar un ensayo
  conserva su proyecto.
- Un ensayo con proyecto histórico lo enseña en cursiva con aviso.
- Los selectores «Focus proyecto» de los Gantt ofrecen solo los proyectos que usan los
  ensayos (el catálogo tiene miles).

## 8. Facturación

La facturación encuentra la orden de facturación por la etiqueta del ensayo y el
coste 0 por el número al principio. Al conciliar o renombrar, la etiqueta cambia a la
vez en el proyecto y en todos sus ensayos, y la orden de facturación sigue en la fila
del proyecto: importes, órdenes y tramos de la hoja mensual no cambian (solo el texto
del proyecto). Lo comprueba `CatalogoOficialProyectosPostgresTest` comparando la hoja
de mayo a noviembre de 2026 antes y después.

## 9. El Excel oficial actual (`ProyectosOficiales.xlsx`)

Analizado con las mismas reglas: 3.418 filas, 3.384 números distintos, **3.368 que se
importan**, 18 grupos de filas idénticas (18 filas agrupadas), 0 filas sin número o
nombre y **16 números con dos descripciones distintas (32 filas), que se omiten**
(conviene corregirlos en la lista oficial de origen; en cuanto lleguen con una sola
descripción, la importación siguiente los añade):

| Número | Filas y nombres |
|---|---|
| 11332 | fila 425: «-Other- - FCAS CC EB.0.81.219» / fila 426: «EGR Valve and Coller - D01 2.5L S1» |
| 10606 | fila 1143: «EGR Module - Gamma2 1.5L MPI» / fila 1144: «EGR Cooler - Gamma 2 1.5L MPI» |
| 10449 | fila 1297: «Fan/Fan Drive - 4N16 Visctronic- Gen II» / fila 1298: «Fan/Fan Drive - GTT6700 H236» |
| 10418 | fila 1329: «Open Fan - GMT610 6.6L» / fila 1330: «GPCM - Tractor» |
| 10381 | fila 1365: «EGR Cooler - Tier 4 S8000» / fila 1366: «Glow Plug - Tier 4 S8000» |
| 10266 | fila 1478: «EGR Valve - Titan BS6» / fila 1479: «EGR Cooler - 2.9L» |
| 10208 | fila 1535: «Ceramic Glow Plug - AJ21 D4 2.0L MY20» / fila 1536: «Wax Element - Advanced Development 2-stage waxmotor» |
| 10157 | fila 1577: «Ceramic Glow Plug - V6 TDI G3 evo3 CL» / fila 1578: «PTC High Voltage Air - EV 6.2 KW» |
| 10100 | fila 1629: «EGR Valve - Neptune 6 cyl» / fila 1630: «EGR Module - BS6 0.9L» |
| 10065 | fila 1665: «EGR Module - EUV Global EU6d» / fila 1666: «EGR Module - 2.0 CN-V N2» |
| 04162 | fila 1764: «Cabine Heater - 4162 BD PTC Titanium» / fila 1765: «Oil return pipe - MDEG» |
| 01592 | fila 1983: «CC FMEA-Council» / fila 1984: «Pipes - D26 EU6d» |
| 01209 | fila 2349: «Ignition systems - A100TD» / fila 2350: «Ignition Coil - TN4G20TD» |
| 01160 | fila 2397: «EGR Valve - WP3 EU-V1» / fila 2398: «EGR Valve - WP3 EUV1» |
| 01062 | fila 2492: «PTC Cabine Heater - PTC CC GEN1 COST REDUCTION» / fila 2493: «Pipes and Hoses - T6 Pipes and Hoses» |
| 00255 | fila 3282: «EGR Cooler - 4 cyl 34L DSL Off Road HiPress Loop» / fila 3283: «Turbo Cooling Pipe - M9Rk2» |

Ejemplos de limpieza: `NA` → «Integration - 2 in 1»; `ARA-021` → «V2P Visctronic - A44
heavy tractor»; `05135` (dos filas iguales, agrupadas) → «Turbo Actuator - SBA»;
`11008` → «N/A»; `800002268` se conserva tal cual (9 cifras, no se convierte).

## 10. Comprobaciones

- `docs/sql-catalogo-oficial/verificacion-catalogo-oficial.sql` (solo lectura): V13,
  proyectos por tipo, números y etiquetas repetidos (vacío), históricos con el número
  de un oficial, ensayos por tipo de proyecto y últimas importaciones.
- Pruebas: ver `docs/10-servidor-postgresql.md` §7.

## 11. Volver atrás

V13 no cambia datos, pero el programa anterior no arranca con una base que ya tiene
V13 (Flyway no conoce esa migración). Volver = programa anterior **y** restaurar la
copia «antes-de-actualizar». Lo hecho después (importaciones, ensayos) se pierde.
