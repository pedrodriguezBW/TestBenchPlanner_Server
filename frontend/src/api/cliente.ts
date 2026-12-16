import type {
  Aprobacion, AreaGestion, DatosAprobacion, EstadoCuenta, BancoCatalogo, Conectado, BloquesKpi, CalendarioAnual, CalendarioPc, CambiosCalendarioAnual, FestivoCalendario, EstadoFotoSemana, FilaActividad, Recurso, Recursos, UsuarioLista, FilaEnConflicto, FilaEstadistica, FotoSemanal, Historico, PropuestaCierre, RespuestaOperacion, Sesion, TablaOcupacion,
  Tendencia, TipoOperacion, ValidacionCierre, ValoresCierre, Vista,
} from './tipos';
import { codigoPestana } from '../estado/cicloDeVida';
import { segundosInactivo } from '../estado/actividad';
import { ErrorFoto, fotoActiva, responderFoto } from './foto';

/** Proyecto del catálogo en el servidor: etiqueta «número - nombre», nombre y número por separado. */
export interface FichaProyecto {
  id: number;
  label: string;
  name: string;
  number: string;
  /** El nombre todavía lleva el número delante (proyecto sin separar). */
  numberInName?: boolean;
  /** D70: proyecto del catálogo oficial (número oficial; no se edita ni se borra a mano). */
  official?: boolean;
  /** D70: oficial que venía en el último Excel importado (false = se conserva, pero ya no viene). */
  inLastCatalog?: boolean;
  /** D70: histórico con el mismo número que un proyecto oficial (revisar a mano). */
  sameNumberAsOfficial?: boolean;
}

/** D70: última importación del catálogo oficial. */
export interface ImportacionOficial {
  when: string;
  user: string;
  file: string;
}

/** D70: un proyecto histórico candidato en un aviso de la conciliación. */
export interface CandidatoConciliacion {
  id: number;
  etiqueta: string;
  ensayos: number;
}

/** D70: informe de la previsualización / importación del Excel oficial de proyectos. */
export interface InformeCatalogoOficial {
  resultado: 'PREVISUALIZADO' | 'SIN_CAMBIOS' | 'BLOQUEADO' | 'IMPORTADO';
  fichero: string;
  hoja: string;
  sha256: string;
  huella: string;
  bloqueado: boolean;
  truncado: boolean;
  ensayosActualizados?: number;
  recuentos: {
    filas: number; numeros: number; validos: number; agrupadas: number; filasAgrupadas: number; conflictos: number; invalidas: number;
    filasOmitidas: number; oficialesOmitidos: number;
    bloqueos: number; crear: number; actualizar: number; conciliar: number; vuelven: number; ausentes: number; yaAusentes: number;
    sinCambios: number; ambiguos: number; porNombre: number; historicos: number; ensayos: number;
  };
  conflictos: { numero: string; variantes: { nombre: string; filas: number[] }[] }[];
  invalidas: { fila: number; numero: string; descripcion: string; motivo: string }[];
  bloqueos: string[];
  agrupadas: { numero: string; nombre: string; filas: number[] }[];
  crear: { numero: string; nombre: string; etiqueta: string }[];
  actualizar: { id: number; numero: string; antes: string; despues: string; ensayos: number; motivo: string }[];
  conciliar: { id: number; numero: string; antes: string; despues: string; ensayos: number; motivo: string }[];
  vuelven: { id: number; numero: string; etiqueta: string }[];
  ausentes: { id: number; numero: string; etiqueta: string }[];
  ambiguos: { numero: string; nombre: string; nota: string; candidatos: CandidatoConciliacion[] }[];
  porNombre: { numero: string; nombre: string; nota: string; candidatos: CandidatoConciliacion[] }[];
}

/*
 * Cliente de la API del backend. Traduce los códigos HTTP a errores con
 * significado para la interfaz:
 *   409 → ErrorConflicto (otra persona ha cambiado el ensayo)
 *   422 → ErrorRegla (la regla de negocio no lo permite; el mensaje es el aviso)
 *   401, 403, 412, 503 → ErrorApi con el mensaje del backend
 *   sin respuesta → ErrorSinConexion (se reintentará)
 *
 * Modo servidor (hito S3): 401 «sin-sesion» (sesión cerrada por inactividad,
 * contraseña cambiada…) lleva al formulario de entrada y 403 «cambiar-clave»
 * al cambio de contraseña obligatorio.
 */

let saliendo = false;
function irA(ruta: string) {
  if (saliendo) return;
  saliendo = true;
  window.location.assign(ruta);
}

