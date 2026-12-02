import type { EnsayoHorario, Vista } from '../../api/tipos';
import { AREA_TERMICOS, areasDe } from '../../utilidades/areas.js';

export interface SeleccionHorario { area: string; categoria: string; banco: string }

export function catalogoHorarios(vista: Vista | null) {
  if (!vista || vista.areas?.length === 0) return [];
  return areasDe(vista).map(({ clave, nombre }) => ({
    clave, nombre,
    categorias: vista.grupos.filter((g) => (g.area ?? AREA_TERMICOS) === clave),
  }));
}

type Catalogo = ReturnType<typeof catalogoHorarios>;

export function resolverFiltros(catalogo: Catalogo, preferencia: SeleccionHorario | null, bancoAnterior = '') {
  // Antes solo se guardaba el banco: de él se recuperan ambos padres la primera vez.
  const legado = !preferencia && bancoAnterior
    ? catalogo.find((a) => a.categorias.some((c) => c.bancos.some((b) => b.nombre === bancoAnterior))) : undefined;
  const area = catalogo.find((a) => a.clave === preferencia?.area) ?? legado ?? catalogo[0];
  const categorias = area?.categorias ?? [];
  const categoria = categorias.find((c) => c.clave === preferencia?.categoria)
    ?? (legado && categorias.find((c) => c.bancos.some((b) => b.nombre === bancoAnterior))) ?? categorias[0];
  const bancos = categoria?.bancos ?? [];
  const bancoDeseado = preferencia?.banco ?? bancoAnterior;
  const banco = bancos.find((b) => b.nombre === bancoDeseado)?.nombre ?? bancos[0]?.nombre ?? '';
  const seleccion: SeleccionHorario = { area: area?.clave ?? '', categoria: categoria?.clave ?? '', banco };
  return { seleccion, categorias, bancos };
}

export function proponerFiltro(catalogo: Catalogo, actual: SeleccionHorario, cambio: Partial<SeleccionHorario>, confirmar: () => boolean) {
  const siguiente = resolverFiltros(catalogo, { ...actual, ...cambio }).seleccion;
  if (siguiente.area === actual.area && siguiente.categoria === actual.categoria && siguiente.banco === actual.banco) return null;
  return confirmar() ? siguiente : null;
}

/** El API da el fin real de los cerrados; el año procede de Vista.hoy (backend). */
export function ensayosVisibles<T extends Pick<EnsayoHorario, 'especial' | 'cerrado' | 'fin'>>(
  ensayos: readonly T[], verCerrados: boolean, anio: string,
): T[] {
  const desde = `${anio}-01-01`;
  const hasta = `${anio}-12-31`;
  return ensayos.filter((e) => !e.especial && (!e.cerrado || (verCerrados && e.fin !== null && e.fin >= desde && e.fin <= hasta)));
}
