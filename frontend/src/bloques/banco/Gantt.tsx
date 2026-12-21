import { BarraBanco, CalendarioBanco, EtiquetaBanco, LeyendaBanco } from './CalendarioBanco';
import { Icono } from '../../componentes/Icono';
import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { FilaEnsayo, Vista } from '../../api/tipos';
import { dia, diasEntre, esFinDeSemana, fmt, iso, lunesDe, semanaIso, sumarDias } from '../../utilidades/fechas';
import { usePreferencia } from '../../utilidades/preferencias';
import { FilaDias, TramadoDescanso } from '../../utilidades/diasGantt';
import { exportarGanttExcel, matrizGantt } from '../exportaciones/descargas';
import { fijarCabeceras } from '../panel/GanttGeneral';
import { BarraHorizontalFlotante, useCabeceraFlotante } from '../panel/desplazamientoGantt';
import { colorEstadoCss, etiquetaEstado } from '../../utilidades/textos';

/*
 * Gantt diario de un banco (ganttHTML de la 4.9.4): una barra por ensayo
 * activo con fechas, con el mismo estilo que la semana y el año, los círculos del
 * compromiso, fines de semana y festivos sombreados y la línea de HOY.
 * Herramientas: zoom (−, +, 100 %) y foco por proyecto.
 */

const ANCHO_DIA_POR_DEFECTO = 30;
const LW = 220; // Misma columna de etiquetas que en semana y año.

