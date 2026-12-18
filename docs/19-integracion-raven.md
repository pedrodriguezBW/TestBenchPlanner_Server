# Integración de TestBenchPlanner con Raven

La integración se habilita en Planner en modo servidor con PostgreSQL. El navegador usa la sesión habitual de Planner. Solo su backend llama por HTTPS a la API de Test Lab de Raven. Cada aplicación usa su propia base y registra quién solicitó la operación.

## Datos del ensayo

| Raven | Fuente y validación |
|---|---|
| Type | `TEST` al crear. La numeración se asigna en Raven. |
| Project Number y Project Name | Planner obtiene el número de su catálogo oficial. Raven busca ese número en su propio catálogo y toma de allí el nombre y el ID. |
| Task owner | Planner busca una coincidencia exacta y única con `ResponsibleName` o con el nombre visible en Users/Rights Management y envía el correo del usuario. Si el responsable ya figura como correo, se compara directamente con el correo del catálogo. Raven vincula la tarea con la persona activa que tiene ese correo y muestra el nombre de su propia ficha. El correo del usuario que solicita la operación se envía por separado y determina los permisos y la autoría. |
| Scheduled test date | Inicio real si existe. En un ensayo cerrado también se consulta su inicio histórico. En los demás casos se usa el inicio del motor de planificación y, si falta, el confirmado. |
| Estimated hours | Duración nominal completa de Planner, incluidos los modos manual y por ciclos. Se convierte a horas y se redondea a seis decimales, la precisión que admite Raven. |
| Test bench y Climate chamber | Planner usa el nombre del banco o su equivalencia. Si su Equipment Type es `Climatic Chamber` u `Oven`, Raven recibe la categoría **Climate chamber** y una cámara con el nombre del banco o su equivalencia. Raven valida ambos en el servicio configurado. |
| Description | Se usa **Comments** al crear la tarea, con el límite de 1000 caracteres de Raven. Si está vacío o solo contiene espacios, se usa el resumen en inglés con ID de ensayo, proyecto, tipo, banco y Approval ID cuando existe. Raven permite editar la descripción y las actualizaciones desde Planner la conservan. |

La cantidad de piezas que Planner conserva para facturación tiene su propio significado. Los cambios posteriores en Comments, las horas reales y los datos de facturación permanecen en Planner.

## Configuración

1. Compila cada aplicación y prueba la migración en una copia de su base. Raven aplica el changeset Liquibase `testlab-012-vinculos-planner` y Planner aplica Flyway `V14__vinculos_raven.sql`. Mantén las banderas desactivadas durante la migración.
2. En Raven, configura el bloque siguiente. Conserva el UUID de instancia para esta pareja de aplicaciones durante las actualizaciones y la rotación de credenciales. Configura un secreto aleatorio de al menos 32 bytes codificado en Base64 URL sin relleno. Guárdalo de forma segura en `RAVEN_TESTLAB_PLANNER_TOKEN`, fuera del repositorio y accesible solo al proceso.

   ```yaml
   raven:
     testlab:
       planner:
         habilitada: true
         instancia: "<UUID fijo de la instalación Planner>"
         servicio: test-lab
   ```

3. En Planner, configura el mismo secreto en `PLANNER_RAVEN_TOKEN` y añade el bloque siguiente. Usa una URL base HTTPS de Raven cuyo certificado y nombre sean válidos para el Java del servidor de Planner. Si la organización usa una CA privada, instala su certificado mediante el almacén de confianza autorizado. `url-publica` es opcional y permite que el enlace del navegador use otro nombre DNS.

   ```yaml
   planner:
     raven:
       habilitada: true
       url: https://raven.example.com
       url-publica: https://raven.example.com
       bancos:
         "[Bench Thermal 01]": "Thermal Bench 1"
       camaras:
         "[Planner chamber bench 01]": "Raven chamber 01"
   ```

   Ambos mapas son opcionales. `bancos` se usa para bancos convencionales y `camaras` solo se necesita cuando el nombre del banco climático de Planner difiere del nombre de la cámara en Raven. Si ya existían claves de recursos en `camaras`, sustitúyelas por nombres de bancos cuando hagan falta equivalencias. Actualiza ambos backends juntos para usar el contrato de responsable por correo. La conexión HTTP de prueba se puede habilitar explícitamente con `permitir-http-local` en ambos bloques y está restringida a loopback. Para servicio usa HTTPS.

4. Activa ambas configuraciones. Verifica que la persona tiene permiso de escritura en Planner y una identidad activa con el mismo correo en Raven. En Raven se aplican los permisos habituales del servicio configurado, incluidos los permisos para cambiar de responsable. Para deshabilitar la integración, pon `habilitada: false` en ambos bloques. Los vínculos quedan guardados.

El contrato del navegador está en `contracts/raven.yaml`. El contrato entre backends está en `Raven/contracts/openapi.yaml` bajo `/api/v1/testlab/integraciones/planner/ensayos`. El token solo se acepta en esas rutas y la identidad de la persona sale de la sesión verificada de Planner.

## Validación manual

1. En un banco con un ensayo ordinario, asigna un proyecto oficial que exista en ambas aplicaciones, un responsable reconocible por Raven, una fecha de inicio y una duración positiva. Abre **Create Raven task** en **Actions** y confirma.
2. Comprueba que la fila muestra un código `TEST-…` y que el enlace abre la ficha correcta. Verifica el nombre oficial de Raven, el propietario, la fecha, la duración nominal y el equipo. Recarga Planner y comprueba que sigue el mismo enlace.
3. Edita la descripción en Raven. Cambia la duración en Planner, selecciona **Update Raven task** y comprueba la tabla **Current in Raven / From TestBenchPlanner**. Confirma y verifica que cambia solo la duración y que el historial identifica al usuario.
4. Previsualiza otra actualización y modifica la tarea en Raven o los datos del ensayo en Planner antes de confirmar. Comprueba que se pide previsualizar de nuevo. Repite con una tarea cerrada para comprobar el bloqueo habitual de Raven.
5. Duplica el ensayo y comprueba que la copia ofrece crear su propia tarea. Mueve el ensayo original y comprueba que conserva el código. Borra un ensayo de prueba y abre su enlace guardado para verificar que la tarea de Raven permanece.
6. Prueba con un usuario de solo lectura y con un proyecto, responsable o equipo sin correspondencia. Comprueba los rechazos y verifica que Raven no da de alta entradas en sus catálogos. Interrumpe temporalmente la conexión de pruebas para comprobar que Planner sigue permitiendo su trabajo normal y que reintentar el mismo ensayo recupera el vínculo si Raven ya había creado la tarea.

En restauraciones, conserva el UUID de la instalación y las tablas de vínculos cuando recuperes las bases completas. La exportación de ensayos como DataJson no transporta vínculos a Raven.
