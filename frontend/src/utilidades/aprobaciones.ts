import type { Aprobacion, FilaEnsayo } from '../api/tipos';

export const ESTADOS_APROBACION = ['Approved', 'Pending', 'Rejected', 'NA'];

export function filtrarAprobaciones(lista: Aprobacion[], busqueda: string, estado = '') {
  const q = busqueda.trim().toLowerCase();
  return lista.filter((a) => (!estado || (a.raw ?? '').trim().toLowerCase() === estado.toLowerCase())
    && (!q || [a.id, a.requester, a.service, a.raw, a.status].join(' ').toLowerCase().includes(q)));
}

export type CampoOrdenAprobaciones = 'id' | 'requester';
export type OrdenAprobaciones = { campo: CampoOrdenAprobaciones; direccion: 'ascending' | 'descending' };

const nombres = new Intl.Collator('en', { sensitivity: 'base' });

export function ordenarAprobaciones(lista: Aprobacion[], orden: OrdenAprobaciones) {
  const sentido = orden.direccion === 'ascending' ? 1 : -1;
  return [...lista].sort((a, b) => orden.campo === 'id' ? sentido * (a.id - b.id)
    : sentido * nombres.compare(a.requester?.trim() ?? '', b.requester?.trim() ?? '') || a.id - b.id);
}

export function estadoAprobacionEnsayo(fila: FilaEnsayo, estados: Record<string, string>) {
  if (fila.cerrado || fila.calculo.tipoEspecial) return null;
  const id = String(fila.datos.approvalId ?? '').trim();
  if (!id) return 'sinId';
  return estados[id] === 'approved' ? null : 'noAprobado';
}
