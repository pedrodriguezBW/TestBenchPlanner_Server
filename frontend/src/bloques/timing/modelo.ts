
import type { PerfilTiming, Sesion } from '../../api/tipos';

export const CAMARA_CLIMATICA = 'Cámara Climática';
export type VistaTiming = 'solicitudes' | 'cola' | 'planificacion' | 'orden' | 'historico' | 'configuracion';
export type AccionTiming = 'editar' | 'disponibilidad' | 'estado' | 'planificar' | 'iniciar' | 'avance' | 'cerrar' | 'reabrir' | 'cancelar' | 'duplicar';
export type ColumnaTiming = 'prioridad' | 'ordenDiario' | 'cuenta' | 'tecnico' | 'responsable' | 'estado';
export type OrdenTiming = { columna: ColumnaTiming; descendente: boolean };

export const VISTAS_TIMING: Record<VistaTiming, string> = {
  solicitudes: 'Mis solicitudes', cola: 'Mi cola', planificacion: 'Planificación', orden: 'Orden diario', historico: 'Histórico', configuracion: 'Configuración',
};

export interface TareaTiming {
  id: number;
  version: number;
  origenId?: number | null;
  codigo: string;
  estado: 'pendiente' | 'en-proceso' | 'cerrada' | 'cancelada';
  disponible: boolean;
  tipo?: string;
  proyectoId?: number | null;
  proyecto?: string;
  cuenta?: string;
  responsable?: string;
  responsableNombre?: string;
  responsableOrigen?: string;
  tecnico?: string;
  tecnicoNombre?: string;
  tecnicoOrigen?: string;
  descripcion?: string;
  banco?: string;
  camara?: string;
  fechaEnsayo?: string;
  piezasCodigo?: string;
  piezasCantidad?: number | null;
  ruta?: string;
  otrosEquipos?: string;
  horasEstimadas?: number | null;
  prioridad?: number | null;
  diaTrabajo?: string;
  ordenDiario?: number | null;
  horasPendientes?: number | null;
  horasReales?: number | null;
  fechaCierre?: string;
  comentarioCierre?: string;
  motivoAjuste?: string;
  horasRegistradas?: number;
  avances?: { autor: string; fecha: string; horas: number; pendientes: number | null; comentario: string }[];
  historial?: { autor: string; fecha: string; accion: string; datos: Record<string, unknown> }[];
  legado?: Record<string, string>;
}

export interface EquipoTiming {
  clase: 'banco' | 'camara';
  nombre: string;
  activo: boolean;
  version: number;
}

export interface PersonaTiming {
  email: string;
  nombre: string;
  tecnico: boolean;
  responsable: boolean;
  coordinador?: boolean;
  solicitante?: boolean;
}

export interface OpcionesTiming {
  hoy: string;
  tipos: string[];
  /** etiqueta: «número - nombre», como se ve en TestBenchPlanner. */
  proyectos: { id: number; nombre: string; cuenta: string | null; etiqueta?: string }[];
  personas: PersonaTiming[];
  equipos: EquipoTiming[];
}

export function tienePerfil(sesion: Sesion, perfil: PerfilTiming): boolean {
  return !!sesion.timingRoles?.includes(perfil);
}

export function vistasTiming(sesion: Sesion): VistaTiming[] {
  if (!sesion.modoServidor || !sesion.timingRoles?.length) return [];
  const gestiona = tienePerfil(sesion, 'coordinador') || sesion.esAdmin;
  const vistas: VistaTiming[] = [];
  if (tienePerfil(sesion, 'solicitante')) vistas.push('solicitudes');
  if (tienePerfil(sesion, 'tecnico')) vistas.push('cola');
  if (gestiona) vistas.push('planificacion');
  if (tienePerfil(sesion, 'coordinador')) vistas.push('orden');
  vistas.push('historico');
  if (gestiona) vistas.push('configuracion');
  return vistas;
}

export function vistaInicialTiming(vistas: VistaTiming[]): VistaTiming {
  return (['planificacion', 'cola', 'solicitudes'] as const).find((vista) => vistas.includes(vista)) ?? 'historico';
}

export function enlaceTiming(vista?: VistaTiming, id?: number): string {
  return '#/timing/' + (vista ?? '') + (id ? '/tarea/' + id : '');
}

