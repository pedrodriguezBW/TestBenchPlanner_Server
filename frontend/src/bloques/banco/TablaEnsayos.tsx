import { Fragment, useLayoutEffect } from 'react';
import { Icono } from '../../componentes/Icono';
import { Dialogo } from '../../componentes/Dialogo';
import { useRef, useState, type MouseEvent as EventoRaton, type ReactNode } from 'react';
import type { AvisosHorario, FilaEnsayo } from '../../api/tipos';
import { usePreferencia } from '../../utilidades/preferencias';
import { COLUMNAS, ordenColumnas, type ContextoCelda } from './columnas';

/*
 * Tabla de prioridades de un banco. El orden de las filas es la prioridad: se
 * cambia arrastrando el asa ⠿ (si la fila arrastrada está seleccionada, se
 * mueven todas las seleccionadas). Las columnas se pueden reordenar y
 * redimensionar; esa preferencia se guarda solo en este navegador.
 */

const VERSION_COLUMNAS = 'v4.9.3c'; // misma versión que COLORDER_VER: si cambia, se restablece el orden

export interface AccionesFila {
  editar: (fila: FilaEnsayo, campo: string, valor: string | boolean | null) => void;
  comprometer: (fila: FilaEnsayo) => void;
  deshacerCompromiso: (fila: FilaEnsayo) => void;
  cerrar: (fila: FilaEnsayo) => void;
  borrar: (fila: FilaEnsayo) => void;
  declararEstado: (fila: FilaEnsayo, estado: string) => void;
  aplicarSugerencia: (fila: FilaEnsayo) => void;
  abrirBuscadorAprobaciones: (fila: FilaEnsayo) => void;
  abrirRecursos: (fila: FilaEnsayo) => void;
  raven?: (fila: FilaEnsayo) => ReactNode;
  soltar: (origen: string, destino: string) => void;
}

const grupos = [
  ['Priority & test', ['prio', 'type', 'responsible', 'project', 'comments', 'approvalId']],
  ['Readiness', ['weekend', 'inputs', 'avail']],
  ['Dates', ['confirmedStart', 'confirmedEnd', 'actualStart', 'trueEnd', 'start', 'end']],
  ['Progress & status', ['planned', 'progressActual', 'progPct', 'status', 'reason', 'lastUpdate']],
  ['Duration & factors', ['durMode', 'cycles', 'cycleVal', 'cycleUnit', 'durManual', 'manualUnit', 'cf', 'downtime']],
  ['Actions & resources', ['resources', 'setupHours', 'hv', 'productLine', 'actions']],
] as const;
const resumen = ['prio', 'project', 'type', 'responsible', 'inputs', 'start', 'end', 'progPct', 'status'];

// El detalle reutiliza los mismos controles, sin repetir las columnas de la fila.
const detalle = [
  ['Readiness', ['comments', 'approvalId', 'weekend', 'avail']],
  ['Dates', ['confirmedStart', 'confirmedEnd', 'actualStart', 'trueEnd']],
  ['Progress & status', ['planned', 'progressActual', 'lastUpdate', 'reason']],
  ['Resources & billing', ['resources', 'setupHours', 'hv', 'productLine']],
  ['Duration & factors', ['durMode', 'cycles', 'cycleVal', 'cycleUnit', 'durManual', 'manualUnit', 'cf', 'downtime']],
] as const;

function Campos({ contexto, acciones, completos }: { contexto: ContextoCelda; acciones: AccionesFila; completos: boolean }) {
  return <div className="record-grid">{(completos ? grupos : detalle).map(([titulo, claves]) => (
    <section key={titulo} data-group={claves[0]}>
      <h4>{titulo}</h4>
      <div className="record-fields">{claves.map(k =>
        k === 'actions' && contexto.soloLectura ? null :
        <div className={'record-field campo-' + k} key={k}>
          <div className="field-label">{COLUMNAS[k].cabecera}</div>
          {COLUMNAS[k].celda(contexto)}
          {k === 'actions' && acciones.raven?.(contexto.fila)}
        </div>)}</div>
    </section>
  ))}</div>;
}

