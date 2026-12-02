import { Fragment, useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { api } from '../../api/cliente';
import type { CalendarioAnual, CambiosCalendarioAnual, FestivoCalendario } from '../../api/tipos';
import { usePlanificador } from '../../estado/Planificador';
import '../../estilos/calendario.css';

const MESES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const DIAS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dos = (n: number) => String(n).padStart(2, '0');
const isoAnio = (anio: number) => String(anio).padStart(4, '0');
const isoMes = (anio: number, mes: number) => `${isoAnio(anio)}-${dos(mes + 1)}`;
const mensaje = (error: unknown) => error instanceof Error ? error.message : String(error);

function fechaUtc(anio: number, mes: number, dia: number) {
  const fecha = new Date(0);
  fecha.setUTCFullYear(anio, mes, dia);
  return fecha;
}

function MesCalendario({ anio, mes, festivos, hoy, compacto, abrir, seleccion, seleccionar, editor }: {
  anio: number; mes: number; festivos: FestivoCalendario[]; hoy?: string; compacto: boolean; abrir: () => void;
  seleccion: string | null; seleccionar: (fecha: string, mes: number) => void; editor: ReactNode;
}) {
  const inicio = (fechaUtc(anio, mes, 1).getUTCDay() + 6) % 7;
  const dias = fechaUtc(anio, mes + 1, 0).getUTCDate();
  const esFestivo = new Map(festivos.map((f) => [f.fecha, f]));
  return (
    <section className={`holiday-month${compacto ? ' holiday-month--mini' : ''}`} aria-label={`${MESES[mes]} ${anio}`}>
      {compacto && <button type="button" className="holiday-month-link" onClick={abrir}>
        <span>{MESES[mes]}</span><span className="holiday-count" aria-label={`${festivos.length} holidays`}>{festivos.length}</span>
      </button>}
      <div className="holiday-days">
        {DIAS.map((d) => <span className="holiday-weekday" key={d} title={d}>{compacto ? d[0] : d}</span>)}
        {Array.from({ length: Math.ceil((inicio + dias) / 7) }, (_, semana) => {
          let contieneSeleccion = false;
          const celdas = DIAS.map((_, columna) => {
            const dia = semana * 7 + columna - inicio + 1;
            if (dia < 1 || dia > dias) return <span key={dia} className="holiday-blank" aria-hidden="true" />;
            const fecha = `${isoMes(anio, mes)}-${dos(dia)}`;
            const festivo = esFestivo.get(fecha);
            const seleccionado = fecha === seleccion;
            contieneSeleccion ||= seleccionado;
            return <DiaCalendario key={fecha} fecha={fecha} dia={dia} nombre={festivo ? festivo.nombre || 'Holiday' : null}
              compacto={compacto} columna={columna} esHoy={fecha === hoy} seleccionado={seleccionado}
              seleccionar={() => seleccionar(fecha, mes)} />;
          });
          return <Fragment key={semana}>{celdas}{contieneSeleccion && editor}</Fragment>;
        })}
      </div>
    </section>
  );
}

function DiaCalendario({ fecha, dia, nombre, compacto, columna, esHoy, seleccionado, seleccionar }: {
  fecha: string; dia: number; nombre: string | null; compacto: boolean; columna: number;
  esHoy: boolean; seleccionado: boolean; seleccionar: () => void;
}) {
  const [ocultarAyuda, setOcultarAyuda] = useState(false);
  return <div className="holiday-cell" data-weekday={columna} onMouseLeave={() => setOcultarAyuda(false)}>
    <button type="button" className={`holiday-day${nombre ? ' is-holiday' : ''}${columna > 4 ? ' is-weekend' : ''}`}
      aria-label={fecha} aria-current={esHoy ? 'date' : undefined} aria-pressed={seleccionado}
      aria-controls={seleccionado ? 'holiday-selected-day' : undefined}
      aria-describedby={nombre ? `holiday-tip-${fecha}` : undefined}
      onClick={seleccionar} onBlur={() => setOcultarAyuda(false)}
      onKeyDown={(e) => { if (e.key === 'Escape' && nombre) setOcultarAyuda(true); }}>
      <time dateTime={fecha}>{dia}</time>
      {nombre && !compacto && <span className="holiday-day-name" aria-hidden="true">{nombre}</span>}
    </button>
    {nombre && <span className="holiday-tooltip" id={`holiday-tip-${fecha}`} role="tooltip" hidden={ocultarAyuda}>{nombre}</span>}
  </div>;
}

export function VistaCalendario() {
  const { vista, sesion, soloLectura, recargar } = usePlanificador();
  const [modo, setModo] = useState<'year' | 'month'>('year');
  const [anioElegido, elegirAnio] = useState<number | null>(null);
  const [mes, elegirMes] = useState(() => vista?.hoy ? Number(vista.hoy.slice(5, 7)) - 1 : new Date().getMonth());
  const [carga, setCarga] = useState<{ solicitud: number | null; datos: CalendarioAnual } | null>(null);
  const [borradores, setBorradores] = useState<Record<number, CambiosCalendarioAnual>>({});
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [nombreDia, setNombreDia] = useState<string | null>(null);
  const inputNombre = useRef<HTMLInputElement>(null);
  const [anioEntrada, setAnioEntrada] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [errorCarga, setErrorCarga] = useState('');
  const [error, setError] = useState('');
  const [estado, setEstado] = useState('');
  const [reintento, setReintento] = useState(0);

  useEffect(() => {
    let vigente = true;
    api.calendarioAnual(anioElegido ?? undefined).then((datos) => {
      if (vigente) setCarga({ solicitud: anioElegido, datos });
    }).catch((e: unknown) => { if (vigente) setErrorCarga(mensaje(e)); });
    return () => { vigente = false; };
  }, [anioElegido, reintento]);

  const datos = carga?.solicitud === anioElegido ? carga.datos : null;
  const anio = datos?.anio ?? anioElegido ?? carga?.datos.anio;
  const puedeEditar = sesion?.esAdmin === true && !soloLectura;
  const borrador = anio === undefined || !puedeEditar ? undefined : borradores[anio];
  const festivos = borrador?.festivos ?? datos?.festivos ?? [];
  const saltar = borrador?.saltarFestivos ?? datos?.saltarFestivos ?? true;
  const bloqueado = !datos || !puedeEditar || ocupado;
  const festivoSeleccionado = festivos.find((f) => f.fecha === seleccion);
  const nombreVisible = festivoSeleccionado ? festivoSeleccionado.nombre || 'Holiday' : '';
  const cargaPendiente = !datos && !errorCarga;
  const cambios = !!datos && (borrador?.festivos !== undefined || !!borrador?.activar || saltar !== datos.saltarFestivos);
  const enAgenda = modo === 'year' || !datos ? festivos : festivos.filter((f) => f.fecha.startsWith(`${isoMes(datos.anio, mes)}-`));

  const navegar = (destino: number, nuevoMes = mes) => {
    if (ocupado || !Number.isInteger(destino) || destino < 1 || destino > 9999) return;
    if (destino !== anio) {
      setErrorCarga('');
      elegirAnio(destino);
    }
    elegirMes(nuevoMes);
    if (!seleccion?.startsWith(`${isoMes(destino, nuevoMes)}-`)) { setSeleccion(null); setNombreDia(null); }
    setAnioEntrada(null); setError(''); setEstado('');
  };
  const avanzar = (paso: number) => {
    if (anio === undefined) return;
    if (modo === 'year') navegar(anio + paso);
    else navegar(anio + Math.floor((mes + paso) / 12), (mes + paso + 12) % 12);
  };
  const editar = (delta: CambiosCalendarioAnual) => {
    if (!datos || !puedeEditar) return;
    setBorradores((prev) => {
      const siguiente = { ...prev[datos.anio], ...delta };
      if (delta.festivos?.length === datos.festivos.length && delta.festivos.every((f, i) =>
        f.fecha === datos.festivos[i].fecha && f.nombre === datos.festivos[i].nombre)) delete siguiente.festivos;
      return { ...prev, [datos.anio]: siguiente };
    });
    setError(''); setEstado('');
  };
  const descartar = (a: number) => setBorradores((prev) => {
    const resto = { ...prev };
    delete resto[a];
    return resto;
  });
  const seleccionar = (fecha: string, m: number) => {
    elegirMes(m);
    if (fecha !== seleccion) { setSeleccion(fecha); setNombreDia(null); }
  };
  const guardarDia = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!seleccion || bloqueado) return;
    const nombre = (nombreDia ?? nombreVisible).trim() || 'Custom';
    if (festivoSeleccionado && nombre === nombreVisible) return;
    editar({ festivos: [...festivos.filter((f) => f.fecha !== seleccion), { fecha: seleccion, nombre }]
      .sort((a, b) => a.fecha.localeCompare(b.fecha)) });
    setNombreDia(null);
    inputNombre.current?.focus();
  };
  const quitarDia = () => {
    if (bloqueado || !festivoSeleccionado) return;
    editar({ festivos: festivos.filter((f) => f.fecha !== festivoSeleccionado.fecha) });
    setNombreDia(null);
    inputNombre.current?.focus();
  };
  const regenerar = async () => {
    if (!datos || bloqueado) return;
    setOcupado(true); setError(''); setEstado('');
    try {
      editar({ festivos: await api.previsualizarFestivosVigo(datos.anio) });
      setNombreDia(null);
      setEstado(`Vigo preview replaces the ${datos.anio} list only when you apply it. Check dates before applying.`);
    } catch (e) { setError(mensaje(e)); }
    finally { setOcupado(false); }
  };
  const aplicar = async () => {
    if (!datos || bloqueado || !cambios) return;
    setOcupado(true); setError(''); setEstado('');
    let nuevo: CalendarioAnual;
    try {
      nuevo = await api.aplicarCalendarioAnual(datos.anio, {
        festivos: borrador?.festivos, activar: borrador?.activar || undefined,
        saltarFestivos: saltar !== datos.saltarFestivos ? saltar : undefined,
      });
      setCarga({ solicitud: anioElegido, datos: nuevo });
      descartar(datos.anio);
      setEstado(`${datos.anio} changes saved.`);
    } catch (e) {
      setError(mensaje(e)); setOcupado(false); return;
    }
    try {
      if (nuevo.anioActivo === datos.anio || nuevo.saltarFestivos !== datos.saltarFestivos) await recargar();
    } catch (e) { setError(`Saved, but the plan could not be refreshed: ${mensaje(e)}`); }
    finally { setOcupado(false); }
  };

  const editor = seleccion && <section id="holiday-selected-day" className="holiday-day-editor" aria-labelledby="holiday-selected-date">
    <h3 id="holiday-selected-date"><time dateTime={seleccion}>{seleccion}</time></h3>
    <p className="holiday-muted">{festivoSeleccionado ? `Holiday: ${nombreVisible}` : 'Not a holiday'}</p>
    {puedeEditar && <form onSubmit={guardarDia}>
      <fieldset disabled={bloqueado}>
        <label htmlFor="holiday-day-name">Holiday name</label>
        <input id="holiday-day-name" ref={inputNombre} value={nombreDia ?? nombreVisible} placeholder={festivoSeleccionado ? undefined : 'Optional'}
          onChange={(e) => setNombreDia(e.target.value)} />
        <div className="holiday-buttons">
          <button className="btn ghost sm" type="submit" disabled={!!festivoSeleccionado && (nombreDia === null || nombreDia.trim() === nombreVisible)}>
            {festivoSeleccionado ? 'Change name' : 'Add holiday'}
          </button>
          {festivoSeleccionado && <button className="btn ghost sm" type="button" onClick={quitarDia}>Remove holiday</button>}
        </div>
      </fieldset>
    </form>}
  </section>;

  return (
    <section className="sec holiday-page" aria-label="Holiday calendar">
      <header className="holiday-head">
        <div><p className="holiday-kicker">Configuration / Calendar</p><h2>Holiday calendar</h2>
          <p className="holiday-muted">{carga ? `${carga.datos.compartido ? 'Shared' : 'Local'} · Vigo` : 'Vigo'} · Holidays only</p></div>
        {carga && <div className="holiday-active"><span>Active work year</span><strong>{carga.datos.anioActivo}</strong></div>}
      </header>
      <div className="holiday-toolbar">
        <div className="holiday-segment" aria-label="Calendar view" role="group">
          <button className="btn sm" type="button" aria-pressed={modo === 'year'} onClick={() => setModo('year')}>Year</button>
          <button className="btn sm" type="button" aria-pressed={modo === 'month'} onClick={() => setModo('month')}>Month</button>
        </div>
        <div className="holiday-navigation">
          <button className="btn ghost sm" type="button" aria-label={`Previous ${modo}`} disabled={ocupado || anio === undefined || (anio === 1 && (modo === 'year' || mes === 0))} onClick={() => avanzar(-1)}>‹</button>
          <b aria-live="polite">{anio !== undefined && (modo === 'year' ? anio : `${MESES[mes]} ${anio}`)}</b>
          <button className="btn ghost sm" type="button" aria-label={`Next ${modo}`} disabled={ocupado || anio === undefined || (anio === 9999 && (modo === 'year' || mes === 11))} onClick={() => avanzar(1)}>›</button>
        </div>
        <form className="holiday-jump" onSubmit={(e) => { e.preventDefault(); navegar(Number(anioEntrada || anio)); }}>
          <label htmlFor="holiday-viewed-year">Viewed year</label>
          <input id="holiday-viewed-year" type="number" min="1" max="9999" step="1" value={anioEntrada ?? anio ?? ''}
            disabled={ocupado} onChange={(e) => setAnioEntrada(e.target.value)} />
          <button className="btn ghost sm" type="submit" disabled={ocupado || !anioEntrada}>Go</button>
        </form>
      </div>
      {cargaPendiente && <p className="holiday-muted" role="status">Loading holidays…</p>}
      {errorCarga && <p role="alert" className="holiday-error">{errorCarga}{' '}
        <button className="btn ghost sm" type="button" onClick={() => { setErrorCarga(''); setReintento((r) => r + 1); }}>Retry</button></p>}
      {datos && <>
        <p className="holiday-context holiday-muted">Browsing does not change scheduling. The active work year and skip rule apply to the plan.
          {datos.anio !== datos.anioActivo && ' Saving holidays here archives them without changing the plan unless you also activate this year.'}
          {' Select a day to view its details.'}{puedeEditar && ' Day edits stay in the draft until you apply changes.'}</p>
        <div className="holiday-layout">
          <div className="holiday-calendar">
            <div className="holiday-calendar-head"><span className="holiday-legend">Holiday</span><span>{festivos.length} in {datos.anio}</span></div>
            {modo === 'month' && <label className="holiday-month-select">Month <select value={mes} disabled={ocupado} onChange={(e) => navegar(datos.anio, Number(e.target.value))}>
              {MESES.map((nombre, i) => <option key={nombre} value={i}>{nombre}</option>)}
            </select></label>}
            <div className={modo === 'year' ? 'holiday-year-grid' : undefined}>
              {(modo === 'year' ? MESES.map((_, i) => i) : [mes]).map((m) => <MesCalendario key={m} anio={datos.anio} mes={m} hoy={vista?.hoy}
                compacto={modo === 'year'} festivos={festivos.filter((f) => f.fecha.startsWith(`${isoMes(datos.anio, m)}-`))}
                abrir={() => { navegar(datos.anio, m); setModo('month'); }}
                seleccion={seleccion} seleccionar={seleccionar} editor={editor} />)}
            </div>
            <p role="status" className="holiday-sr">{seleccion ? `${seleccion}: ${nombreVisible || 'Not a holiday'}` : ''}</p>
          </div>
          <aside className="holiday-agenda" aria-label="Holiday agenda">
            <h3>Holiday agenda <span className="holiday-count">{enAgenda.length}</span></h3>
            <p className="holiday-muted">{modo === 'year' ? datos.anio : `${MESES[mes]} ${datos.anio}`}{borrador?.festivos && ' · Draft'}</p>
            {enAgenda.length === 0 ? <p className="holiday-empty">No holidays in this {modo}.</p> : <ul className="holiday-list">
              {enAgenda.map((f) => <li key={f.fecha}>
                <time dateTime={f.fecha}>{f.fecha}</time><span>{f.nombre || 'Holiday'}</span>
              </li>)}
            </ul>}
          </aside>
        </div>
        <div className="holiday-actions">
          <h3>Calendar actions</h3>
          {!puedeEditar && <p className="holiday-muted">Read-only calendar.</p>}
          {puedeEditar && <fieldset disabled={bloqueado}>
            <label><input type="checkbox" checked={saltar} onChange={(e) => editar({ saltarFestivos: e.target.checked })} /> Skip holidays when scheduling (Weekend run = No)</label>
            {datos.anio !== datos.anioActivo && <label><input type="checkbox" checked={!!borrador?.activar}
              onChange={(e) => editar({ activar: e.target.checked })} /> Use viewed year for scheduling</label>}
            <div className="holiday-buttons">
              <button className="btn ghost" type="button" onClick={() => void regenerar()}>Regenerate Vigo</button>
              <button className="btn ghost" type="button" disabled={!(cambios || nombreDia !== null)} onClick={() => { descartar(datos.anio); setNombreDia(null); setError(''); setEstado(''); }}>Discard changes</button>
              <button className="btn" type="button" disabled={!cambios} onClick={() => void aplicar()}>Apply changes</button>
            </div>
          </fieldset>}
          {error && <p role="alert" className="holiday-error">{error}</p>}
          <p role="status" className="holiday-muted">{estado || (cambios ? `Unsaved changes for ${datos.anio}.` : '')}</p>
        </div>
      </>}
    </section>
  );
}