export function leerRutaTiming(hash: string): { vista?: VistaTiming; id?: number; invalida?: boolean } | null {
  if (!hash.startsWith('#/timing/')) return null;
  const [, , vista, segmento, id, extra] = hash.split('/');
  if (!vista && segmento === undefined) return {};
  if (!Object.hasOwn(VISTAS_TIMING, vista) || extra !== undefined) return { invalida: true };
  if (segmento === undefined) return { vista: vista as VistaTiming };
  const numero = Number(id);
  if (segmento !== 'tarea' || !/^[1-9]\d*$/.test(id ?? '') || !Number.isSafeInteger(numero) || vista === 'configuracion' || vista === 'orden') return { invalida: true };
  return { vista: vista as VistaTiming, id: numero };
}

/** Orden diario por defecto (como en el Excel): menos de 9 = orden del día; 99 o más = genéricas y ausencias. */
export const ORDEN_POR_DEFECTO = 9;
export const ORDEN_FINAL = 99;

export type GrupoOrden = 'dia' | 'cola' | 'final';
export const GRUPOS_ORDEN: Record<GrupoOrden, string> = {
  dia: 'Orden del día', cola: 'En cola', final: 'Genéricas y ausencias',
};

export function grupoOrden(t: Pick<TareaTiming, 'ordenDiario'>): GrupoOrden {
  const o = t.ordenDiario;
  if (o == null || (o >= ORDEN_POR_DEFECTO && o < ORDEN_FINAL)) return 'cola';
  return o < ORDEN_POR_DEFECTO ? 'dia' : 'final';
}

/** Cola de un técnico como en Timing R&T: orden diario, después prioridad (menor = más urgente). */
export function ordenarCola(tareas: TareaTiming[]): TareaTiming[] {
  const g = { dia: 0, cola: 1, final: 2 };
  return [...tareas].sort((a, b) => g[grupoOrden(a)] - g[grupoOrden(b)]
    || (a.ordenDiario ?? ORDEN_POR_DEFECTO) - (b.ordenDiario ?? ORDEN_POR_DEFECTO)
    || (a.prioridad ?? Infinity) - (b.prioridad ?? Infinity)
    || a.id - b.id);
}

/**
 * Valores que deja el panel del coordinador: las del día se numeran 1, 2, 3…;
 * las que pasan a la cola o al final toman 9 o 99 si no estaban ya en ese tramo.
 * Devuelve solo las tareas cuyo orden cambia.
 */
export function nuevoOrdenDiario(grupos: Record<GrupoOrden, TareaTiming[]>): { tarea: TareaTiming; ordenDiario: number }[] {
  const cambios: { tarea: TareaTiming; ordenDiario: number }[] = [];
  // Si el día sigue exactamente como estaba (mismas tareas en el mismo orden) se conservan sus números (0, 1, 2…).
  const ordenado = ordenarCola(grupos.dia);
  const igual = grupos.dia.every((t, i) => grupoOrden(t) === 'dia' && ordenado[i].id === t.id);
  if (!igual) grupos.dia.forEach((t, i) => { if (t.ordenDiario !== i + 1) cambios.push({ tarea: t, ordenDiario: i + 1 }); });
  grupos.cola.forEach((t) => { if (grupoOrden(t) !== 'cola' || t.ordenDiario == null) cambios.push({ tarea: t, ordenDiario: ORDEN_POR_DEFECTO }); });
  grupos.final.forEach((t) => { if (grupoOrden(t) !== 'final') cambios.push({ tarea: t, ordenDiario: ORDEN_FINAL }); });
  return cambios;
}

const compararTexto = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

export const responsableTiming = (t: TareaTiming) => t.responsableNombre || t.responsableOrigen || t.responsable || '';
export const tecnicoTiming = (t: TareaTiming) => t.tecnicoNombre || t.tecnicoOrigen || t.tecnico || '';