export class ErrorApi extends Error {
  constructor(public readonly estado: number, public readonly codigo: string, mensaje: string) {
    super(mensaje);
  }
}

export class ErrorRegla extends ErrorApi {}

export class ErrorConflicto extends ErrorApi {
  constructor(public readonly filas: FilaEnConflicto[]) {
    super(409, 'conflicto', 'Otra persona ha cambiado este ensayo');
  }
}

export class ErrorSinConexion extends Error {
  constructor() {
    super('No se ha podido contactar con el backend');
  }
}

export async function peticion<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  // 📤 Foto de solo lectura: no hay servidor; responde con los datos incrustados.
  const foto = fotoActiva();
  if (foto) {
    try {
      return responderFoto(foto, metodo, ruta, cuerpo) as T;
    } catch (e) {
      if (e instanceof ErrorFoto) throw new ErrorApi(e.estado, e.codigo, e.message);
      throw e;
    }
  }
  let respuesta: Response;
  try {
    // El código de la pestaña permite al backend descartar sus consultas si se recarga o se cierra.
    const cabeceras: Record<string, string> = { 'X-TBP-Pestana': codigoPestana(), 'X-TBP-Inactivo': String(segundosInactivo()) };
    if (cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json';
    respuesta = await fetch(ruta, {
      method: metodo,
      headers: cabeceras,
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
  } catch {
    throw new ErrorSinConexion();
  }
  const texto = await respuesta.text();
  let json: any = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {
    json = null; // p. ej. una página HTML en lugar de JSON
  }
  if (respuesta.ok) {
    return json as T;
  }
  const mensaje: string = json?.mensaje ?? json?.error ?? `Error ${respuesta.status}`;
  if (respuesta.status === 401 && json?.error === 'sin-sesion') {
    irA(json?.motivo === 'inactividad' ? '/login?inactividad' : '/login?caducada');
  } else if (respuesta.status === 403 && json?.error === 'cambiar-clave') {
    irA('/cambiar-clave');
  }
  if (respuesta.status === 409 && json?.error === 'conflicto') {
    throw new ErrorConflicto(json.filas ?? []);
  }
  if (respuesta.status === 422) {
    throw new ErrorRegla(422, 'regla', mensaje);
  }
  throw new ErrorApi(respuesta.status, json?.error ?? 'error', mensaje);
}

const enc = encodeURIComponent;

export interface CambioCampo {
  campo: string;
  valor: string | boolean | null;
}

export const api = {
  sesion: () => peticion<Sesion>('GET', '/api/v1/sesion'),
  presencia: () => peticion<{ me: string; online: Conectado[] }>('POST', '/api/v1/presencia', {}),
  version: () => peticion<{ backend: string; published: string }>('GET', '/api/v1/version'),
  planificacion: () => peticion<Vista>('GET', '/api/v1/planificacion'),
  catalogos: () => peticion<{ projects: string[]; responsibles: string[]; benches?: BancoCatalogo[]; projectOrders?: Record<string, string>; projectNumbers?: Record<string, string>; projectItems?: FichaProyecto[]; areaNames?: Record<string, string>; officialCatalog?: boolean; officialImport?: ImportacionOficial }>('GET', '/api/v1/catalogos'),
  /** D70: previsualiza el Excel oficial de proyectos (contenido en base64); no escribe nada. */
  previsualizarCatalogoOficial: (fichero: string, contenido: string) =>
    peticion<InformeCatalogoOficial>('POST', '/api/v1/proyectos/oficiales/previsualizar', { fichero, contenido }),
  /** D70: importa el Excel oficial ya previsualizado (huella de la previsualización). */
  importarCatalogoOficial: (fichero: string, contenido: string, huella: string) =>
    peticion<InformeCatalogoOficial>('POST', '/api/v1/proyectos/oficiales/importar', { fichero, contenido, huella }),
  guardarNumeroProyecto: (proyecto: string, numero: string, anterior: string) =>
    peticion<{ ok: boolean }>('PUT', '/api/v1/proyectos/numero', { proyecto, numero, anterior }),
  /** Nombre y número de un proyecto (servidor): actualiza los ensayos (abiertos y cerrados) que lo usan. */
  editarProyecto: (id: number, nombre: string, numero: string, anteriorNombre: string, anteriorNumero: string) =>
    peticion<{ ok: boolean; label: string; name: string; number: string; tests: number }>('PUT',
      '/api/v1/proyectos/editar', { id, nombre, numero, anteriorNombre, anteriorNumero }),
  usuarios: () => peticion<UsuarioLista[]>('GET', '/api/v1/usuarios'),

  editarCampos: (banco: string, id: string, cambios: CambioCampo[], version: string | null, forzar = false) =>
    peticion<RespuestaOperacion>('POST', `/api/v1/bancos/${enc(banco)}/ensayos/${enc(id)}/campos`,
      { cambios, version, forzar }),

  operar: (banco: string, tipo: TipoOperacion, datos: Record<string, unknown>, versiones: Record<string, string | null>,
    forzar = false) =>
    peticion<RespuestaOperacion>('POST', `/api/v1/bancos/${enc(banco)}/operaciones`,
      { tipo, ...datos, versiones, forzar }),

  propuestaCierre: (banco: string, id: string, correccion: boolean) =>
    peticion<PropuestaCierre>('GET', `/api/v1/bancos/${enc(banco)}/ensayos/${enc(id)}/cierre?correccion=${correccion}`),

  validarCierre: (banco: string, id: string, valores: ValoresCierre) =>
    peticion<ValidacionCierre>('POST', `/api/v1/bancos/${enc(banco)}/ensayos/${enc(id)}/cierre/validacion`, { valores }),

  cerrar: (banco: string, id: string, valores: ValoresCierre, correccion: boolean, version: string | null, forzar = false) =>
    peticion<RespuestaOperacion>('POST', `/api/v1/bancos/${enc(banco)}/ensayos/${enc(id)}/cierre`,
      { valores, correccion, versiones: { [id]: version }, forzar }),

  aprobaciones: () => peticion<Aprobacion[]>('GET', '/api/v1/aprobaciones'),
  estadosAprobacion: (ids: string[]) =>
    peticion<Record<string, { status: string }>>('POST', '/api/v1/aprobaciones/estados', { ids }),
  // Gestión de aprobaciones (PostgreSQL, solo Admin, D54)
  gestionAprobaciones: () => peticion<{ editable: boolean }>('GET', '/api/v1/aprobaciones/gestion'),
  crearAprobacion: (datos: DatosAprobacion & { id?: string }) => peticion<Aprobacion>('POST', '/api/v1/aprobaciones', datos),
  modificarAprobacion: (id: number, datos: DatosAprobacion, anterior: Aprobacion) =>
    peticion<Aprobacion>('PUT', `/api/v1/aprobaciones/${id}`, { ...datos, anterior }),
  borrarAprobacion: (id: number, anterior: Aprobacion) =>
    peticion<{ ok: boolean }>('POST', '/api/v1/aprobaciones/borrar', { id, anterior }),

  // Áreas de bancos (PostgreSQL, Admin o Lab User, D56)
  gestionAreas: () => peticion<{ editable: boolean; areas: AreaGestion[] }>('GET', '/api/v1/areas/gestion'),
  /** organization: organización fija de todos sus bancos; null = banco a banco. */
  crearArea: (name: string, organization: string | null) => peticion<AreaGestion>('POST', '/api/v1/areas', { name, organization }),
  modificarArea: (code: string, name: string, anterior: AreaGestion, order?: number) =>
    peticion<AreaGestion>('PUT', `/api/v1/areas/${enc(code)}`, order === undefined ? { name, anterior } : { name, order, anterior }),
  borrarArea: (anterior: AreaGestion) => peticion<{ ok: boolean }>('POST', '/api/v1/areas/borrar', { code: anterior.code, anterior }),

  // Dashboard (bloque B)
  bloquesKpi: (lunes: string, org: string, responsable?: string | null, detalleSugerencias = false) =>
    peticion<BloquesKpi>('GET', `/api/v1/indicadores/bloques?lunes=${lunes}&org=${enc(org)}`
      + (responsable == null ? '' : `&responsable=${enc(responsable)}`)
      + (detalleSugerencias ? '&detalleSugerencias=true' : '')),
  tablaOcupacion: (desde: string, hasta: string, org: string) =>
    peticion<TablaOcupacion>('GET', `/api/v1/indicadores/tabla-ocupacion?desde=${desde}&hasta=${hasta}&org=${enc(org)}`),
  tendencia: (cwDesde: number, cwHasta: number, org: string) =>
    peticion<Tendencia>('GET', `/api/v1/indicadores/tendencia?cwDesde=${cwDesde}&cwHasta=${cwHasta}&org=${enc(org)}`),
  fotoSemanal: (origen: 'manual' | 'export' = 'manual') =>
    peticion<FotoSemanal[]>('POST', `/api/v1/indicadores/foto-semanal?origen=${origen}`),
  estadoFotos: (org: string) => peticion<EstadoFotoSemana[]>('GET', `/api/v1/indicadores/estado-fotos?org=${enc(org)}`),

  // Exportaciones e importación (bloque F)
  exportarGantt: (matriz: unknown) => peticion<{ ok: boolean; b64?: string; filename?: string; error?: string }>('POST', '/api/v1/exportaciones/gantt', matriz),
  copiaSeguridad: () => peticion<Record<string, unknown>>('GET', '/api/v1/exportaciones/copia'),
  importarCopia: (estado: unknown) =>
    peticion<{ ok: boolean; ensayosGuardados: number; ensayosBorrados: number; vista: Vista }>('POST', '/api/v1/importaciones/copia', estado),

  // Configuración (bloque E)
  /** areaNames: nombres de las áreas (solo si cambian; si no se envía, se conservan). */
  guardarBancos: (projects: string[], benches: BancoCatalogo[], renombrados: Record<string, string>, areaNames?: Record<string, string>) =>
    peticion<RespuestaOperacion & { ensayosBorrados: number }>('PUT', '/api/v1/configuracion/bancos',
      areaNames ? { projects, benches, renombrados, areaNames } : { projects, benches, renombrados }),
  /** projectOrders: orden contable por proyecto (solo Admin); si no se envía, se conservan las guardadas. */
  guardarCatalogos: (projects: string[], benches: BancoCatalogo[], projectOrders?: Record<string, string>) =>
    peticion<{ ok: boolean }>('PUT', '/api/v1/catalogos', projectOrders ? { projects, benches, projectOrders } : { projects, benches }),
  guardarUsuarios: (users: UsuarioLista[]) => peticion<{ ok: boolean }>('PUT', '/api/v1/usuarios', { users }),
  // Cuentas del modo servidor (hito S3, solo Admin)
  cuentas: () => peticion<EstadoCuenta[]>('GET', '/api/v1/cuentas'),
  claveTemporal: (email: string) => peticion<{ ok: boolean; email: string; clave: string }>('POST', '/api/v1/cuentas/clave-temporal', { email }),
  desbloquearCuenta: (email: string) => peticion<{ ok: boolean }>('POST', '/api/v1/cuentas/desbloquear', { email }),
  calendario: () => peticion<CalendarioPc>('GET', '/api/v1/calendario'),
  guardarCalendario: (c: CalendarioPc) => peticion<CalendarioPc>('PUT', '/api/v1/calendario', c),
  cambiarAnioCalendario: (anio: number) => peticion<CalendarioPc>('POST', '/api/v1/calendario/anio', { anio }),
  calendarioAnual: (anio?: number) => peticion<CalendarioAnual>('GET', `/api/v1/calendario/archivo${anio === undefined ? '' : `/${anio}`}`),
  previsualizarFestivosVigo: (anio: number) => peticion<FestivoCalendario[]>('GET', `/api/v1/calendario/archivo/${anio}/vigo`),
  aplicarCalendarioAnual: (anio: number, cambios: CambiosCalendarioAnual) =>
    peticion<CalendarioAnual>('PUT', `/api/v1/calendario/archivo/${anio}`, cambios),
  actividad: () => peticion<{ rows: FilaActividad[] }>('GET', '/api/v1/actividad'),

  // Recursos auxiliares (bloque D)
  recursos: () => peticion<Recursos>('GET', '/api/v1/recursos'),
  guardarRecursos: (resources: Recurso[]) => peticion<{ ok: boolean }>('PUT', '/api/v1/recursos', { resources }),
  renombrarRecurso: (anterior: string, nuevo: string) =>
    peticion<RespuestaOperacion>('POST', '/api/v1/recursos/renombrar', { anterior, nuevo }),
  guardarBloqueo: (b: { resource: string; start: string; end: string; reason: string; note: string }) =>
    peticion<{ ok: boolean; id?: string | number }>('POST', '/api/v1/recursos/bloqueos', b),
  borrarBloqueo: (id: string | number) => peticion<{ ok: boolean }>('POST', '/api/v1/recursos/bloqueos/borrar', { id }),

  // KPI History (bloque C)
  historico: (org: string) => peticion<Historico>('GET', `/api/v1/indicadores/historico?org=${enc(org)}`),
  estadisticas: (desde: string, hasta: string, org: string, responsable: string) =>
    peticion<FilaEstadistica[]>('GET', `/api/v1/indicadores/estadisticas?desde=${desde}&hasta=${hasta}&org=${enc(org)}`
      + `&responsable=${enc(responsable)}`),
};
