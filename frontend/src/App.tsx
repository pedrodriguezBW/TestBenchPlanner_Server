import { PantallaCatalogoEE } from './bloques/configuracion/Electrico';
import { apiHorarios } from './api/horarios';
import { Sugerencias } from './bloques/banco/ListaOpciones';
import { Icono, Marca } from './componentes/Icono';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { version as VERSION } from '../package.json';
import { api } from './api/cliente';
import { useConservarScroll } from './estado/useConservarScroll';
import { VistaBanco } from './bloques/banco/VistaBanco';
import { exportarSoloLectura } from './bloques/exportaciones/descargas';
import { fotoActiva } from './api/foto';
import { VistaDashboard } from './bloques/panel/VistaDashboard';
import { VistaResponsable } from './bloques/panel/VistaResponsable';
import { VistaKpiHistorico } from './bloques/kpi/VistaKpiHistorico';
import { ListaEquipos } from './bloques/recursos/ListaEquipos';
import { AcercaDe } from './bloques/configuracion/AcercaDe';
import { ConfigBancos } from './bloques/configuracion/ConfigBancos';
import { GestorAreas } from './bloques/configuracion/GestorAreas';
import { HorarioEnsayos } from './bloques/configuracion/HorarioEnsayos';
import { ConfigHerramientas } from './bloques/configuracion/ConfigHerramientas';
import { VistaAprobaciones } from './bloques/configuracion/VistaAprobaciones';
import { VistaCalendario } from './bloques/configuracion/VistaCalendario';
import { ConfigProyectos } from './bloques/configuracion/ConfigProyectos';
import { ConfigUsuarios } from './bloques/configuracion/ConfigUsuarios';
import { RegistroActividad } from './bloques/configuracion/RegistroActividad';
import { VistaRecursos } from './bloques/recursos/VistaRecursos';
import { VistaHojaMensual } from './bloques/facturacion/VistaHojaMensual';
import { VistaRegistroFacturacion } from './bloques/facturacion/VistaRegistroFacturacion';
import { VistaConfiguracionFacturacion } from './bloques/facturacion/VistaConfiguracionFacturacion';
import { Avisos, DialogoConflicto } from './componentes/Avisos';
import { AvisoVersion, Bienvenida, Presencia } from './componentes/Colaboracion';
import { usePlanificador, type EstadoSincronizacion } from './estado/Planificador';
import { useColaConfiguracion } from './estado/useColaConfiguracion';
import { TIPOS_DE_ENSAYO } from './utilidades/textos';
import { codigosArea, nombresArea, normalizarArea, type CodigoArea } from './utilidades/areas';
import { usePreferencia } from './utilidades/preferencias';
import { dia, fmt, semanaIso } from './utilidades/fechas';
import type { Vista } from './api/tipos';

/*
 * Estructura de la aplicación: barra superior (presencia, avisos), menú
 * lateral y la pantalla elegida.
 */

const SINCRONIZACION: Record<EstadoSincronizacion, [string, string]> = {
  ok: ['\u25CF Synced', 'var(--ok)'],
  guardando: ['\u21BB Saving\u2026', 'var(--warn)'],
  error: ['\u26A0 Sin backend', 'var(--danger)'],
  conectando: ['\u25CB Conectando\u2026', 'var(--muted)'],
  bloqueado: ['\uD83D\uDD12 Solo lectura (sin conexion)', 'var(--danger)'],
};

function leerRuta(): string {
  return window.location.hash;
}