export function TablaEnsayos({ ficha, setFicha, compacta, banco, filas, hoy, estadosAprobacion, seleccion, onSeleccion, acciones, soloLectura, porPiezas = null, avisosHorario }: {
  compacta: boolean;
  ficha: string | null;
  setFicha: (id: string | null) => void;
  banco: string;
  filas: FilaEnsayo[];
  hoy: string;
  estadosAprobacion: Record<string, string>;
  seleccion: Set<string>;
  onSeleccion: (s: Set<string>) => void;
  acciones: AccionesFila;
  soloLectura: boolean;
  /** El banco factura por piezas (columna Pieces); null = no se sabe. */
  porPiezas?: boolean | null;
  /** Ensayos con horario de Working Hours (aviso ⚠ en Weekend, D59). */
  avisosHorario?: AvisosHorario['ensayos'];
}) {
  const [prefs, setPrefs] = usePreferencia<{ version: string; orden: string[] | null; anchos: Record<string, number> }>(
    'tbp_columnas_v1', { version: VERSION_COLUMNAS, orden: null, anchos: {} });
  const [abiertas, setAbiertas] = useState<string[]>([]);
  const cabecera = useRef<HTMLTableSectionElement>(null);
  const pendiente = useRef<HTMLTableRowElement | null>(null);
  // El alto de las dos filas cambia con los anchos guardados y el zoom.
  useLayoutEffect(() => {
    const head = cabecera.current!;
    const panel = head.closest<HTMLElement>('.tbl-wrap')!;
    const medir = () => panel.style.scrollPaddingTop = (head.offsetHeight + 5) + 'px';
    const observer = new ResizeObserver(medir);
    medir();
    observer.observe(head);
    return () => { observer.disconnect(); panel.style.scrollPaddingTop = ''; };
  }, []);
  useLayoutEffect(() => {
    const fila = pendiente.current;
    if (!fila) return;
    const head = cabecera.current!;
    const panel = head.closest<HTMLElement>('.tbl-wrap')!;
    pendiente.current = null;
    const fin = fila.nextElementSibling?.getBoundingClientRect().bottom;
    if (fin !== undefined) {
      const espacio = fila.getBoundingClientRect().top - head.getBoundingClientRect().bottom;
      const falta = fin - panel.getBoundingClientRect().top - panel.clientHeight;
      panel.scrollTop += Math.min(espacio, Math.max(0, falta));
    }
  }, [abiertas]);
  useLayoutEffect(() => {
    const panel = cabecera.current?.closest('.tbl-wrap');
    if (panel) panel.scrollLeft = 0;
  }, [compacta]);
  const completas = ordenColumnas(prefs.version === VERSION_COLUMNAS && prefs.orden
    ? prefs.orden : grupos.flatMap(([, claves]) => [...claves]));
  const [ordenCompacto, guardarCompacto] = usePreferencia<string[]>('tbp_orden_compacto_v1', []);
  const compactas = [...new Set([...(Array.isArray(ordenCompacto) ? ordenCompacto : []), ...resumen])]
    .filter(k => resumen.includes(k));
  const orden = compacta ? compactas : completas.filter(k => !soloLectura || k !== 'actions');
  // Conservar el orden personalizado, incluso si una sección queda repartida en varios tramos.
  const tramos: { titulo: string; ancho: number }[] = [];
  for (const k of orden) {
    const titulo = grupos.find(([, claves]) => claves.some(c => c === k))?.[0] ?? 'Other';
    const ultimo = tramos[tramos.length - 1];
    if (ultimo?.titulo === titulo) ultimo.ancho++;
    else tramos.push({ titulo, ancho: 1 });
  }
  const anchos = prefs.version === VERSION_COLUMNAS ? prefs.anchos : {};
  const [columnaArrastrada, setColumnaArrastrada] = useState<string | null>(null);
  const [columnaDestino, setColumnaDestino] = useState<string | null>(null);
  const [filaDestino, setFilaDestino] = useState<string | null>(null);
  const filaArrastrada = useRef<string | null>(null);

  const guardarPrefs = (cambio: Partial<typeof prefs>) => setPrefs({ version: VERSION_COLUMNAS, orden: completas, anchos, ...cambio });

  const moverColumna = (desde: string, hasta: string) => {
    const destino = orden.indexOf(hasta);
    if (desde === hasta || destino < 0 || !orden.includes(desde)) return;
    const nuevo = orden.filter(k => k !== desde);
    nuevo.splice(destino, 0, desde);
    if (compacta) guardarCompacto(nuevo);
    else {
      // Mantener en su posición las columnas ocultas por permisos.
      let i = 0;
      guardarPrefs({ orden: completas.map(k => orden.includes(k) ? nuevo[i++] : k) });
    }
  };

  const empezarRedimension = (clave: string, e: EventoRaton) => {
    e.preventDefault();
    e.stopPropagation();
    const th = (e.target as HTMLElement).closest('th') as HTMLElement;
    const inicioX = e.clientX, inicioAncho = th.getBoundingClientRect().width;
    let ancho = inicioAncho;
    const mover = (ev: MouseEvent) => {
      ancho = Math.max(40, Math.round(inicioAncho + ev.clientX - inicioX));
      th.style.minWidth = `${ancho}px`;
    };
    const soltar = () => {
      document.removeEventListener('pointermove', mover);
      document.removeEventListener('pointerup', soltar);
      guardarPrefs({ anchos: { ...anchos, [clave]: ancho } });
    };
    document.addEventListener('pointermove', mover);
    document.addEventListener('pointerup', soltar);
  };

  const quitarAncho = (clave: string) => {
    const nuevos = { ...anchos };
    delete nuevos[clave];
    guardarPrefs({ anchos: nuevos });
  };

  const todasSeleccionadas = filas.length > 0 && filas.every((f) => seleccion.has(f.id));

  return (
    <table className={compacta ? "work compacta" : "work"}>
      <thead ref={cabecera}>
        <tr className="queue-groups">
          <th className="selcol" />
          {compacta && <th>{!soloLectura ? 'Actions' : 'Details'}</th>}
          {tramos.map((t, i) => <th key={i} colSpan={t.ancho}>{t.titulo}</th>)}
          {!compacta && <th>Details</th>}
        </tr>
        <tr>
          <th className="selcol">
            <input type="checkbox" id="selall" title="Select all" checked={todasSeleccionadas}
              onChange={(e) => onSeleccion(e.target.checked ? new Set(filas.map((f) => f.id)) : new Set())} />
          </th>
          {compacta && <th>{!soloLectura ? 'Test controls & details' : 'Details'}</th>}
          {orden.map((clave) => {
            const c = COLUMNAS[clave];
            const ancho = anchos[clave];
            return (
              <th key={clave} data-col={clave}
                className={['colh', c.clase, columnaArrastrada === clave && 'coldrag', columnaDestino === clave && 'colover'].filter(Boolean).join(' ')}
                style={ancho ? { minWidth: ancho } : undefined}
                onDragOver={(e) => { if (columnaArrastrada) { e.preventDefault(); setColumnaDestino(clave); } }}
                onDragLeave={() => setColumnaDestino(null)}
                onDrop={(e) => { e.preventDefault(); if (columnaArrastrada) moverColumna(columnaArrastrada, clave); setColumnaArrastrada(null); setColumnaDestino(null); }}>
                <span className="colh-lbl" draggable tabIndex={0} title="Drag to reorder column or use Alt + Left / Right"
                  onKeyDown={e => {
                    if (!e.altKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
                    e.preventDefault();
                    const vecino = orden[orden.indexOf(clave) + (e.key === 'ArrowLeft' ? -1 : 1)];
                    if (vecino) moverColumna(clave, vecino);
                  }}
                  onDragStart={(e) => { e.dataTransfer.setData('text/x-columna', clave); setColumnaArrastrada(clave); }}
                  onDragEnd={() => { setColumnaArrastrada(null); setColumnaDestino(null); }}>{c.cabecera}</span>
                <span className="colrz" title="Drag to resize (double-click to reset)"
                  onPointerDown={(e) => empezarRedimension(clave, e)} onDoubleClick={() => quitarAncho(clave)} />
              </th>
            );
          })}
          {!compacta && <th>Details</th>}
        </tr>
      </thead>
      <tbody id="tb">
        {!filas.length && (
          <tr><td colSpan={orden.length + 2}><div className="empty">No active tests &mdash; click "Add test".</div></td></tr>
        )}
        {filas.map((fila, indice) => {
          const c = fila.calculo;
          const bloqueada = !c.tipoEspecial && (fila.datos.inputs === false || !fila.datos.approvalId);
          const clases = [
            bloqueada && 'blocked',
            (c.estado === 'running' || c.estado === 'confirmed') && 'conf',
            c.estado === 'delayed' && 'delayed',
            seleccion.has(fila.id) && 'sel',
            filaDestino === fila.id && 'dragover',
            fila.optimista && 'guardando-fila',
          ].filter(Boolean).join(' ');
          const contexto: ContextoCelda = {
            banco, fila, indice, hoy, estadosAprobacion, soloLectura, porPiezas, avisoHorario: avisosHorario?.[fila.id],
            editar: (campo, valor) => acciones.editar(fila, campo, valor),
            comprometer: () => acciones.comprometer(fila),
            deshacerCompromiso: () => acciones.deshacerCompromiso(fila),
            cerrar: () => acciones.cerrar(fila),
            borrar: () => acciones.borrar(fila),
            declararEstado: (estado) => acciones.declararEstado(fila, estado),
            aplicarSugerencia: () => acciones.aplicarSugerencia(fila),
            abrirBuscadorAprobaciones: () => acciones.abrirBuscadorAprobaciones(fila),
            abrirRecursos: () => acciones.abrirRecursos(fila),
          };
          const abierta = abiertas.includes(fila.id);
          const controles = (
            <td className="record-actions">
              <div className="record-buttons">
                {compacta && !soloLectura && <span className="row-tools no-print" role="group" aria-label="Test actions">
                  {COLUMNAS.actions.celda(contexto)}
                  {acciones.raven?.(fila)}
                </span>}
                {compacta && <button className="btn ghost sm" aria-label="Additional fields" title={abierta ? 'Hide additional fields' : 'Show additional fields'} aria-expanded={abierta}
                  onClick={e => {
                    pendiente.current = abierta ? null : e.currentTarget.closest('tr');
                    setAbiertas(abierta ? abiertas.filter(id => id !== fila.id) : [...abiertas, fila.id]);
                  }}>
                  <Icono nombre={abierta ? 'collapse' : 'expand'} />
                </button>}
                <button className="btn ghost sm" aria-label="Test record" title="Open full test record" onClick={() => setFicha(fila.id)}><Icono nombre="record" /></button>
              </div>
            </td>
          );
          return (
            <Fragment key={fila.id}>
            <tr data-id={fila.id} data-estado={c.estado} className={clases}
              title={fila.optimista ? 'Guardando en SharePoint…' : undefined}
              onDragOver={(e) => { if (filaArrastrada.current) { e.preventDefault(); setFilaDestino(fila.id); } }}
              onDragLeave={() => setFilaDestino(null)}
              onDrop={(e) => {
                e.preventDefault();
                setFilaDestino(null);
                const origen = filaArrastrada.current;
                filaArrastrada.current = null;
                if (origen) acciones.soltar(origen, fila.id);
              }}>
              <td className="selcol">
                <input type="checkbox" className="rowsel" checked={seleccion.has(fila.id)} onChange={(e) => {
                  const nueva = new Set(seleccion);
                  if (e.target.checked) nueva.add(fila.id); else nueva.delete(fila.id);
                  onSeleccion(nueva);
                }} />
              </td>
              {compacta && controles}
              {orden.map((clave) => {
                const col = COLUMNAS[clave];
                const esPrioridad = clave === 'prio';
                return (
                  <td key={clave} data-col={clave} className={[esPrioridad ? 'prio' : col.clase, ['start', 'end', 'planned', 'progPct', 'confirmedStart', 'confirmedEnd'].includes(clave) && 'calc',
                    clave === 'reason' && c.estado !== 'delayed' && 'shaded'].filter(Boolean).join(' ')}
                    data-drag={esPrioridad && !soloLectura ? '1' : undefined} draggable={(esPrioridad && !soloLectura) || undefined}
                    title={esPrioridad ? 'Drag to reorder row' : undefined}
                    onDragStart={esPrioridad && !soloLectura ? (e) => { filaArrastrada.current = fila.id; e.dataTransfer.setData('text/plain', fila.id); } : undefined}
                    onDragEnd={esPrioridad && !soloLectura ? () => setFilaDestino(null) : undefined}>
                    {col.celda(contexto)}
                    {clave === 'actions' && acciones.raven?.(fila)}
                  </td>
                );
              })}
              {!compacta && controles}
            </tr>
            {compacta && abierta && <tr className="test-detail"><td colSpan={orden.length + 2}>
              <div className="detail-content">
                <Campos contexto={contexto} acciones={acciones} completos={false} />
              </div>
            </td></tr>}
            {ficha === fila.id && <tr className="record-host"><td colSpan={orden.length + 2}>
              <Dialogo abierto ancho="xwide" onCerrar={() => setFicha(null)}>
                <div className="queue-head">
                  <h3>Test record · {banco} · P{indice + 1}</h3>
                  <button className="btn ghost" onClick={() => setFicha(null)}>Close <Icono nombre="x" /></button>
                </div>
                {!soloLectura && <p className="hint">Changes are saved as you edit.</p>}
                <Campos contexto={contexto} acciones={acciones} completos />
              </Dialogo>
            </td></tr>}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
