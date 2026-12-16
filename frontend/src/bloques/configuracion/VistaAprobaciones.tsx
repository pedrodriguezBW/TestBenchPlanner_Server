import { Icono } from '../../componentes/Icono';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { api } from '../../api/cliente';
import type { Aprobacion, DatosAprobacion } from '../../api/tipos';
import { PildoraAprobacion } from '../../componentes/PildoraAprobacion';
import { usePlanificador } from '../../estado/Planificador';
import { ESTADOS_APROBACION, filtrarAprobaciones, ordenarAprobaciones } from '../../utilidades/aprobaciones';
import type { CampoOrdenAprobaciones, OrdenAprobaciones } from '../../utilidades/aprobaciones';

type Edicion = { tipo: 'alta' } | { tipo: 'editar' | 'borrar'; aprobacion: Aprobacion };

const POR_PAGINA = 50;
const COLUMNAS_ORDENABLES = { id: 'ID', requester: 'Requester name' };

export function VistaAprobaciones() {
  const { sesion, soloLectura, refrescarAprobaciones } = usePlanificador();
  const [lista, setLista] = useState<Aprobacion[] | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState('');
  const [orden, setOrden] = useState<OrdenAprobaciones>({ campo: 'id', direccion: 'descending' });
  const [pagina, setPagina] = useState(1);
  const [editable, setEditable] = useState(false);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [revision, setRevision] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const esAdmin = !!sesion?.esAdmin;
  const rolPuedeEditar = esAdmin || sesion?.rol === 'labuser';
  const puedeEditar = rolPuedeEditar && editable && !soloLectura;
  const puedeAdministrar = esAdmin && puedeEditar;

  useEffect(() => {
    let vigente = true;
    if (rolPuedeEditar && !soloLectura) {
      api.gestionAprobaciones().then(({ editable }) => { if (vigente) setEditable(editable); })
        .catch(() => { if (vigente) setEditable(false); });
    } else {
      setEditable(false);
      setEdicion(null);
    }
    return () => { vigente = false; };
  }, [rolPuedeEditar, soloLectura]);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError('');
    api.aprobaciones().then((datos) => { if (vigente) setLista(datos); })
      .catch(() => { if (vigente) setError('Could not load approval IDs. Reopen this page to try again.'); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [revision]);

  const filtradas = useMemo(
    () => ordenarAprobaciones(filtrarAprobaciones(lista ?? [], busqueda, estado), orden),
    [lista, busqueda, estado, orden],
  );
  const paginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
  const paginaVisible = Math.min(pagina, paginas);
  const inicio = (paginaVisible - 1) * POR_PAGINA;
  const visibles = filtradas.slice(inicio, inicio + POR_PAGINA);
  const columnas = puedeEditar ? 5 : 4;
  const seleccionarOrden = (campo: CampoOrdenAprobaciones) => {
    setOrden((actual) => ({ campo, direccion: actual.campo === campo && actual.direccion === 'ascending' ? 'descending' : 'ascending' }));
    setPagina(1);
  };
  const cambiar = (siguiente: Edicion | null) => {
    setEdicion(siguiente);
    setMensaje('');
  };
  const aplicar = async (accion: () => Promise<unknown>, confirmacion: string) => {
    setOcupado(true);
    try {
      await accion();
      setEdicion(null);
      setMensaje(confirmacion);
      setCargando(true);
      setRevision((r) => r + 1);
      refrescarAprobaciones();
    } finally {
      setOcupado(false);
    }
  };
  const controlesBloqueados = ocupado || cargando || !!error;

  return (
    <section className="sec approval-catalog" aria-labelledby="approval-catalog-title">
      <div className="view-head">
        <div><h2 id="approval-catalog-title"><Icono nombre="equipment" /> Approval IDs</h2>
          <p className="hint">{puedeEditar ? 'Shared catalogue · Changes apply to the whole team.' : 'Read-only catalogue of approval IDs.'}</p></div>
        {puedeAdministrar && <button type="button" className="btn" disabled={controlesBloqueados || !!edicion}
          onClick={() => cambiar({ tipo: 'alta' })}>+ New approval</button>}
      </div>
      <div className="card">
        <div className="approval-catalog-filters">
          <label>Search
            <input className="f" type="search" value={busqueda} placeholder="ID, requester, service or status…" disabled={!!edicion} onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }} />
          </label>
          <label>Global status
            <select className="f" value={estado} disabled={!!edicion} onChange={(e) => { setEstado(e.target.value); setPagina(1); }}>
              <option value="">All statuses</option>
              {ESTADOS_APROBACION.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <span className="hint" role="status">{cargando ? 'Loading…' : lista ? `${filtradas.length} of ${lista.length} IDs` : ''}</span>
        </div>
        {error && <p role="alert" className="approval-error">{error}</p>}
        {mensaje && <p role="status">{mensaje}</p>}
        {puedeAdministrar && edicion?.tipo === 'alta' && <EditorAprobacion ocupado={ocupado} onCancelar={() => cambiar(null)}
          onGuardar={(datos) => aplicar(() => api.crearAprobacion(datos), 'Approval created.')} />}
        <p className="approval-sort-summary hint" role="status">
          Sorted by {COLUMNAS_ORDENABLES[orden.campo]} ({orden.direccion})
        </p>
        <div className="approval-catalog-table">
          <table className="done" aria-labelledby="approval-catalog-title" role="table">
            <thead role="rowgroup"><tr role="row">
              {(['id', 'requester'] as const).map((campo) => (
                <th key={campo} className={`approval-col-${campo}`} role="columnheader" scope="col"
                  aria-sort={orden.campo === campo ? orden.direccion : undefined}>
                  <button type="button" className="approval-sort-button" disabled={!!edicion} onClick={() => seleccionarOrden(campo)}>
                    {COLUMNAS_ORDENABLES[campo]} <span aria-hidden="true">{orden.campo === campo ? (orden.direccion === 'ascending' ? '↑' : '↓') : '↕'}</span>
                  </button>
                </th>
              ))}
              <th className="approval-col-service" role="columnheader" scope="col">Service details</th>
              <th className="approval-col-status" role="columnheader" scope="col">Global status</th>
              {puedeEditar && <th className="approval-col-actions" role="columnheader" scope="col">Actions</th>}
            </tr></thead>
            <tbody role="rowgroup">
              {visibles.map((a) => (
                <Fragment key={a.id}>
                  <tr className="approval-data-row" role="row">
                    <td role="cell"><span className="approval-mobile-label" aria-hidden="true">ID</span><b>{a.id}</b></td>
                    <td role="cell"><span className="approval-mobile-label" aria-hidden="true">Requester name</span><span>{a.requester || '—'}</span></td>
                    <td role="cell"><span className="approval-mobile-label" aria-hidden="true">Service details</span><span>{a.service || '—'}</span></td>
                    <td role="cell"><span className="approval-mobile-label" aria-hidden="true">Global status</span><div><PildoraAprobacion aprobacion={a} /></div></td>
                    {puedeEditar && <td role="cell">
                      <span className="approval-mobile-label" aria-hidden="true">Actions</span>
                      <div className="approval-row-actions">
                        <button type="button" className="btn ghost sm" aria-label={`Edit approval ${a.id}`} disabled={controlesBloqueados || !!edicion}
                          onClick={() => cambiar({ tipo: 'editar', aprobacion: a })}>Edit</button>
                        {puedeAdministrar && <button type="button" className="btn ghost sm" aria-label={`Delete approval ${a.id}`} disabled={controlesBloqueados || !!edicion}
                          onClick={() => cambiar({ tipo: 'borrar', aprobacion: a })}>Delete</button>}
                      </div>
                    </td>}
                  </tr>
                  {edicion?.tipo !== 'alta' && edicion?.aprobacion.id === a.id && (
                    <tr role="row"><td role="cell" colSpan={columnas}>{edicion.tipo === 'editar'
                      ? puedeEditar && <EditorAprobacion aprobacion={edicion.aprobacion} ocupado={ocupado} onCancelar={() => cambiar(null)}
                        onGuardar={(datos) => aplicar(() => api.modificarAprobacion(a.id, datos, edicion.aprobacion), 'Approval updated.')} />
                      : puedeAdministrar && <ConfirmarBorrado id={a.id} ocupado={ocupado} onCancelar={() => cambiar(null)}
                        onBorrar={() => aplicar(() => api.borrarAprobacion(a.id, edicion.aprobacion), 'Approval deleted.')} />}</td></tr>
                  )}
                </Fragment>
              ))}
              {!visibles.length && !cargando && !error && <tr role="row"><td role="cell" colSpan={columnas} className="empty">No matching IDs.</td></tr>}
            </tbody>
          </table>
        </div>
        {paginas > 1 && <nav className="approval-pagination" aria-label="Approval IDs pages">
          <button type="button" className="btn ghost sm" disabled={paginaVisible === 1 || controlesBloqueados || !!edicion}
            onClick={() => setPagina(paginaVisible - 1)}>Previous</button>
          <span className="hint" role="status">Page {paginaVisible} of {paginas}</span>
          <button type="button" className="btn ghost sm" disabled={paginaVisible === paginas || controlesBloqueados || !!edicion}
            onClick={() => setPagina(paginaVisible + 1)}>Next</button>
        </nav>}
      </div>
    </section>
  );
}