export function ordenarTareas(tareas: TareaTiming[], { columna, descendente }: OrdenTiming): TareaTiming[] {
  const valor = (t: TareaTiming) => {
    if (columna === 'responsable') return responsableTiming(t);
    if (columna === 'tecnico') return tecnicoTiming(t);
    if (columna === 'estado') {
      const estados = { pendiente: t.disponible ? 1 : 0, 'en-proceso': 2, cerrada: 3, cancelada: 4 };
      return estados[t.estado];
    }
    return t[columna];
  };
  return [...tareas].sort((a, b) => {
    const x = valor(a), y = valor(b);
    if (x == null || x === '') return y == null || y === '' ? a.id - b.id : 1;
    if (y == null || y === '') return -1;
    const comparacion = typeof x === 'number' && typeof y === 'number' ? x - y : compararTexto.compare(String(x), String(y));
    return comparacion * (descendente ? -1 : 1) || a.id - b.id;
  });
}

// «responsable» indica elegibilidad en el catálogo, no un perfil asignado en Timing.
export const esTecnicoDeLista = (p: PersonaTiming) => p.tecnico && !p.coordinador && !p.solicitante;
export const esResponsableDeLista = (p: PersonaTiming) => p.responsable && !p.tecnico;

export type FiltrosTiming = {
  texto: string; tipo: string; disponibilidad: string; responsable: string;
  tecnico: string; proyecto: string; cuenta: string; banco: string;
};

type CampoLista = Exclude<keyof FiltrosTiming, 'texto' | 'tipo' | 'disponibilidad'>;
type OpcionFiltro = { valor: string; etiqueta: string };

export function opcionesFiltrosTiming(tareas: TareaTiming[], opciones?: OpcionesTiming): Record<CampoLista, OpcionFiltro[]> {
  const unicos = (valores: (string | null | undefined)[]) => [...new Set(valores.filter((v): v is string => !!v?.trim()))]
    .sort(compararTexto.compare).map((valor) => ({ valor, etiqueta: valor }));
  const personas = opciones?.personas ?? [];
  const opcionesPersona = (criterio: (p: PersonaTiming) => boolean) => {
    const candidatas = personas.filter(criterio);
    const repeticiones = new Map<string, number>();
    candidatas.forEach((p) => repeticiones.set(p.nombre, (repeticiones.get(p.nombre) ?? 0) + 1));
    return candidatas.sort((a, b) => compararTexto.compare(a.nombre, b.nombre) || compararTexto.compare(a.email, b.email))
      .map((p) => ({ valor: p.email, etiqueta: repeticiones.get(p.nombre) === 1 ? p.nombre : `${p.nombre} (${p.email})` }));
  };
  return {
    proyecto: unicos([...tareas.map((t) => t.proyecto), ...(opciones?.proyectos.map((p) => p.nombre) ?? [])]),
    cuenta: unicos([...tareas.map((t) => t.cuenta), ...(opciones?.proyectos.map((p) => p.cuenta) ?? [])]),
    responsable: opcionesPersona(esResponsableDeLista),
    tecnico: opcionesPersona(esTecnicoDeLista),
    banco: unicos([...tareas.map((t) => t.banco), ...(opciones?.equipos.filter((e) => e.clase === 'banco' && e.activo).map((e) => e.nombre) ?? [])]),
  };
}

export function coincideFiltrosTiming(t: TareaTiming, f: FiltrosTiming, busca: string, nombreProyecto?: string): boolean {
  const porTexto = (valor?: string) => valor?.toLocaleLowerCase('es-ES').includes(busca);
  return (!busca || !!(porTexto(t.codigo) || porTexto(t.descripcion) || porTexto(String(t.origenId ?? t.id))))
    && (!f.tipo || f.tipo === t.tipo)
    && (f.disponibilidad === 'en-proceso' ? t.estado === 'en-proceso'
      : !f.disponibilidad || (f.disponibilidad === 'si') === t.disponible)
    && (!f.responsable || f.responsable === t.responsable)
    && (!f.tecnico || f.tecnico === t.tecnico)
    && (!f.proyecto || f.proyecto === t.proyecto || f.proyecto === nombreProyecto)
    && (!f.cuenta || f.cuenta === t.cuenta)
    && (!f.banco || f.banco === t.banco);
}

export const tituloTareaTiming = (t: TareaTiming, nombreProyecto?: string) =>
  [t.codigo, t.proyecto || nombreProyecto, t.banco].filter(Boolean).join(' · ');
