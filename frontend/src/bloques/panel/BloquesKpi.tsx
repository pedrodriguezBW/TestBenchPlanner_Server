import { Icono } from '../../componentes/Icono';
import { api } from '../../api/cliente';
import type { BloqueKpi } from '../../api/tipos';
import { abrirEnsayo } from '../../estado/navegacionEnsayo';
import { usePanel } from '../../estado/Panel';
import { iso, semanaIso, sumarDias } from '../../utilidades/fechas';
import { useConsulta } from './comunes';

/*
 * «Esta semana» y «Semana que viene» (kpiTwoBlocksHTML de la 4.9.4). Los
 * números los calcula el backend; con `responsable` solo cuentan sus ensayos.
 */
export function BloquesKpi({ responsable = null, interactivo = false }: { responsable?: string | null; interactivo?: boolean }) {
  const { semana, organizacion } = usePanel();
  const lunes = iso(semana);
  const datos = useConsulta(() => api.bloquesKpi(lunes, organizacion, responsable, interactivo), [lunes, organizacion, responsable, interactivo]);
  if (!datos) return <div className="kpi-blocks" />;
  return (
    <div className="kpi-blocks">
      <Bloque titulo="Esta semana" cw={semanaIso(semana)} k={datos.estaSemana} interactivo={interactivo} />
      <Bloque titulo="Semana que viene" cw={semanaIso(sumarDias(semana, 7))} k={datos.siguiente} interactivo={interactivo} />
    </div>
  );
}

function Bloque({ titulo, cw, k, interactivo }: { titulo: string; cw: number; k: BloqueKpi; interactivo: boolean }) {
  const aviso = <><Icono nombre="alert" /> {k.sug} ensayo(s) con sugerencia de la app</>;
  const sugerencias = interactivo && k.sugerencias?.length === k.sug ? k.sugerencias : undefined;
  return (
    <div className="kpi-block">
      <div className="kpi-block-h">{titulo} &middot; <span style={{ color: 'var(--turq2)' }}>CW{cw}</span></div>
      <div className="kpis">
        <div className="kpi"><div className="n">{k.benches}<span style={{ fontSize: 16, color: 'var(--muted)' }}>/{k.total}</span>{k.total > 0 && <progress aria-label="Bancos con carga" max={k.total} value={k.benches} />}</div><div className="l"><Icono nombre="equipment" /> Bancos con carga</div></div>
        <div className="kpi green"><div className="n">{k.accr}</div><div className="l"><Icono nombre="play" /> Corriendo / acumulando horas</div></div>
        <div className="kpi bad"><div className="n">{k.delayed}</div><div className="l"><Icono nombre="alert" /> En retraso (declarado)</div></div>
      </div>
      {k.sug > 0 && (sugerencias ? (
        <details className="kpi-pend kpi-sugerencias">
          <summary>{aviso}</summary>
          <ul>
            {sugerencias.map(({ banco, id, proyecto, tipo }) => (
              <li key={JSON.stringify([banco, id])}>
                <button type="button" className="btn ghost sm" onClick={() => abrirEnsayo(banco, id)}>
                  {banco} · {proyecto || 'Sin proyecto'} · {tipo || 'Sin tipo'}
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <div className="kpi-pend" title="La app ha detectado ensayos que quiza merezcan otra calificacion. Tu decides: abre el banco y pulsa la chincheta de la fila.">
          {aviso}
        </div>
      ))}
    </div>
  );
}
