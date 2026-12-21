import { Icono, Marca } from '../../componentes/Icono';

const destacados = [
  ['shield', 'Shared PostgreSQL server and role-based access'],
  ['equipment', 'Bench plans, editable test records and overall Gantt'],
  ['chart', 'Automatic weekly KPI snapshots'],
  ['billing', 'Working Hours, proportional electrical billing and Tests by person'],
  ['clock', 'Electrical test sequences with automatic rescheduling after stops'],
  ['check', 'Shared Approval ID catalogue'],
  ['export', 'Export read-only snapshots'],
  ['folder', 'Official project import, reconciliation and paginated search'],
  ['raven', 'Link tests to Raven tasks'],
] as const;

import { HISTORIAL_4_9_4 } from './acercaDe494';

export function AcercaDe({ version }: { version: string }) {
  return (
    <div className="sec" id="acerca-de">
      <h2>About</h2>
      <section className="card v9-about">
        <Marca />
        <h1>BorgWarner STC Testing Department</h1>
        <p className="sub">Test Bench Planning · Version {version} · React + Java + PostgreSQL · successor to 4.9.4</p>
      </section>
      <section className="card" lang="en">
        <h3>Highlights</h3>
        <div className="v9-highlights">{destacados.map(([icono, texto]) =>
          <div key={icono}><Icono nombre={icono} /><b>{texto}</b></div>)}</div>
      </section>
      <section className="card chg v9-changelog" lang="es">
        <h3>Changelog</h3>
        <h4>v6.1.1</h4>
        <ul className="chg">
          <li><strong>Gantt.</strong> Dashboard y By Responsible muestran los ensayos del año siguiente en el Gantt anual, incluidos los de febrero. La exportación Excel usa el mismo intervalo anual.</li>
        </ul>
        <h4>v6.1.0</h4>
        <ul className="chg">
          <li><strong>Electrical Test Catalogue.</strong> Los administradores pueden definir valores comunes y ajustar la compatibilidad, la duración y la tarifa por hora de cada ensayo en cada banco EE. Las secuencias guardadas conservan sus valores.</li>
          <li><strong>Working Hours.</strong> Cada reserva admite ensayos del catálogo o personalizados. Se pueden repetir, ordenar y ajustar individualmente. La cuadrícula distingue los intervalos de trabajo y los huecos, incluso por debajo de media hora. Si una parada interrumpe un ensayo, se avisa y se reprograma completo en el siguiente hueco disponible.</li>
          <li><strong>Facturación eléctrica.</strong> Con una secuencia registrada se factura solo el tiempo de ensayo transcurrido. Las horas y el importe se reparten entre periodos. Sin secuencia se mantiene el cálculo habitual.</li>
          <li><strong>Projects y catálogo eléctrico.</strong> Desplazamiento único y páginas de 25, 50 o 100 filas.</li>
          <li><strong>Gantt.</strong> Con Weekend = No, un tramado diagonal suave identifica los fines de semana y festivos sin interrumpir la barra del ensayo.</li>
          <li><strong>Planificación.</strong> Acciones visibles en la fila compacta, columnas reordenables con ratón o teclado y orden guardado por vista. Mejoran el contraste del tema claro, la ficha de ensayos en retraso y la coherencia entre las vistas del Gantt.</li>
          <li><strong>Raven.</strong> La integración identifica al responsable a partir de su nombre visible en Planner.</li>
          <li><strong>Servidor.</strong> PostgreSQL concentra la operación tras la retirada de SharePoint.</li>
        </ul>
        <h4>v6.0.0</h4>
        <ul className="chg">
          <li><strong>Interfaz V10.</strong> Temas claro y oscuro, navegación con iconos SVG y gestor de bancos con búsqueda por área, categoría o banco.</li>
          <li><strong>Planificación.</strong> Vista compacta con detalles desplegables, ficha del ensayo y vista de todas las columnas agrupadas. El Gantt semanal y anual abre la ficha desde cada barra.</li>
          <li><strong>Raven.</strong> En servidor con la integración habilitada, se pueden crear tareas desde el ensayo, abrirlas y revisar diferencias antes de actualizar el vínculo. El alta utiliza Comments, el correo del responsable y la cámara del banco.</li>
        </ul>
        <h5>Retirada de Timing R&amp;T · <time dateTime="2026-12-16">16-dic-2026</time></h5>
        <ul className="chg">
          <li><strong>Timing R&amp;T deja de formar parte de la aplicación.</strong> Desaparecen el selector de aplicaciones, sus pantallas y su API, y Users/Rights Management ya no muestra los perfiles Solicitante, Técnico y Coordinador. La migración V12 elimina sus tablas de PostgreSQL. Planificación, proyectos (número y nombre por separado), cuentas, calendario y facturación no cambian; un enlace antiguo que ya no lleva a ninguna pantalla abre el Dashboard.</li>
        </ul>
        <h5>Catálogo oficial de proyectos · <time dateTime="2026-12-16">16-dic-2026</time></h5>
        <ul className="chg">
          <li><strong>Proyectos del Excel oficial.</strong> En Configuration › Projects, «Import official Excel» lee el número (columna C, Number) y el nombre (columna P, Description OK) y enseña una previsualización antes de importar: proyectos nuevos, cambios de nombre, proyectos existentes que pasan a oficiales, coincidencias ambiguas y los números que vienen con dos descripciones distintas, que se omiten y se listan. Importar otra vez el mismo Excel no cambia nada; los que dejan de venir se conservan.</li>
          <li><strong>Oficiales protegidos, históricos conservados.</strong> Los proyectos oficiales no se editan ni se borran a mano (solo su Billing order); los anteriores quedan como históricos y sus ensayos se siguen consultando y editando. Cuando un proyecto existente tiene sin duda el número de un oficial, pasa a serlo conservando su orden de facturación, y sus ensayos abiertos y cerrados toman la etiqueta oficial sin cambiar la facturación.</li>
          <li><strong>Buscador de proyectos en los ensayos.</strong> Con catálogo oficial, el proyecto de un ensayo se busca por cualquier trozo del número o del nombre, sin distinguir mayúsculas ni acentos, y solo se pueden elegir proyectos oficiales. La importación y la fusión con SharePoint ya no pueden borrar ni renombrar proyectos oficiales.</li>
        </ul>
        <h4>v5.4.0 · <time dateTime="2026-11-25">25-nov-2026</time></h4>
        <ul className="chg">
          <li><strong>Nueva exportación de solo lectura.</strong> <i>Export read-only</i> genera un HTML autónomo limitado a Thermal Benches. El destinatario puede consultar Dashboard, By Responsible, KPI History y los planes de banco sin conexión ni permiso de edición. Antes de generar el archivo, la aplicación intenta actualizar la foto semanal sin pedir confirmación.</li>
          <li><strong>Foto semanal de KPI automática.</strong> El servidor PostgreSQL actualiza cada noche la semana ISO en curso por organización y área; la toma del domingo por la noche cierra la semana. El botón del Dashboard sigue disponible para guardar una foto de la semana actual sin esperar.</li>
          <li><strong>Importación segura de SharePoint a PostgreSQL.</strong> La fusión compara, campo a campo, la exportación base verificada, la nueva exportación de SharePoint y el estado de PostgreSQL. La simulación no escribe; los conflictos pendientes impiden aplicar, y el paso final hace una copia de seguridad y verifica los datos importados en una transacción.</li>
          <li><strong>Test Benches conserva la posición de lectura.</strong> Al guardar un cambio y refrescarse la lista de bancos ya no hay que volver a buscar la fila desde arriba. El ajuste corrige los saltos involuntarios sin impedir el desplazamiento manual.</li>
          <li><strong>Avisos de sugerencias en el Dashboard.</strong> Los bloques «Esta semana» y «Semana que viene» permiten desplegar los ensayos que cuentan con el filtro Org activo. Cada botón abre el banco y resalta el ensayo sin cambiar su estado declarado. Las fotos nuevas incluyen el detalle; las antiguas conservan solo el contador.</li>
          <li><strong>Timing R&amp;T: listas y ficha de tarea.</strong> La búsqueda admite código, descripción o ID y se combina con los filtros de catálogo. «En proceso» filtra por estado y «Disponible / No disponible» por el indicador de disponibilidad. El detalle y los formularios usan la barra exterior de Timing; la ficha permite editar con el lápiz o copiar la ruta si está informada.</li>
        </ul>
        <h5>Mejoras de la serie 5.4 · <time dateTime="2026-11-26">26-nov-2026</time></h5>
        <ul className="chg">
          <li><strong>Calendario multianual y edición por día.</strong> Las vistas de año y mes permiten consultar y seleccionar días de otros años sin cambiar el año operativo. El Admin puede añadir, renombrar o quitar un festivo desde su día y aplicar los cambios al año consultado; activar otro año de trabajo es una acción explícita.</li>
          <li><strong>Approval IDs: consulta y mantenimiento del catálogo.</strong> La página reúne búsqueda, filtro por Global status, orden por ID o solicitante y paginación. En PostgreSQL, Admin da de alta, consulta, edita y borra; Lab User puede editar registros existentes, pero no crearlos ni borrarlos. Los demás perfiles solo consultan y la lupa del ensayo sigue sirviendo para asignar un ID.</li>
          <li><strong>Avisos de aprobación en By Responsible.</strong> El aviso separa los ensayos que no tienen ID de los que tienen un ID aún no aprobado. Los enlaces llevan al banco y resaltan la fila sin modificarla.</li>
          <li><strong>Working Hours: filtros en cascada y cierres del año natural.</strong> Selecciona Área → Categoría → Banco para ver sus ensayos; si no hay una selección válida no se consulta otro banco. «Closed tests in AAAA» añade los ensayos cuyo fin real cae entre el 1 de enero y el 31 de diciembre de ese año, no los de un periodo de facturación.</li>
        </ul>
        <h4>v5.3 · <time dateTime="2026-11-24">24-nov-2026</time></h4>
        <ul className="chg">
          <li><strong>Timing R&amp;T con vistas por perfil.</strong> El módulo usa la sesión del servidor. El solicitante sigue sus peticiones, el coordinador planifica en las colas de Tareas y Bancos y el técnico consulta Mi cola. La ficha permite seguir la disponibilidad, la asignación y los avances; el cierre, la reapertura y sus cambios quedan en el historial.</li>
          <li><strong>Importación de tareas desde Excel.</strong> La vista previa de la hoja <i>query</i> muestra recuentos, correspondencias y avisos antes de aplicar. La recarga reconoce el ID de origen, conserva el estado importado y los datos originales, y no sobrescribe tareas editadas en la aplicación ni elimina las que falten del fichero.</li>
          <li><strong>Vinculación automática de personas y proyectos.</strong> Al actualizar los catálogos se vuelven a comprobar las referencias pendientes. Solo se completan campos vacíos con coincidencias inequívocas; «Datos sin vincular» permite revisar los casos pendientes y guardar una correspondencia manual.</li>
          <li><strong>Orden diario por técnico.</strong> Se recupera <i>OrdenDIario</i> del Excel. El coordinador puede mover tareas entre el orden del día y la cola, reordenarlas con el ratón o las flechas y aplicar todo con «Guardar orden»; Mi cola muestra también el tramo de genéricas.</li>
          <li><strong>Número y nombre de proyecto separados.</strong> En el catálogo del servidor se editan por separado, aunque ensayos y desplegables siguen mostrando «número - nombre». El cambio conserva la identidad y el orden de facturación del proyecto y actualiza sus referencias en ensayos y Timing.</li>
        </ul>
        <h4>v5.2 · <time dateTime="2026-11-18">18-nov-2026</time></h4>
        <ul className="chg">
          <li><strong>Facturación: Monthly sheet.</strong> La hoja agrupa costes y horas del día 21 del mes anterior al 20 del mes elegido, con detalle por ensayo. La vista previa marca datos incompletos (tipo de equipo, HV o tarifa); Excel y HTML solo incluyen las líneas completas.</li>
          <li><strong>Facturación por horas y Working Hours.</strong> A partir del primer mes por horas configurado en PostgreSQL, se calculan las horas netas según turnos, inicio y fin, fines de semana y festivos, descontando setup y paradas. La vista previa permite comprobar el resultado sin alterar la ocupación del Gantt; los equipos por piezas mantienen su regla.</li>
          <li><strong>Tests by person.</strong> Consulta anual por solicitante, con una fila por ensayo y periodo de facturación; muestra proyecto, orden, horas y coste sin modificar la hoja mensual.</li>
          <li><strong>Áreas de bancos.</strong> Los bancos se agrupan por área y categoría. Los filtros de área y organización ayudan a acotar la planificación sin perder de vista a qué grupo pertenece cada banco.</li>
          <li><strong>Rol Lab User.</strong> En PostgreSQL puede editar los ensayos como un Editor y además mantener áreas, bancos y horarios de ensayo, sin recibir acceso a la gestión de cuentas.</li>
        </ul>
        <h4>v5.1 · <time dateTime="2026-11-17">17-nov-2026</time></h4>
        <ul className="chg">
          <li><strong>Servidor compartido con PostgreSQL.</strong> Los usuarios consultan la misma planificación y los mismos catálogos desde el navegador. Cerrar una pestaña no apaga el servicio; los cambios quedan asociados a la cuenta que los hizo.</li>
          <li><strong>Inicio de sesión y permisos.</strong> El acceso al servidor requiere cuenta propia. Un Admin proporciona una contraseña temporal y el usuario la cambia en el primer acceso; su rol determina qué puede consultar o modificar.</li>
          <li><strong>Instalación como servicio de Windows, HTTPS y copias.</strong> La instalación del servidor contempla que la aplicación funcione en segundo plano y se acceda por HTTPS, con procedimientos para guardar una copia de la base y restaurarla.</li>
          <li><strong>Festivos comunes y Approval IDs compartidos.</strong> PostgreSQL centraliza el calendario operativo de festivos que mantiene Admin y conserva el catálogo de aprobaciones para consultar el estado y elegir el ID desde el ensayo.</li>
        </ul>
        <h4>v5.0 · <time dateTime="2026-11-16">16-nov-2026</time></h4>
        <ul className="chg">
          <li><strong>Nueva aplicación React + Java.</strong> La interfaz React presenta la planificación y los catálogos; el backend Java calcula fechas, estados, ocupación e indicadores. Se mantiene el flujo diario de edición por banco y de cierre de ensayos.</li>
          <li><strong>Aviso de edición simultánea.</strong> Si otra persona guarda el mismo ensayo primero, se muestra el conflicto en lugar de sobrescribirlo en silencio. Puedes recargar la versión remota o decidir aplicar tus cambios.</li>
          <li><strong>Gantt general rediseñado.</strong> El color identifica el proyecto y la forma indica el estado. Los solapes se leen en carriles separados y el foco de proyecto permite seguir sus ensayos entre bancos sin perder el contexto del plan.</li>
          <li><strong>Correcciones respecto a la 4.9.4.</strong> La fecha operativa se actualiza al cambiar de día aunque la pestaña siga abierta. Si la lectura inicial de SharePoint falla, la última copia válida sirve para consultar; no se utiliza para escribir sobre la planificación compartida.</li>
        </ul>
      </section>
      <details lang="es">
        <summary>Historial 4.x (SharePoint, v1.x – v4.9.4)</summary>
        <div dangerouslySetInnerHTML={{ __html: HISTORIAL_4_9_4 }} />
      </details>
    </div>
  );
}