function EditorAprobacion({ aprobacion, ocupado, onCancelar, onGuardar }: {
  aprobacion?: Aprobacion;
  ocupado: boolean;
  onCancelar: () => void;
  onGuardar: (datos: DatosAprobacion & { id?: string }) => Promise<void>;
}) {
  const [id, setId] = useState('');
  const [raw, setRaw] = useState(() => ESTADOS_APROBACION.find((s) => s.toLowerCase() === aprobacion?.raw?.trim().toLowerCase()) ?? 'Pending');
  const [requester, setRequester] = useState(aprobacion?.requester ?? '');
  const [service, setService] = useState(aprobacion?.service ?? '');
  const [error, setError] = useState('');
  return (
    <form className="approval-inline" onSubmit={async (e) => {
      e.preventDefault();
      if (ocupado || !requester.trim()) return;
      setError('');
      try {
        await onGuardar({ raw, requester, service: service.trim() ? service : null, ...(id.trim() ? { id: id.trim() } : {}) });
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    }}>
      <h3>{aprobacion ? `Edit approval ${aprobacion.id}` : 'New approval'}</h3>
      <fieldset className="approval-edit-fields" disabled={ocupado} aria-label="Approval details">
        {!aprobacion && <label>ID<input className="f" value={id} placeholder="Next free ID" inputMode="numeric" pattern="[0-9]+" onChange={(e) => setId(e.target.value)} /></label>}
        <label>Requester name<input className="f" autoFocus value={requester} required maxLength={500} onChange={(e) => setRequester(e.target.value)} /></label>
        <label>Service details<input className="f" value={service} maxLength={500} onChange={(e) => setService(e.target.value)} /></label>
        <label>Global status<select className="f" value={raw} onChange={(e) => setRaw(e.target.value)}>
          {ESTADOS_APROBACION.map((s) => <option key={s}>{s}</option>)}
        </select></label>
      </fieldset>
      {error && <p role="alert" className="approval-error">{error}</p>}
      <div className="approval-inline-actions">
        <button type="button" className="btn ghost" disabled={ocupado} onClick={onCancelar}>Cancel</button>
        <button type="submit" className="btn" disabled={ocupado || !requester.trim()}>{ocupado ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  );
}

function ConfirmarBorrado({ id, ocupado, onCancelar, onBorrar }: {
  id: number; ocupado: boolean; onCancelar: () => void; onBorrar: () => Promise<void>;
}) {
  const [error, setError] = useState('');
  return (
    <div className="approval-inline">
      <h3>Delete approval {id}?</h3>
      <p>Tests that use this ID will show it as not created.</p>
      {error && <p role="alert" className="approval-error">{error}</p>}
      <div className="approval-inline-actions">
        <button type="button" className="btn ghost" autoFocus disabled={ocupado} onClick={onCancelar}>Cancel</button>
        <button type="button" className="btn" disabled={ocupado} onClick={async () => {
          setError('');
          try { await onBorrar(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
        }}>{ocupado ? 'Deleting…' : 'Delete approval'}</button>
      </div>
    </div>
  );
}
