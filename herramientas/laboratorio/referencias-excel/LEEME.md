# Referencias del Gantt a Excel (bloque F)

- `<vista>.json`: la matriz que construye la 4.9.4 (`buildGanttMatrix`) en el
  escenario anonimizado el 5-nov-2026: banco MD2, Dashboard (plan anual),
  By Responsible, List of Equipments y banco MD2 con foco de proyecto.
- `<vista>.sheet1.xml` y `<vista>.styles.xml`: la hoja y los estilos que debe
  escribir `ExcelGantt.java` para esa matriz. `ExcelGanttTest` los compara
  carácter a carácter.

Para generar un libro a partir de una de las matrices, ejecuta
`python excel_espejo.py referencias-excel/banco.json banco.xlsx` desde
`herramientas/laboratorio`. El libro contiene `xl/worksheets/sheet1.xml` y
`xl/styles.xml`.
