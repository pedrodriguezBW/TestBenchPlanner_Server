import { useEffect, useState } from 'react';
import { api } from '../../api/cliente';
import type { Aprobacion } from '../../api/tipos';
import { Dialogo } from '../../componentes/Dialogo';
import { PildoraAprobacion } from '../../componentes/PildoraAprobacion';
import { usePlanificador } from '../../estado/Planificador';
import { filtrarAprobaciones } from '../../utilidades/aprobaciones';

/** Selector contextual de un ensayo. La gestión del catálogo vive en Configuration. */
export function BuscadorAprobaciones({ abierto, onElegir, onCerrar }: {
  abierto: boolean;
  onElegir: (id: string) => void;
  onCerrar: () => void;
}) {
  const { sesion, soloLectura } = usePlanificador();
  const [lista, setLista] = useState<Aprobacion[] | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [error, setError] = useState(false);
  const busquedaInicial = sesion?.esAdmin ? '' : sesion?.responsable ?? '';

  useEffect(() => {
    if (!abierto) return;
    let vigente = true;
    setBusqueda(busquedaInicial);
    setLista(null);
    setError(false);
    api.aprobaciones().then((datos) => { if (vigente) setLista(datos); })
      .catch(() => { if (vigente) setError(true); });
    return () => { vigente = false; };
  }, [abierto, busquedaInicial]);

  if (!abierto) return null;
  const filtradas = filtrarAprobaciones(lista ?? [], busqueda);
  return (
    <Dialogo abierto ancho="xwide" onCerrar={onCerrar}>
      <h3 id="id-title">Approval IDs ({filtradas.length}{busqueda.trim() && lista ? ` of ${lista.length}` : ''})</h3>
      <input id="id-search" type="search" className="done-search" aria-label="Search approval IDs"
        placeholder="Search by ID, requester, service or status…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      <div id="id-list" style={{ maxHeight: '60vh', overflow: 'auto' }}>
        {!filtradas.length ? <div className="empty" role="status">{error ? 'Could not load approval IDs.' : lista ? 'No matching IDs.' : 'Loading…'}</div> : (
          <table className="done">
            <thead><tr><th>ID</th><th>Requester name</th><th>Service details</th><th>Global status</th><th /></tr></thead>
            <tbody>{filtradas.map((a) => (
              <tr key={a.id}>
                <td><b>{a.id}</b></td><td>{a.requester || '—'}</td><td>{a.service || '—'}</td>
                <td><PildoraAprobacion aprobacion={a} /></td>
                <td style={{ textAlign: 'right' }}><button className="ru ed" disabled={soloLectura} onClick={() => onElegir(String(a.id))}>Select</button></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      <div style={{ textAlign: 'right', marginTop: 14 }}><button className="btn" onClick={onCerrar}>Close</button></div>
    </Dialogo>
  );
}
