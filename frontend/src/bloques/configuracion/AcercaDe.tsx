import { HISTORIAL_4_9_4 } from './acercaDe494';

export function AcercaDe({ version }: { version: string }) {
  return (
    <div className="sec" id="acerca-de">
      <div className="about-card" style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 14 }}>
        <img src="/ciudad.jpg" alt="" style={{ width: 120, height: 70, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--line)' }} />
        <div>
          <h2 style={{ margin: 0 }}>BorgWarner STC Testing Department</h2>
          <div className="hint">Version {version} (React + Java + PostgreSQL) &middot; sucesora de la 4.9.4</div>
        </div>
      </div>
      <section className="card chg" lang="en">
        <h3>Highlights</h3>
        <ul className="chg">
          <li><strong>Shared PostgreSQL server and role-based access.</strong> Sign in with your own account to see the same plan and calendars as your team. Your role determines what you can change; if someone else saves a test first, review their version before overwriting it.</li>
          <li><strong>Test benches by area and a redesigned overall Gantt.</strong> Filter by area or organization, switch between the year and an individual week, and focus on a project to follow its tests across benches. In the Dashboard, expand a weekly suggestion summary to jump straight to the test without changing its status.</li>
          <li><strong>Automatic weekly KPI snapshots.</strong> The server refreshes the current ISO week every night and closes it on Sunday night. Use KPI History to review the saved figures or save the current week on demand from the Dashboard.</li>
          <li><strong>Hourly billing, Working Hours and Tests by person.</strong> Review and export the Monthly sheet for the 21st–20th billing period. Use Working Hours to set shifts and record setup and stops, then check the net hours before billing. Tests by person shows the yearly breakdown by requester.</li>
          <li><strong>Shared Approval ID catalog.</strong> Search by ID, requester or service, or filter by Global status. In PostgreSQL, Admins can add, edit and delete records; Lab Users can edit existing records only. Use the magnifier on a test to assign an ID.</li>
          <li><strong>Export read-only snapshots.</strong> Admins can share a standalone HTML file for Thermal Benches. Recipients can open it offline, browse the Dashboard, By Responsible and KPI History, and inspect bench plans without changing live data.</li>
        </ul>
      </section>
      <section className="card chg" lang="es">
        <h3>Changelog</h3>
        <h4>v5.4.0 · <time dateTime="2026-11-25">25-nov-2026</time></h4>
        <ul className="chg">
          <li><strong>Nueva exportación de solo lectura.</strong> <i>Export read-only</i> genera un HTML autónomo limitado a Thermal Benches. El destinatario puede consultar Dashboard, By Responsible, KPI History y los planes de banco sin conexión ni permiso de edición. Antes de generar el archivo, la aplicación intenta actualizar la foto semanal sin pedir confirmación.</li>
          <li><strong>Foto semanal de KPI automática.</strong> El servidor PostgreSQL actualiza cada noche la semana ISO en curso por organización y área; la toma del domingo por la noche cierra la semana. El botón del Dashboard sigue disponible para guardar una foto de la semana actual sin esperar.</li>
          <li><strong>Importación segura de SharePoint a PostgreSQL.</strong> La fusión compara, campo a campo, la exportación base verificada, la nueva exportación de SharePoint y el estado de PostgreSQL. La simulación no escribe; los conflictos pendientes impiden aplicar, y el paso final hace una copia de seguridad y verifica los datos importados en una transacción.</li>
          <li><strong>Test Benches conserva la posición de lectura.</strong> Al guardar un cambio y refrescarse la lista de bancos ya no hay que volver a buscar la fila desde arriba. El ajuste corrige los saltos involuntarios sin impedir el desplazamiento manual.</li>
          <li><strong>Avisos de sugerencias en el Dashboard.</strong> Los bloques «Esta semana» y «Semana que viene» permiten desplegar los ensayos que cuentan con el filtro Org activo. Cada botón abre el banco y resalta el ensayo sin cambiar su estado declarado. Las fotos nuevas incluyen el detalle; las antiguas conservan solo el contador.</li>
          <li><strong>Timing R&amp;T: listas y ficha de tarea.</strong> La búsqueda admite código, descripción o ID y se combina con los filtros de catálogo. «En proceso» filtra por estado y «Disponible / No disponible» por el indicador de disponibilidad. El detalle y los formularios usan la barra exterior de Timing; la ficha permite editar con el lápiz o copiar la ruta si está informada.</li>
        </ul>
        <h5>Mejoras de la serie vigente · <time dateTime="2026-11-26">26-nov-2026</time></h5>
        <ul className="chg">
          <li><strong>Calendario multianual y edición por día.</strong> Las vistas de año y mes permiten consultar y seleccionar días de otros años sin cambiar el año operativo. El Admin puede añadir, renombrar o quitar un festivo desde su día y aplicar los cambios al año consultado; activar otro año de trabajo es una acción explícita.</li>
          <li><strong>Approval IDs: consulta y mantenimiento del catálogo.</strong> La página reúne búsqueda, filtro por Global status, orden por ID o solicitante y paginación. En PostgreSQL, Admin da de alta, consulta, edita y borra; Lab User puede editar registros existentes, pero no crearlos ni borrarlos. Los demás perfiles solo consultan y la lupa del ensayo sigue sirviendo para asignar un ID.</li>
          <li><strong>Avisos de aprobación en By Responsible.</strong> El aviso separa los ensayos que no tienen ID de los que tienen un ID aún no aprobado. Los enlaces llevan al banco y resaltan la fila sin modificarla.</li>
          <li><strong>Working Hours: filtros en cascada y cierres del año natural.</strong> Selecciona Área → Categoría → Banco para ver sus ensayos; si no hay una selección válida no se consulta otro banco. «Closed tests in AAAA» añade los ensayos cuyo fin real cae entre el 1 de enero y el 31 de diciembre de ese año, no los de un periodo de facturación.</li>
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