function rutaPlanner(hash: string): string {
  try {
    return decodeURIComponent(hash.replace(/^#\/?/, ''));
  } catch {
    return '';
  }
}

/** Pantallas del menú lateral (además, una por banco). */
const PANTALLAS = ['__dash__', '__resp__', '__kpihist__', '__resources__', '__rescfg__', '__benches__', '__areas__',
  '__horario__', '__electrical__', '__projects__', '__users__', '__approvals__', '__calendar__', '__tools__', '__about__', '__activity__',
  '__billing_sheet__', '__billing_registro__', '__billing_config__'];

const PANTALLAS_CONFIGURACION = ['__benches__', '__areas__', '__horario__', '__electrical__', '__rescfg__', '__projects__', '__users__', '__approvals__', '__calendar__', '__billing_config__'];

export function App() {
  const { vista, sesion, soloLectura, sincronizacion, proyectos, catalogoOficial, personas } = usePlanificador();
  // 📤 Foto de solo lectura: solo Dashboard, By Responsible, KPI History y los bancos de Thermal Benches.
  const foto = fotoActiva();
  const [tema, cambiarTema] = usePreferencia<'light' | 'dark'>('tbp_theme', 'light');
  useEffect(() => { document.documentElement.dataset.theme = tema; }, [tema]);
  const [actual, setActual] = useState(leerRuta);

  useEffect(() => {
    const alCambiar = () => setActual(leerRuta());
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, []);

  const ir = (destino: string) => { window.location.hash = '/' + encodeURIComponent(destino); };
  const bancos = vista ? vista.grupos.flatMap((g) => g.bancos.map((b) => b.nombre)) : [];
  // Sin ruta se abre el Dashboard, como en la 4.9.4.
  const elegida = rutaPlanner(actual) || '__dash__';
  // Una ruta que no corresponde a ninguna pantalla ni banco (enlace antiguo o banco ya borrado) abre el Dashboard.
  const desconocida = !!vista && !PANTALLAS.includes(elegida) && !bancos.includes(elegida);
  const pantalla = desconocida || (foto && !['__dash__', '__resp__', '__kpihist__'].includes(elegida) && !bancos.includes(elegida)) ? '__dash__' : elegida;
  // Hotfix: las pantallas de configuración no vuelven arriba al guardar un cambio.
  const principal = useRef<HTMLElement>(null);
  useConservarScroll(principal, PANTALLAS_CONFIGURACION.includes(pantalla));
  const esAdmin = !!sesion?.esAdmin;
  const [catalogoEE, setCatalogoEE] = useState(false);
  useEffect(() => {
    if (!esAdmin || foto) return;
    let vigente = true;
    apiHorarios.avisos().then(r => { if (vigente) setCatalogoEE(r.editable); }).catch(() => setCatalogoEE(false));
    return () => { vigente = false; };
  }, [esAdmin, foto]);
  // Lab User (D55): todo lo de un Editor y, además, la gestión de las áreas, los bancos (D58) y el horario de los ensayos (D59).
  const esLabUser = sesion?.rol === 'labuser';
  const esEditor = sesion?.rol === 'editor' || esLabUser;
  // La configuración (Test Benches, Projects) se guarda en segundo plano: mientras tanto, «Saving…».
  const configuracionPendiente = useColaConfiguracion().pendientes > 0;
  const [textoSync, colorSync] = SINCRONIZACION[configuracionPendiente && sincronizacion === 'ok' ? 'guardando' : sincronizacion];
  const idsUsados = vista ? [...new Set(Object.values(vista.bancos).flatMap((fs) => fs.map((f) => String(f.datos.approvalId ?? ''))).filter(Boolean))] : [];
  // D70: con catálogo oficial el proyecto se elige con su buscador y esta lista de sugerencias no se usa.
  const proyectosUsados = catalogoOficial ? [] : vista ? [...new Set([...proyectos, ...Object.values(vista.bancos).flatMap((fs) => fs.map((f) => String(f.datos.project ?? '')))].filter(Boolean))] : proyectos;

  /**
   * 📤 Export read-only (D64): primero actualiza, sin preguntar, la foto semanal
   * de KPI de esta semana (quien no puede editar exporta lo ya guardado), para
   * que el fichero lleve el histórico al día.
   */
  const exportarFotoSoloLectura = async () => {
    if (!vista) return;
    try {
      if (!soloLectura) await api.fotoSemanal('export').catch(() => undefined);
      await exportarSoloLectura(VERSION);
    } catch (e) {
      window.alert(`Could not export read-only snapshot: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const seccion = (clave: string) => {
    if (bancos.includes(clave)) return 'planning';
    if (clave.startsWith('__billing_')) return 'billing';
    if (clave === '__resources__') return 'equipment';
    if (['__dash__', '__resp__', '__kpihist__'].includes(clave)) return 'overview';
    return 'configuration';
  };
  const pestana = (clave: string, contenido: ReactNode) => (
    <button data-section={seccion(clave)} type="button" aria-current={pantalla === clave ? "page" : undefined} key={clave} className={`tab ${pantalla === clave ? 'active' : ''}`} onClick={() => ir(clave)}>{contenido}</button>
  );

  return (
    <div className={[soloLectura ? 'ro' : '', foto ? 'foto' : ''].join(' ')}>
      <header className="topbar">
        <Marca />
        <h1>
          Test Bench Planning <span className="build-tag">v{VERSION}</span>
          {sesion && <span className={`role-pill ${sesion.rol}`}>{sesion.rol === 'readonly' ? 'Read only' : sesion.rol === 'labuser' ? 'Lab User' : sesion.rol}</span>}
        </h1>
        <div className="spacer" />
        <button className="btn ghost sm no-print" aria-label="Dark theme" aria-pressed={tema === 'dark'}
          onClick={() => cambiarTema(tema === 'light' ? 'dark' : 'light')}>
          <Icono nombre="settings" /> {tema === 'light' ? 'Dark' : 'Light'}
        </button>
        {!foto && !sesion?.modoServidor && <a className="btn ghost sm no-print" href="/clasico" title="Interfaz 4.9.4 (respaldo)">Versión clásica</a>}
        {!foto && <Presencia activa={!!sesion} />}
        {esAdmin && vista && !foto && (
          <button onClick={() => void exportarFotoSoloLectura()} title="Exportar una foto HTML de solo lectura para el proveedor"><Icono nombre="export" /> Export read-only</button>
        )}
        {!foto && <span id="sp-status" style={{ fontSize: 12, fontWeight: 600, color: colorSync, margin: '0 8px', whiteSpace: 'nowrap' }}>{textoSync}</span>}
        <button onClick={() => window.print()}><Icono nombre="print" /> Print</button>
        {sesion?.modoServidor && !foto && (
          <span className="no-print" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginLeft: 8 }}>
            <span id="cuenta-nombre" title={sesion.email} style={{ fontSize: 12, opacity: 0.85, whiteSpace: 'nowrap' }}><Icono nombre="user" /> {sesion.nombre || sesion.email}</span>
            <a className="btn ghost sm" id="cuenta-clave" href="/cambiar-clave" title="Cambiar tu contraseña de TestBenchPlanner"><Icono nombre="shield"/> Password</a>
            <form method="post" action="/logout" style={{ display: 'inline', margin: 0 }}>
              <button type="submit" className="btn ghost sm" id="cuenta-salir" title="Cerrar la sesión">Log out</button>
            </form>
          </span>
        )}
      </header>
      {!foto && <AvisoVersion version={VERSION} />}
      {foto && (
        <div className="ro-banner" id="ro-banner"><Icono nombre="lock" /> <b>READ-ONLY snapshot</b> &middot; Thermal Benches &middot; generated {fmt(dia(foto.generada) ?? new Date())}
          {' '}{foto.generada.slice(11, 16)} (CW{semanaIso(dia(foto.generada) ?? new Date())}) &middot; data is embedded and cannot be changed</div>
      )}
      {sincronizacion === 'bloqueado' && (
        <div id="lock-banner" style={{ display: 'block' }}><Icono nombre="lock" /> <b>SIN CONEXI&Oacute;N CON EL SERVIDOR</b> &middot; no se ha podido leer el servidor,
          as&iacute; que la app est&aacute; en <b>solo lectura</b> para proteger los datos. <b>No se guardar&aacute; nada.</b> Recarga cuando el servidor vuelva a estar disponible.</div>
      )}
      {!foto && <Bienvenida sesion={sesion} />}
      <div className="layout">
        <nav className="side" id="side">
          <div className="menu-sec" style={{ marginTop: 0, borderTop: 'none', paddingTop: 0 }} data-section="overview">Overview</div>
          {pestana('__dash__', <><Icono nombre="dashboard"/> Dashboard</>)}
          {pestana('__resp__', <><Icono nombre="user"/> By Responsible</>)}
          {pestana('__kpihist__', <><Icono nombre="chart"/> KPI History</>)}
          {vista && <MenuBancos vista={vista} pestana={pestana} />}
          {!foto && <>
          <div className="grp-title" data-section="equipment">Additional Equipment</div>
          {pestana('__resources__', <><Icono nombre="equipment"/> List of Equipments</>)}
          {/* Facturación: módulo independiente de la planificación y de Settings. */}
          <div className="grp-title" data-section="billing">Billing</div>
          {(esAdmin || esLabUser) && pestana('__billing_sheet__', <><Icono nombre="billing"/> Monthly sheet</>)}
          {pestana('__billing_registro__', <><Icono nombre="user"/> Tests by person</>)}
          {esAdmin && pestana('__billing_config__', <><Icono nombre="settings"/> Configuration</>)}
          <div className="grp-title" data-section="configuration">Configuration</div>
          {(esAdmin || esLabUser) && pestana('__benches__', <><Icono nombre="equipment"/> Test Benches</>)}
          {(esAdmin || esLabUser) && pestana('__areas__', <><Icono nombre="layers"/> Areas</>)}
          {esAdmin && !foto && catalogoEE && pestana('__electrical__', <><Icono nombre="equipment"/> Electrical Test Catalogue</>)}
          {(esAdmin || esLabUser) && pestana('__horario__', <><Icono nombre="clock"/> Test Calendar / Working Hours</>)}
          {esAdmin && pestana('__rescfg__', <><Icono nombre="equipment"/> Equipments List</>)}
          {(esAdmin || esEditor) && pestana('__projects__', <><Icono nombre="folder"/> Projects</>)}
          {esAdmin && pestana('__users__', <><Icono nombre="user"/> Users/Rights Management</>)}
          {pestana('__approvals__', <><Icono nombre="check"/> Approval IDs</>)}
          {pestana('__calendar__', <><Icono nombre="calendar"/> Calendar</>)}
          {esAdmin && pestana('__tools__', <><Icono nombre="tools"/> Tools</>)}
          {pestana('__about__', <><Icono nombre="info"/> About</>)}
          {esAdmin && pestana('__activity__', <><Icono nombre="activity"/> Activity log</>)}
          </>}
        </nav>
        <main id="main" data-section={seccion(pantalla)} ref={principal}>
          {!vista && sincronizacion !== 'bloqueado' && <div className="empty">Conectando&hellip;</div>}
          {vista && bancos.includes(pantalla) && (
            <Sugerencias.Provider value={{ type: TIPOS_DE_ENSAYO, resp: personas, project: proyectosUsados, approvalId: idsUsados }}>
              <div className="tbp-sin-marco"><VistaBanco banco={pantalla} onIrABanco={ir} /></div>
            </Sugerencias.Provider>
          )}
          {vista && pantalla === '__dash__' && <VistaDashboard />}
          {vista && pantalla === '__resp__' && <VistaResponsable />}
          {vista && pantalla === '__kpihist__' && <VistaKpiHistorico />}
          {vista && pantalla === '__resources__' && <VistaRecursos />}
          {vista && pantalla === '__rescfg__' && (esAdmin ? <ListaEquipos /> : <VistaDashboard />)}
          {/* Configuración (bloque E): las pantallas de Admin llevan al Dashboard si no se es Admin, como en la 4.9.4. */}
          {/* Test Benches: Admin o Lab User (D58). */}
          {vista && pantalla === '__benches__' && (esAdmin || esLabUser ? <ConfigBancos /> : <VistaDashboard />)}
          {vista && pantalla === '__projects__' && (esAdmin || esEditor ? <ConfigProyectos /> : <VistaDashboard />)}
          {/* Áreas (D56, D62): solo Admin y Lab User (las gestionan solo con PostgreSQL). */}
          {vista && pantalla === '__areas__' && (esAdmin || esLabUser ? <div className="sec" style={{ maxWidth: 1100 }}><GestorAreas /></div> : <VistaDashboard />)}
          {/* Horario de los ensayos (D59, D62): solo Admin y Lab User, y solo con PostgreSQL. */}
          {vista && pantalla === '__electrical__' && esAdmin && !foto && catalogoEE && <PantallaCatalogoEE soloLectura={soloLectura} />}
          {vista && pantalla === '__horario__' && (esAdmin || esLabUser ? <HorarioEnsayos /> : <VistaDashboard />)}
          {vista && pantalla === '__users__' && (esAdmin ? <ConfigUsuarios /> : <VistaDashboard />)}
          {vista && pantalla === '__approvals__' && <VistaAprobaciones />}
          {vista && pantalla === '__calendar__' && <VistaCalendario />}
          {vista && pantalla === '__tools__' && (esAdmin ? <ConfigHerramientas /> : <VistaDashboard />)}
          {vista && pantalla === '__activity__' && (esAdmin ? <RegistroActividad /> : <VistaDashboard />)}
          {vista && pantalla === '__about__' && <AcercaDe version={VERSION} />}
          {vista && pantalla === '__billing_sheet__' && (esAdmin || esLabUser ? <VistaHojaMensual /> : <VistaDashboard />)}
          {/* Registro del año como la hoja INPUTS del Excel: solo consulta, todos. */}
          {vista && pantalla === '__billing_registro__' && <VistaRegistroFacturacion />}
          {vista && pantalla === '__billing_config__' && (esAdmin ? <VistaConfiguracionFacturacion /> : <VistaDashboard />)}
        </main>
      </div>
      <Avisos />
      <DialogoConflicto />
    </div>
  );
}

/**
 * Bancos del menú lateral agrupados por área (Thermal Benches, HVCH - CTAG,
 * HVCH - STC y las creadas con PostgreSQL) y, dentro, por categoría. Arriba, un desplegable para ver todas
 * las áreas o solo una; cada área se pliega con un clic en su título. Las dos
 * cosas se recuerdan en este navegador y no dependen del filtro del Dashboard.
 * Un área sin categorías no aparece en el menú (sí en Configuration › Test Benches).
 */
function MenuBancos({ vista, pestana }: { vista: Vista; pestana: (clave: string, contenido: ReactNode) => ReactNode }) {
  const [filtro, setFiltro] = usePreferencia<'ALL' | CodigoArea>('tbp_menu_area', 'ALL');
  const [plegadas, setPlegadas] = usePreferencia<Record<string, boolean>>('tbp_menu_areas_plegadas', {});
  const nombres = nombresArea(vista);
  const conCategorias = codigosArea(vista).filter((c) => vista.grupos.some((g) => normalizarArea(g.area, vista) === c));
  const elegido = filtro !== 'ALL' && !conCategorias.includes(filtro) ? 'ALL' : filtro;
  const visibles = conCategorias.filter((c) => elegido === 'ALL' || c === elegido);
  return (
    <div className="menu-bancos">
      <div className="menu-sec" data-section="planning">Test benches</div>
      {conCategorias.length > 0 && !fotoActiva() && (
        <select className="area-sel no-print" data-solo-nueva="" value={elegido} title="Show the benches of one area"
          onChange={(e) => setFiltro(e.target.value as 'ALL' | CodigoArea)}>
          <option value="ALL">All areas</option>
          {conCategorias.map((c) => <option key={c} value={c}>{nombres[c]}</option>)}
        </select>
      )}
      {visibles.map((c) => {
        const grupos = vista.grupos.filter((g) => normalizarArea(g.area, vista) === c);
        const abierta = !plegadas[c];
        const numBancos = grupos.reduce((n, g) => n + g.bancos.length, 0);
        return (
          <div key={c} className="area-menu" data-area={c}>
            <div className="area-title" data-solo-nueva="" role="button" title={abierta ? 'Collapse' : 'Expand'}
              onClick={() => setPlegadas({ ...plegadas, [c]: abierta })}>
              <span className="flecha">{abierta ? '\u25BE' : '\u25B8'}</span>{nombres[c]}
              <span className="area-num" title={`${numBancos} benches`}>{numBancos}</span>
            </div>
            {abierta && (
              <div className="area-body">
                {grupos.map((g) => (
                  <div key={g.clave}>
                    <div className="grp-title" style={{ borderLeftColor: g.color }}>{g.nombre}</div>
                    {g.bancos.map((b) => pestana(b.nombre, <><span className="dot" style={{ background: g.color }} />{b.nombre}</>))}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