export function Gantt({ abrirFicha, banco, filas, vista, proyectos }: { abrirFicha: (id: string) => void; banco: string; filas: FilaEnsayo[]; vista: Vista; proyectos: string[] }) {
  const [detalle, mostrarDetalle] = useState(false);
  const [anchoDia, setAnchoDia] = usePreferencia<number>('bw_bench_gw', ANCHO_DIA_POR_DEFECTO);
  const [foco, setFoco] = usePreferencia<string>('tbp_gantt_foco', '');
  const caja = useRef<HTMLDivElement>(null);
  const W = anchoDia;
  const hoy = dia(vista.hoy)!;
  const festivos = useMemo(() => new Set(vista.calendario.festivos.map((f) => f.fecha)), [vista.calendario.festivos]);

  const conFechas = filas.filter((f) => f.calculo.inicio && f.calculo.fin);
  const rango = useMemo(() => {
    if (!conFechas.length) return null;
    let min = dia(conFechas[0].calculo.inicio)!, max = dia(conFechas[0].calculo.fin)!;
    conFechas.forEach((f) => {
      const s = dia(f.calculo.inicio)!, e = dia(f.calculo.fin)!;
      if (s < min) min = s;
      if (e > max) max = e;
    });
    min = lunesDe(min);
    max = sumarDias(max, 2);
    const n = diasEntre(min, max) + 1;
    return { min, n, dias: Array.from({ length: n }, (_, i) => sumarDias(min, i)) };
  }, [conFechas]);

  // Al abrir, centrar el día de hoy (scrollGantt).
  useEffect(() => {
    if (!caja.current || !rango) return;
    caja.current.scrollLeft = Math.max(0, LW + diasEntre(rango.min, hoy) * W - caja.current.clientWidth / 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rango?.min.getTime(), W, detalle]);

  // Cabeceras (meses, CW, días) fijas al hacer scroll vertical, como en la 4.9.4.
  useLayoutEffect(() => fijarCabeceras(caja.current));
  // H9: altura libre (sin scroll vertical propio); la cabecera acompaña al scroll de la página.
  useCabeceraFlotante(caja);

  const zoom = (direccion: number) => {
    const paso = Math.max(2, Math.round(W * 0.2));
    setAnchoDia(Math.max(6, Math.min(90, W + direccion * paso)));
  };

  const barra = (
    <div className="g-toolbar no-print">
      <button className="btn ghost sm" aria-pressed={detalle} onClick={() => mostrarDetalle(!detalle)}>
        <Icono nombre="calendar" /> {detalle ? 'Week / year' : 'Full schedule'}
      </button>
      {detalle && <><span>Zoom:</span>
      <button className="zbtn" onClick={() => zoom(-1)} title="Alejar">&#8722;</button>
      <span className="zlvl">{Math.round((W / ANCHO_DIA_POR_DEFECTO) * 100)}%</span>
      <button className="zbtn" onClick={() => zoom(1)} title="Acercar">&#43;</button>
      <button className="zbtn" onClick={() => setAnchoDia(ANCHO_DIA_POR_DEFECTO)} title="Restablecer zoom" style={{ fontSize: 11 }}>100%</button></>}
      <select className="g-focsel" value={foco} onChange={(e) => setFoco(e.target.value)}
        title="Resalta un proyecto y atenúa el resto (vista para cliente)">
        <option value="">Focus proyecto: (todos)</option>
        {proyectos.map((p) => <option key={p} value={p}>{p.length > 46 ? p.slice(0, 46) + '…' : p}</option>)}
      </select>
      <button className="xbtn" onClick={() => void exportarGanttExcel(matrizGantt(vista, { tipo: 'banco', banco, filas }, foco))} title="Exportar este Gantt a un Excel editable"><Icono nombre="chart" /> Excel</button>
      <span className="hint" style={{ margin: '0 0 0 8px' }}>
        Elige un proyecto para resaltarlo (el resto se aten&uacute;a).
      </span>
      {detalle && <LeyendaBanco />}
    </div>
  );

  if (!rango) {
    // Como en la 4.9.4: sin ensayos con fechas no hay Gantt ni barra de herramientas.
    return <div className="empty">No scheduled tests. Add a duration to see the Gantt.</div>;
  }

  if (!detalle) return <>{barra}<CalendarioBanco filas={filas} hoy={hoy} foco={foco} abrirFicha={abrirFicha} festivos={festivos} /></>;
  const { min, n, dias } = rango;
  const esFestivo = (d: Date) => festivos.has(iso(d));

  const meses: { etiqueta: string; dias: number }[] = [];
  for (let i = 0; i < n;) {
    const m = dias[i].getMonth();
    let sp = 0;
    while (i + sp < n && dias[i + sp].getMonth() === m) sp++;
    meses.push({ etiqueta: dias[i].toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }), dias: sp });
    i += sp;
  }
  const semanas: { cw: number; dias: number }[] = [];
  for (let i = 0; i < n; i += 7) semanas.push({ cw: semanaIso(dias[i]), dias: Math.min(7, n - i) });

  const celdas = dias.map((d) => (
    <div key={d.getTime()} className={`g-cell ${esFinDeSemana(d) ? 'we' : ''} ${esFestivo(d) ? 'hol' : ''}`} style={{ width: W, minWidth: W }} />
  ));

  return (
    <>
      {barra}
      <div className="gantt gantt-banco gm-alto-libre" id="ganttbox" ref={caja} style={{ ['--lw' as string]: `${LW}px`, position: 'relative' }}>
        <div style={{ width: LW + n * W, position: 'relative' }}>
          <div className="g-months"><div className="g-label">Test / Responsible</div>{meses.map((m, i) => <div key={i} className="g-month" style={{ width: m.dias * W, minWidth: m.dias * W }}>{m.etiqueta}</div>)}</div>
          <div className="g-months"><div className="g-label" />{semanas.map((s, i) => <div key={i} className="g-month" style={{ width: s.dias * W, minWidth: s.dias * W }}>CW{s.cw}</div>)}</div>
          {/* Días solo a partir de cierto zoom (como en el Dashboard); si no, meses y CW. */}
          <FilaDias dias={dias} W={W} hoy={hoy} festivo={esFestivo} />
          {conFechas.map((f, i) => {
            const c = f.calculo;
            const inicio = dia(c.inicio)!, fin = dia(c.fin)!;
            const desplazamiento = diasEntre(min, inicio), largo = diasEntre(inicio, fin) + 1;
            const especial = c.tipoEspecial;
            const color = colorEstadoCss(c.estado);
            const comprometido = !!f.datos.confirmedStart && !especial;
            const pct = Math.round(c.fraccionAvance * 100);
            const atenuada = !!foco && f.datos.project !== foco;
            const resaltada = !!foco && f.datos.project === foco;
            const titulo = `${f.datos.project || ''} · ${especial ? `${f.datos.type} (bench blocked)` : etiquetaEstado(c.estado)} \u00b7 ${f.datos.type ?? ''} \u00b7 ${fmt(c.inicio)}\u2192${fmt(c.fin)}`
              + (especial ? '' : ` \u00b7 ${pct}%${comprometido ? ` \u00b7 confirmed ${fmt(f.datos.confirmedStart)}\u2192${f.datos.confirmedEnd ? fmt(f.datos.confirmedEnd) : '?'}` : ''}`);
            const texto = [f.datos.project, f.datos.type, f.datos.comments].filter(Boolean).join(' \u00b7 ') + (comprometido ? ` \u00b7 ${pct}%` : '');
            return (
              <div key={f.id} className="g-row">
                <EtiquetaBanco fila={f} indice={i} abrirFicha={abrirFicha} completa />
                <div className="g-track" style={{ width: n * W }}>
                  {celdas}
                  <BarraBanco fila={f} abrirFicha={abrirFicha} texto={texto} titulo={titulo}
                    izquierda={desplazamiento * W} ancho={Math.max(largo * W - 4, 20)} relleno={c.fraccionAvance * 100}
                    clase={`g-bar${atenuada ? ' g-dim' : ''}${resaltada ? ' g-foc' : ''}`}>
                    <TramadoDescanso desde={inicio} hasta={fin} festivos={festivos} escala={W} />
                  </BarraBanco>
                  {comprometido && <Circulo min={min} fecha={f.datos.confirmedStart!} W={W} color={color} clase="s" titulo="Confirmed start" />}
                  {comprometido && f.datos.confirmedEnd && <Circulo min={min} fecha={f.datos.confirmedEnd} W={W} color={color} clase="e" titulo="Confirmed end" />}
                </div>
              </div>
            );
          })}
          {/* positionTodayLine: al principio del día de hoy */}
          <div className="g-todayline" style={{ left: LW + diasEntre(min, hoy) * W }} />
        </div>
      </div>
      <BarraHorizontalFlotante caja={caja} />
    </>
  );
}

function Circulo({ min, fecha, W, color, clase, titulo }: { min: Date; fecha: string; W: number; color: string; clase: string; titulo: string }) {
  const d = dia(fecha);
  if (!d) return null;
  return <div className={`g-circ ${clase}`} style={{ left: diasEntre(min, d) * W + W / 2, borderColor: color }} title={`${titulo} ${fmt(d)}`} />;
}
