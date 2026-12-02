import type { Aprobacion } from '../api/tipos';
import { estiloPildoraAprobacion } from '../utilidades/textos';

export function PildoraAprobacion({ aprobacion }: { aprobacion: Aprobacion }) {
  const clase = aprobacion.status === 'approved' ? 'idok' : aprobacion.status === 'pending' ? 'idwait' : 'idbad';
  return <span className="idpill" style={estiloPildoraAprobacion(clase)}>{aprobacion.raw || '—'}</span>;
}
