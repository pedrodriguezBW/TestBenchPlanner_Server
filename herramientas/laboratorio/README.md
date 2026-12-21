# Pruebas de TestBenchPlanner en navegador

Compila la interfaz con `npm run build` en `frontend`. Arranca el backend
fuera del modo servidor con el conjunto `datos/escenarios/base-postgresql`.
Si usas PostgreSQL, emplea exclusivamente una base de pruebas y activa
`planner.postgresql.reinicio-pruebas=true`; las pruebas reinician esa base.

En este directorio, instala las dependencias con `npm install` y el navegador
con `npx playwright install chromium`. Ejecuta, por ejemplo:

```bash
node pruebas-rendimiento.cjs --url http://127.0.0.1:5001
node pruebas-cierre.cjs --url http://127.0.0.1:5001
```

Las referencias de exportación Excel en `referencias-excel` se usan desde la
suite Maven para verificar el contenido y el formato de los libros generados.

## Comprobación de la interfaz 6.0.0

Tras compilar React y empaquetar el JAR, ejecuta `node pruebas-v10.cjs` desde esta carpeta.
El script usa Playwright y admite `CHROMIUM_PATH`. Levanta su propio backend temporal con un banco de prueba.
Consulta [la guía V10](../../docs/20-interfaz-v10.md) para los requisitos y el alcance.
Los casos históricos de edición arrancan en **All columns** para acceder a las mismas celdas que en la 4.9.4.

La prueba recorre las pestañas de la sesión local de administrador en ambos temas y
comprueba que el contenido no desborde el panel principal a 1440 × 900. Para conservar
las capturas de las pantallas, el detalle, la ficha, las columnas y el año completo,
define `TBP_CAPTURAS` con una carpeta de salida. Se generan las subcarpetas `light`
y `dark`. El recorrido comprueba navegación y presentación con datos de prueba
locales. Las funciones exclusivas del servidor requieren una validación aparte.
