import { TramadoDescanso } from '../../utilidades/diasGantt';
import { useState } from 'react';
import type { EstadoEnsayo, FilaEnsayo } from '../../api/tipos';
import { Icono } from '../../componentes/Icono';
import { dia, diasEntre, fmt, iso, lunesDe, semanaIso, sumarDias } from '../../utilidades/fechas';
import { etiquetaEstado } from '../../utilidades/textos';
import { colorProyecto } from '../exportaciones/descargas';

const iconos = { queued: 'clock', confirmed: 'check', running: 'play', delayed: 'alert', completed: 'check', special: 'tools' } as const;

export function Estado({ estado }: { estado: EstadoEnsayo }) {
  return <span className={'estado ' + estado}><Icono nombre={iconos[estado]} /> {etiquetaEstado(estado)}</span>;
}

/** Proyección semanal o anual de los intervalos calculados por el servidor. */
export function CalendarioBanco({ filas, hoy, foco, abrirFicha, festivos }: {
  filas: FilaEnsayo[]; hoy: Date; foco: string; abrirFicha: (id: string) => void; festivos: Set<string>;
}) {
  const [fecha, cambiar] = useState<Date | null>(null);
  const [anual, anioCompleto] = useState(false);
  const lunes = lunesDe(fecha ?? hoy);
  const anio = (fecha ?? hoy).getFullYear();
  const inicio = anual ? new Date(anio, 0, 1) : lunes;
  const limite = anual ? new Date(anio + 1, 0, 1) : sumarDias(lunes, 7);
  const mover = (n: number) => cambiar(anual ? new Date(anio + n, 0, 1) : sumarDias(lunes, n * 7));
  const columnas = Array.from({ length: anual ? 12 : 7 }, (_, i) => anual ? new Date(anio, i, 1) : sumarDias(lunes, i));
  const posicion = (d: Date) => {
    if (!anual) return diasEntre(inicio, d) * 100 / 7;
    const mes = d.getMonth();
    return ((d.getFullYear() - anio) * 12 + mes + (d.getDate() - 1) / new Date(anio, mes + 1, 0).getDate()) * 100 / 12;
  };
  const hoyEnRango = hoy >= inicio && hoy < limite;
  return <>
    <div className="calendar-tools">
      <strong>{anual ? anio : `CW${semanaIso(lunes)} · ${fmt(inicio)} – ${fmt(sumarDias(lunes, 6))}`}</strong>
      <LeyendaBanco />
      <button className="btn ghost sm" aria-label="Previous period" onClick={() => mover(-1)}><Icono nombre="left" /></button>
      <button className="btn ghost sm" onClick={() => cambiar(null)}>Today</button>
      <button className="btn ghost sm" aria-label="Next period" onClick={() => mover(1)}><Icono nombre="right" /></button>
      <button className="btn ghost sm" onClick={() => anioCompleto(!anual)}><Icono nombre="calendar" />{anual ? 'Week' : 'Full year'}</button>
    </div>
    <div className="calendar-scroll">
      <div className="bench-time">
        <b>Test / Responsible</b>
        <div className="periods">{columnas.map(d => <div key={iso(d)} className={!anual && iso(d) === iso(hoy) ? 'today' : ''}>
          {d.toLocaleDateString('en-GB', anual ? { month: 'short' } : { weekday: 'short', day: '2-digit', month: '2-digit' })}
        </div>)}</div>
        {filas.map((f, i) => {
          const { inicio: de, fin: a, fraccionAvance } = f.calculo;
          const desde = dia(de), hasta = dia(a);
          const x = desde ? posicion(desde) : 0;
          const fin = hasta ? posicion(sumarDias(hasta, 1)) : 0;
          const proyecto = f.datos.project || '';
          const etiqueta = proyecto || f.datos.type || 'P' + (i + 1);
          const progreso = x + (fin - x) * fraccionAvance;
          const izquierda = Math.max(0, x);
          const ancho = Math.min(100, fin) - izquierda;
          const relleno = ancho > 0 ? Math.max(0, Math.min(100, (progreso - izquierda) * 100 / ancho)) : 0;
          return <div key={f.id} className={'bench-line' + (foco && proyecto !== foco ? ' dim' : '')}>
            <EtiquetaBanco fila={f} indice={i} abrirFicha={abrirFicha} />
            <div className="periods">
              {columnas.map(d => <div key={iso(d)} className={!anual && festivos.has(iso(d)) ? 'holiday' : ''} />)}
              {hoyEnRango && <i className="today-mark" style={{ left: posicion(hoy) + '%' }} />}
              {desde && hasta && fin > 0 && x < 100 && <BarraBanco fila={f} izquierda={izquierda + '%'} ancho={ancho + '%'} relleno={relleno}
                texto={etiqueta} abrirFicha={abrirFicha}>
                <TramadoDescanso desde={desde < inicio ? inicio : desde} hasta={hasta >= limite ? sumarDias(limite, -1) : hasta}
                  festivos={festivos} escala={d => (posicion(d) - izquierda) * 100 / ancho} />
              </BarraBanco>}
            </div>
          </div>;
        })}
      </div>
    </div>
  </>;
}


export function LeyendaBanco() {
  return <div className="state-key">{(['queued', 'confirmed', 'running', 'delayed'] as const).map(e => <Estado estado={e} key={e} />)}</div>;
}

type AccesoEnsayo = { fila: FilaEnsayo; abrirFicha: (id: string) => void };

export function EtiquetaBanco({ fila, indice, abrirFicha, completa = false }: AccesoEnsayo & { indice: number; completa?: boolean }) {
  const d = fila.datos;
  const nombre = d.project || d.type || 'P' + (indice + 1);
  const linea = [d.type, d.resp, completa && d.comments].filter(Boolean).join(' · ');
  return <button className={'test-label' + (completa ? ' g-label gl2' : '')} onClick={() => abrirFicha(fila.id)}
    title={['P' + (indice + 1), nombre, linea].filter(Boolean).join(' · ')}>
    <b><Icono nombre={iconos[fila.calculo.estado]} /> {completa && 'P' + (indice + 1) + ' · '}{nombre}</b>
    <small>{linea}</small>
  </button>;
}

export function BarraBanco({ fila, abrirFicha, izquierda, ancho, relleno, texto, titulo, children, clase = '' }: AccesoEnsayo & {
  children: React.ReactNode; izquierda: string | number; ancho: string | number; relleno: number; texto: string; titulo?: string; clase?: string;
}) {
  const { estado, inicio, fin, fraccionAvance, tipoEspecial } = fila.calculo;
  const proyecto = fila.datos.project || '';
  const ayuda = titulo ?? `${texto} · ${etiquetaEstado(estado)} · ${fmt(inicio)} – ${fmt(fin)} · ${Math.round(fraccionAvance * 100)}%`;
  return <button className={`interval ${tipoEspecial ? 'special' : estado} ${clase}`} data-proj={proyecto}
    title={ayuda} aria-label={ayuda} onClick={() => abrirFicha(fila.id)}
    style={{ left: izquierda, width: ancho,
      backgroundColor: tipoEspecial ? undefined : `color-mix(in srgb, ${colorProyecto(proyecto)} 36%, var(--surface))` }}>
    {!fila.datos.weekend && children}
    <span style={{ width: relleno + '%' }} />
    <Icono nombre={iconos[estado]} /> {texto}
  </button>;
}
