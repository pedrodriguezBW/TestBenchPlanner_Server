import { Icono } from '../../componentes/Icono';
import { usePanel } from '../../estado/Panel';
import { usePlanificador } from '../../estado/Planificador';
import { colorEstadoCss } from '../../utilidades/textos';
import { BloquesKpi } from './BloquesKpi';
import { SelectorOrganizacion, TarjetaRedimensionable } from './comunes';
import { GanttGeneral } from './GanttGeneral';
import { Chip, NavegacionSemana } from './NavegacionSemana';
import { cumpleFiltro, etiquetaFiltro } from '../../utilidades/areas';
import { abrirEnsayo } from '../../estado/navegacionEnsayo';
import { estadoAprobacionEnsayo } from '../../utilidades/aprobaciones';

/*
 * «By Responsible» (renderRespDash de la 4.9.4): la planificación de una
 * persona o, con «Manager View», la de todo el equipo con la carga por
 * responsable. Avisa de los ensayos sin Approval ID aprobado.
 */
const VISTA_MANAGER = '__manager__';

export function VistaResponsable() {
  const { vista, personas, personasFiltrables, estadosAprobacion } = usePlanificador();
  const { responsable, setResponsable, organizacion, setOrganizacion, zoom, setZoom } = usePanel();
  if (!vista) return null;

  const elegido = responsable === VISTA_MANAGER || personasFiltrables.includes(responsable)
    ? responsable : personasFiltrables[0] ?? VISTA_MANAGER;
  const manager = elegido === VISTA_MANAGER;
  const esSuyo = (resp: unknown) => manager || String(resp ?? '') === elegido;

  const bancos = vista.grupos.flatMap((g) => g.bancos.map((b) => ({ ...b, area: g.area }))).filter((b) => cumpleFiltro(b, organizacion));
  const activas = bancos.flatMap((b) => (vista.bancos[b.nombre] ?? []).filter((f) => !f.cerrado).map((f) => ({ banco: b.nombre, f })));

  const pendientes = {
    sinId: [] as typeof activas,
    noAprobado: [] as typeof activas,
  };
  for (const ensayo of activas) {
    if (!esSuyo(ensayo.f.datos.resp)) continue;
    const estado = estadoAprobacionEnsayo(ensayo.f, estadosAprobacion);
    if (estado) pendientes[estado].push(ensayo);
  }
  const totalPendientes = pendientes.sinId.length + pendientes.noAprobado.length;

  // Carga del equipo: activos, corriendo y en retraso por responsable (de más a menos).
  const equipo = manager
    ? personas.map((rp) => {
      const suyos = activas.filter(({ f }) => String(f.datos.resp ?? '') === rp);
      return {
        rp, tot: suyos.length,
        run: suyos.filter(({ f }) => f.calculo.estado === 'running').length,
        del: suyos.filter(({ f }) => f.calculo.estado === 'delayed').length,
      };
    }).filter((x) => x.tot).sort((x, y) => y.tot - x.tot)
    : [];

  return (
    <div id="vista-responsable">
      <div className="eyebrow">Test Lab / Overview</div>
      <div className="view-head">
        <h2>{manager ? 'Team planning' : 'My planning'}</h2>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          <label className="hint" style={{ margin: 0 }}>Responsible:</label>
          <select id="resp-sel" value={elegido} onChange={(e) => setResponsable(e.target.value)}
            style={{ padding: 7, borderRadius: 8, background: 'var(--navy)', color: 'var(--text)', border: '1px solid var(--line)', fontSize: 13 }}>
            <option value={VISTA_MANAGER}>{'Manager View \u2014 all team'}</option>
            {personasFiltrables.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <SelectorOrganizacion valor={organizacion} onCambiar={setOrganizacion} />
        </div>
      </div>
      <div className="view-head"><NavegacionSemana activarZoom={false} /></div>
      {totalPendientes ? (
        <details className="resp-alert kpi-sugerencias resp-approval-alert" key={JSON.stringify([elegido, organizacion])}>
          <summary><b><Icono nombre="alert" /> {totalPendientes} {totalPendientes === 1 ? 'test needs' : 'tests need'} an approved ID</b></summary>
          {([['sinId', 'No approval ID'], ['noAprobado', 'ID not approved']] as const).map(([grupo, titulo]) => (
            <section key={grupo}>
              <h3>{titulo} ({pendientes[grupo].length})</h3>
              {pendientes[grupo].length > 0 && <ul>
                {pendientes[grupo].map(({ banco, f }) => (
                  <li key={JSON.stringify([banco, f.id])}>
                    <a className="btn ghost sm" href={'#/' + encodeURIComponent(banco)} onClick={(e) => {
                      e.preventDefault();
                      abrirEnsayo(banco, f.id);
                    }}>
                      {[banco, f.datos.resp, f.datos.project, f.datos.type, f.datos.comments,
                        grupo === 'noAprobado' ? `ID ${String(f.datos.approvalId).trim()}` : null].filter(Boolean).join(' · ')}
                    </a>
                  </li>
                ))}
              </ul>}
            </section>
          ))}
        </details>
      ) : <div className="resp-alert ok"><b>✓ All tests have an approved ID.</b></div>}
      <BloquesKpi responsable={manager ? null : elegido} />
      {manager && (
        <TarjetaRedimensionable clave="mgr-table">
          <h3 style={{ margin: '0 0 8px' }}>Team load by responsible{organizacion !== 'ALL' && <> &middot; {etiquetaFiltro(organizacion, vista)}</>}</h3>
          <table className="dash util-full" id="tabla-equipo">
            <thead>
              <tr>
                <th style={{ textAlign: 'left', width: '28%' }}>Responsible</th><th style={{ width: '12%' }}>Active tests</th>
                <th style={{ width: '22%' }}>Running</th><th style={{ width: '22%' }}>En retraso</th>
              </tr>
            </thead>
            <tbody>
              {!equipo.length && <tr><td colSpan={7} className="empty">No active tests.</td></tr>}
              {equipo.map((o) => (
                <tr key={o.rp}>
                  <td className="type">{o.rp}</td><td><b>{o.tot}</b></td><td>{o.run}</td>
                  <td>{o.del ? <b style={{ color: colorEstadoCss('delayed') }}>{o.del}</b> : '0'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TarjetaRedimensionable>
      )}
      <TarjetaRedimensionable clave="resp-plan" ajustable={false}>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h3 style={{ margin: '0 8px 0 0' }}>{manager ? 'Team plan by bench' : 'My plan by bench'}</h3>
          <div className="dash-toolbar" style={{ marginLeft: 'auto' }}>
            <Chip color={colorEstadoCss('running')} texto="Running" />
            <Chip color={colorEstadoCss('delayed')} texto="En retraso" />
            <button className="btn ghost sm" id="dash-zoom" onClick={() => setZoom(!zoom)}><Icono nombre={zoom ? 'calendar' : 'search'} />{zoom ? 'Full year' : 'Zoom to week'}</button>
          </div>
        </div>
        <div className="hint">
          {manager
            ? `All responsibles${organizacion !== 'ALL' ? ' \u00b7 ' + etiquetaFiltro(organizacion, vista) : ''}.`
            : <>Only tests where Responsible = <b>{elegido || '\u2014'}</b>.</>}
        </div>
        <GanttGeneral responsable={manager ? null : elegido} enResponsable />
      </TarjetaRedimensionable>
    </div>
  );
}
