import { Icono } from '../../componentes/Icono';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, type FichaProyecto, type ImportacionOficial, type InformeCatalogoOficial } from '../../api/cliente';
import { Dialogo } from '../../componentes/Dialogo';
import { colaConfiguracion } from '../../estado/colaConfiguracion';
import { usePlanificador } from '../../estado/Planificador';
import { useAlVaciarConfiguracion } from '../../estado/useColaConfiguracion';
import { coincideBusqueda } from '../../utilidades/buscarProyectos';
import { etiquetaProyecto, nombreConNumero, numeroLargo, separarNuevo, tieneFormaNumeroNombre } from './nombresProyecto';

/*
 * 📁 Projects (renderProjects de la 4.9.4, Admin y Editor): lista compartida
 * de proyectos que alimenta el desplegable Project. Alta manual, importar un
 * .csv/.txt o pegar una columna; borrar uno o todos. La búsqueda es solo de
 * consulta y funciona también en solo lectura.
 *
 * Facturación: columna «Billing order» (BillingOrder en TestBenchProjects) con
 * la orden contable del proyecto; varias, separadas por «;». Solo la cambia un
 * Admin. Requester y línea de producto no van aquí: son de cada ensayo.
 *
 * Servidor (PostgreSQL): columnas # · Project Number · Name · Billing order. El
 * nombre ya no lleva el número; los dos se editan en la fila (Admin y Lab User)
 * y el cambio se aplica a todos los ensayos (abiertos y cerrados) que usan el
 * proyecto. La etiqueta «número - nombre» sigue siendo lo que ve el resto de la
 * aplicación. Los proyectos que aún llevan el número en el nombre se marcan.
 *
 * D70 · Catálogo oficial (servidor): «Import official Excel» lee el Excel
 * oficial (columna C Number y P Description OK), enseña una previsualización
 * (nuevos, cambios de nombre, históricos que pasan a oficiales, ambigüedades y
 * números omitidos por venir con dos descripciones) y solo importa al confirmar.
 * Solo bloquea una etiqueta que quedaría repetida con un histórico. Los proyectos oficiales
 * no se editan ni se borran a mano (solo su Billing order); los históricos
 * siguen como antes. Con catálogo oficial ya no se añaden proyectos a mano. La
 * búsqueda es por número y nombre, sin mayúsculas ni acentos, y la tabla
 * enseña como mucho MAX_FILAS filas (hay que afinar la búsqueda).
 */

/** Filas como máximo en la tabla del servidor (el catálogo oficial tiene miles). */
const MAX_FILAS = 300;

type TipoFiltro = 'todos' | 'oficiales' | 'ausentes' | 'historicos' | 'mismoNumero';

/** Contenido de un fichero en base64 (sin la cabecera «data:…;base64,»). */
function enBase64(fichero: File): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result).replace(/^data:[^,]*,/, ''));
    lector.onerror = () => rechazar(lector.error ?? new Error('No se ha podido leer el fichero.'));
    lector.readAsDataURL(fichero);
  });
}

/** parseLines: primera columna de cada línea, sin cabeceras típicas. */
export function leerLineas(texto: string): string[] {
  const salida: string[] = [];
  (texto || '').split(/\r?\n/).forEach((linea) => {
    if (!linea.trim()) return;
    const primera = linea.split(/[\t;,]/)[0].trim().replace(/^"|"$/g, '').trim();
    if (!primera) return;
    if (['project', 'projects', 'responsible', 'responsibles', 'name', 'id'].includes(primera.toLowerCase())) return;
    salida.push(primera);
  });
  return salida;
}

/** Líneas «proyecto<TAB>orden» o «proyecto;orden» (la orden es opcional). */
export function leerLineasConOrden(texto: string): { proyecto: string; orden: string }[] {
  const salida: { proyecto: string; orden: string }[] = [];
  (texto || '').split(/\r?\n/).forEach((linea) => {
    if (!linea.trim()) return;
    const sep = linea.includes('\t') ? '\t' : linea.includes(';') ? ';' : null;
    const partes = sep ? linea.split(sep) : [linea.split(',')[0]];
    const proyecto = (partes[0] ?? '').trim().replace(/^"|"$/g, '').trim();
    if (!proyecto || ['project', 'projects', 'responsible', 'responsibles', 'name', 'id'].includes(proyecto.toLowerCase())) return;
    // Solo se toma como orden algo con forma de orden (letras y números, 6 o más); varias separadas por «;».
    const resto = sep === '\t' ? (partes[1] ?? '') : partes.slice(1).join(';');
    const ordenes = resto.split(';').map((x) => x.trim().replace(/^"|"$/g, '').trim()).filter((x) => /^[A-Za-z0-9]{6,}$/.test(x));
    salida.push({ proyecto, orden: ordenes.join('; ') });
  });
  return salida;
}

export function ConfigProyectos() {
  const { soloLectura, mostrarMensaje, sesion, recargar, recargarListas } = usePlanificador();
  const esAdmin = !!sesion?.esAdmin;
  const [proyectos, setProyectos] = useState<string[] | null>(null);
  const [ordenes, setOrdenes] = useState<Record<string, string>>({});
  const [fichas, setFichas] = useState<FichaProyecto[] | undefined>();
  const [nuevo, setNuevo] = useState('');
  const [nuevoNumero, setNuevoNumero] = useState('');
  const [soloConNumero, setSoloConNumero] = useState(false);
  const [revision, setRevision] = useState(0); // vuelve a pintar los campos tras cancelar un cambio
  const [busqueda, setBusqueda] = useState('');
  const [pegado, setPegado] = useState('');
  const fichero = useRef<HTMLInputElement>(null);
  // D70: catálogo oficial.
  const [oficial, setOficial] = useState(false);
  const [importacion, setImportacion] = useState<ImportacionOficial | undefined>();
  const [tipo, setTipo] = useState<TipoFiltro>('todos');
  const [informe, setInforme] = useState<InformeCatalogoOficial | null>(null);
  const [excel, setExcel] = useState<{ nombre: string; contenido: string } | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const ficheroExcel = useRef<HTMLInputElement>(null);

  const leer = async () => {
    try {
      const c = await api.catalogos();
      setProyectos(c.projects ?? []);
      setOrdenes(c.projectOrders ?? {});
      setFichas(c.projectItems);
      setOficial(!!c.officialCatalog);
      setImportacion(c.officialImport);
    } catch (e) {
      setProyectos((p) => p ?? []);
      mostrarMensaje(e instanceof Error ? e.message : String(e));
    }
  };
  useEffect(() => { void leer(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Guardado terminado: se relee la lista (si falló, vuelve a lo que de verdad está guardado).
  const alVaciar = useCallback(() => { void leer(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAlVaciarConfiguracion(alVaciar);

  /**
   * La lista cambia en el acto y se guarda en segundo plano (cola de configuración).
   * Los bancos se envían como estén en ese momento y sin su categoría de facturación
   * (así se conserva la guardada). Las órdenes solo las envía un Admin; si no se
   * envían, el backend conserva las guardadas.
   */
  const guardar = (lista: string[], aviso?: string, nuevasOrdenes?: Record<string, string>) => {
    const base = nuevasOrdenes ?? ordenes;
    const filtradas = Object.fromEntries(lista.filter((p) => (base[p] ?? '').trim()).map((p) => [p, base[p].trim()]));
    setProyectos(lista);
    if (esAdmin) setOrdenes(filtradas);
    // Id de cada proyecto que ve esta pantalla: si otra persona lo ha renombrado mientras tanto,
    // se envía con su nombre actual (si no, el guardado lo borraría y lo crearía de nuevo con el antiguo).
    const idPorEtiqueta = new Map((fichas ?? []).map((f) => [f.label, f.id] as const));
    colaConfiguracion.encolar({
      clave: 'proyectos',
      fusionable: true,
      ejecutar: async () => {
        const c = await api.catalogos();
        const bancos = (c.benches ?? []).map(({ equipmentType: _sinCategoria, ...b }) => b);
        const actual = new Map((c.projectItems ?? []).map((f) => [f.id, f.label] as const));
        const vigente = (p: string) => { const id = idPorEtiqueta.get(p); return (id && actual.get(id)) || p; };
        const enviar = lista.map(vigente);
        const ordenesVigentes = Object.fromEntries(Object.entries(filtradas).map(([p, o]) => [vigente(p), o]));
        await api.guardarCatalogos(enviar, bancos, esAdmin ? ordenesVigentes : undefined);
      },
    });
    if (aviso) window.alert(aviso);
  };
  const anadirVarios = (nuevos: { proyecto: string; orden: string }[], aviso: (n: number) => string) => {
    const lista = [...(proyectos ?? [])];
    const conOrdenes = { ...ordenes };
    let n = 0;
    nuevos.forEach(({ proyecto: v, orden }) => {
      if (!lista.includes(v)) { lista.push(v); n++; }
      if (esAdmin && orden) conOrdenes[v] = orden;
    });
    void guardar(lista, aviso(n), conOrdenes);
  };
  const cambiarOrden = (p: string, valor: string) => {
    const v = valor.split(/[;\n]+/).map((x) => x.trim()).filter(Boolean).join('; ');
    if (v === (ordenes[p] ?? '')) return;
    void guardar(proyectos ?? [], undefined, { ...ordenes, [p]: v });
  };
  /** Alta en el servidor: número (formato largo) y nombre por separado. */
  const anadirServidor = () => {
    const nombre = nuevo.trim();
    const numero = numeroLargo(nuevoNumero);
    if (!nombre) return;
    if (tieneFormaNumeroNombre(nombre) || nombreConNumero(nombre)) { window.alert('Write the number in Project Number, not in the name.'); return; }
    if (numero && !/^[0-9]{1,40}$/.test(numero)) { window.alert('The project number can only contain digits.'); return; }
    if ((fichas ?? []).some((f) => f.name === nombre)) { window.alert(`There is already a project called \u00ab${nombre}\u00bb.`); return; }
    const etiqueta = etiquetaProyecto(nombre, numero);
    setNuevo('');
    setNuevoNumero('');
    if (!(proyectos ?? []).includes(etiqueta)) void guardar([etiqueta, ...(proyectos ?? [])]);
  };
  /** Cambio de nombre y/o número en la fila: el backend lo aplica también a los ensayos que usan el proyecto. */
  const editar = (f: FichaProyecto, cambio: { name?: string; number?: string }) => {
    const nombre = (cambio.name ?? f.name).trim();
    const numero = numeroLargo(cambio.number ?? f.number);
    if (nombre === f.name && numero === f.number) { setRevision((r) => r + 1); return; }
    const rechazar = (texto: string) => { window.alert(texto); setRevision((r) => r + 1); };
    const otros = (fichas ?? []).filter((o) => o.id !== f.id);
    if (!nombre) return rechazar('The project needs a name.');
    if (nombre !== f.name && tieneFormaNumeroNombre(nombre)) return rechazar('Write the number in Project Number, not in the name.');
    if (numero && !/^[0-9]{1,40}$/.test(numero)) return rechazar('The project number can only contain digits.');
    if (otros.some((o) => o.name === nombre)) return rechazar(`There is already a project called \u00ab${nombre}\u00bb.`);
    const etiqueta = etiquetaProyecto(nombre, numero);
    if (etiqueta !== f.label && otros.some((o) => o.label === etiqueta)) return rechazar(`There is already a project \u00ab${etiqueta}\u00bb.`);
    if (etiqueta !== f.label && !window.confirm(`Change \u00ab${f.label}\u00bb to \u00ab${etiqueta}\u00bb?\n\n`
      + 'Every test (open and closed) that uses this project will be updated.')) {
      setRevision((r) => r + 1);
      return;
    }
    const anterior = { nombre: f.name, numero: f.number };
    setFichas((l) => l?.map((o) => (o.id === f.id ? { ...o, name: nombre, number: numero, label: etiqueta, numberInName: nombreConNumero(nombre) } : o)));
    if (etiqueta !== f.label) {
      setProyectos((l) => l?.map((p) => (p === f.label ? etiqueta : p)) ?? l);
      setOrdenes((o) => {
        if (o[f.label] === undefined) return o;
        const n = { ...o, [etiqueta]: o[f.label] };
        delete n[f.label];
        return n;
      });
    }
    colaConfiguracion.encolar({
      clave: 'proyecto-' + f.id,
      fusionable: false,
      ejecutar: async () => {
        const r = await api.editarProyecto(f.id, nombre, numero, anterior.nombre, anterior.numero);
        if (r.tests) {
          mostrarMensaje(`Project updated to \u00ab${r.label}\u00bb: ${r.tests} test(s) updated.`);
        }
      },
    });
  };
  /** D70: lee el Excel elegido y pide la previsualización (no se escribe nada). */
  const previsualizar = async (f: File) => {
    if (!/\.xlsx$/i.test(f.name)) { window.alert('Choose the official Excel file (.xlsx).'); return; }
    if (colaConfiguracion.pendiente()) { window.alert('Some project changes are still being saved. Try again in a moment.'); return; }
    setTrabajando(true);
    try {
      const contenido = await enBase64(f);
      const r = await api.previsualizarCatalogoOficial(f.name, contenido);
      setExcel({ nombre: f.name, contenido });
      setInforme(r);
    } catch (e) {
      mostrarMensaje(e instanceof Error ? e.message : String(e));
    } finally {
      setTrabajando(false);
    }
  };
  /** D70: importa lo previsualizado (el backend comprueba que nada ha cambiado desde entonces). */
  const importar = async () => {
    if (!informe || !excel || informe.bloqueado) return;
    if (!window.confirm(`Import the official catalog from \u00ab${excel.nombre}\u00bb?\n\n${informe.recuentos.crear} new, `
      + `${informe.recuentos.actualizar} renamed, ${informe.recuentos.conciliar} historic project(s) become official and `
      + `${informe.recuentos.ensayos} test(s) will get the official project label.`)) return;
    setTrabajando(true);
    try {
      const r = await api.importarCatalogoOficial(excel.nombre, excel.contenido, informe.huella);
      setInforme(r);
      setExcel(null);
      await leer();
      await recargarListas();
      await recargar();
      mostrarMensaje(r.resultado === 'IMPORTADO'
        ? `Official catalog imported: ${r.recuentos.crear} new, ${r.recuentos.actualizar} renamed, ${r.recuentos.conciliar} historic `
          + `project(s) now official, ${r.ensayosActualizados ?? 0} test(s) updated.`
        : 'The official catalog was already up to date: nothing changed.');
    } catch (e) {
      mostrarMensaje(e instanceof Error ? e.message : String(e));
    } finally {
      setTrabajando(false);
    }
  };

  if (proyectos === null) return <div className="sec"><h2><Icono nombre="folder" /> Projects</h2><div className="hint">Loading&hellip;</div></div>;
  const q = busqueda.toLowerCase();
  const porEtiqueta = new Map((fichas ?? []).map((f) => [f.label, f] as const));
  const conNumeroEnNombre = fichas ? proyectos.filter((p) => !porEtiqueta.get(p)?.official && nombreConNumero(porEtiqueta.get(p)?.name ?? p)).length : 0;
  // D70: en el servidor se busca por número y nombre sin mayúsculas ni acentos; fuera de él, como siempre.
  const pasaTipo = (f: FichaProyecto | undefined) => tipo === 'todos'
    || (tipo === 'oficiales' && !!f?.official) || (tipo === 'ausentes' && !!f?.official && !f.inLastCatalog)
    || (tipo === 'historicos' && !f?.official) || (tipo === 'mismoNumero' && !!f?.sameNumberAsOfficial);
  const visibles = proyectos.filter((p) => {
    const f = porEtiqueta.get(p);
    if (fichas ? !coincideBusqueda(busqueda, f?.number ?? '', f?.name ?? '', p) : q && !p.toLowerCase().includes(q)) return false;
    return (!soloConNumero || (!f?.official && nombreConNumero(f?.name ?? p))) && (!fichas || pasaTipo(f));
  });
  const numOficiales = fichas ? fichas.filter((f) => f.official).length : 0;
  const numAusentes = fichas ? fichas.filter((f) => f.official && !f.inLastCatalog).length : 0;
  const numMismoNumero = fichas ? fichas.filter((f) => f.sameNumberAsOfficial).length : 0;
  const filtrado = !!q || (!!fichas && tipo !== 'todos') || soloConNumero;
  // D62: solo un Admin o un Lab User cambia la lista; un Editor solo la ve.
  const puedeEditar = (esAdmin || sesion?.rol === 'labuser') && !soloLectura;
  const bloqueado = !puedeEditar;

  const celdaOrden = (p: string) => (
    <td data-orden={p} data-solo-nueva="">
      {esAdmin && !soloLectura ? (
        <input className="f" key={`${p}|${ordenes[p] ?? ''}`} defaultValue={ordenes[p] ?? ''} placeholder="463B…" disabled={bloqueado}
          style={{ minWidth: 220 }} onBlur={(e) => cambiarOrden(p, e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
      ) : <span style={{ color: ordenes[p] ? undefined : 'var(--muted)' }}>{ordenes[p] || '\u2014'}</span>}
    </td>
  );
  // Servidor: # · Project Number · Name · (Type) · Billing order. Una fila recién añadida (aún sin id) no se edita hasta guardarse.
  // D70: los oficiales no se editan ni se borran (solo su Billing order); la columna Type aparece con catálogo oficial.
  const tablaServidor = () => (
    <div className="card" style={{ maxHeight: '52vh', overflow: 'auto', padding: 0 }}>
      <table className="lst" id="proj-tabla">
        <thead><tr><th>#</th><th>Project Number</th><th>Name</th>{oficial && <th>Type</th>}<th>Billing order</th><th /></tr></thead>
        <tbody>
          {visibles.length ? visibles.slice(0, MAX_FILAS).map((p, i) => {
            const f: FichaProyecto = porEtiqueta.get(p) ?? { id: 0, label: p, ...(() => { const x = separarNuevo(p); return { name: x.nombre, number: x.numero }; })() };
            const editable = puedeEditar && f.id > 0 && !f.official;
            const aviso = !f.official && nombreConNumero(f.name);
            return (
              <tr key={p} data-proyecto={f.id || undefined} data-oficial={f.official ? '' : undefined}>
                <td style={{ color: 'var(--muted)' }}>{i + 1}</td>
                <td>{editable ? <input className="f" aria-label={'Project Number: ' + p} style={{ width: 130 }} inputMode="numeric"
                  key={`n|${f.id}|${f.number}|${revision}`} defaultValue={f.number}
                  onBlur={(e) => editar(f, { number: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /> : (f.number || '\u2014')}</td>
                <td><div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{editable ? <input className="f" aria-label={'Name: ' + p} style={{ minWidth: 320, flex: 1 }}
                  key={`t|${f.id}|${f.name}|${revision}`} defaultValue={f.name}
                  title={aviso ? 'The name still includes the number: move it to Project Number.' : undefined}
                  onBlur={(e) => editar(f, { name: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /> : f.name}
                  {aviso && <span title="The name still includes the number: move it to Project Number."><Icono nombre="alert" /></span>}
                </div></td>
                {oficial && <td>{f.official
                  ? <><span className="tag-proj oficial" title="Official catalog: updated only by importing the official Excel">Official</span>
                    {!f.inLastCatalog && <> <span className="tag-proj ausente" title="Kept, but it was not in the last official Excel imported">not in last Excel</span></>}</>
                  : <><span className="tag-proj" title="Historic project: not in the official catalog. New assignments must use an official project.">Historic</span>
                    {f.sameNumberAsOfficial && <> <span className="tag-proj ausente" title="An official project has the same number: review it (its tests keep this project until changed)">same number as an official</span></>}</>}
                </td>}
                {celdaOrden(p)}
                <td style={{ textAlign: 'right' }}>
                  {puedeEditar && !f.official && <button className="icbtn del" title="Delete" onClick={() => void guardar(proyectos.filter((x) => x !== p))}><Icono nombre="trash" titulo="trash" /></button>}
                </td>
              </tr>
            );
          }) : <tr><td colSpan={oficial ? 6 : 5} className="empty">No projects.</td></tr>}
          {visibles.length > MAX_FILAS && (
            <tr><td colSpan={oficial ? 6 : 5} className="empty" id="proj-mas">Showing {MAX_FILAS} of {visibles.length}: search by number or name to find the rest.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );

  /** D70: bloque del catálogo oficial (solo servidor): estado, importar el Excel y filtro por tipo. */
  const bloqueOficial = () => (
    <div className="card" id="proj-oficial" data-solo-nueva="" style={{ padding: '10px 12px', marginBottom: 10 }}>
      <div className="tools" style={{ margin: 0, flexWrap: 'wrap' }}>
        <b>Official catalog</b>
        <span className="hint" style={{ margin: 0 }}>
          {oficial
            ? <>{numOficiales} official{numAusentes ? ` (${numAusentes} not in the last Excel)` : ''} &middot; {proyectos.length - numOficiales} historic
              {importacion && <> &middot; last import {new Date(importacion.when).toLocaleString()}{importacion.user ? ` by ${importacion.user}` : ''}{importacion.file ? ` (${importacion.file})` : ''}</>}</>
            : 'Not imported yet: projects work as before. Import the official Excel (column C Number, column P Description OK).'}
        </span>
        {puedeEditar && (
          <button className="btn sm" id="proj-importar-oficial" disabled={trabajando} style={{ marginLeft: 'auto' }}
            onClick={() => ficheroExcel.current?.click()}>{trabajando ? 'Reading\u2026' : '\u2B06 Import official Excel'}</button>
        )}
        <input ref={ficheroExcel} type="file" accept=".xlsx" style={{ display: 'none' }} onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void previsualizar(f);
        }} />
      </div>
      {oficial && (
        <div className="tools" style={{ margin: '8px 0 0' }}>
          <span className="hint" style={{ margin: 0 }}>Show:</span>
          <select className="f" id="proj-tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoFiltro)}>
            <option value="todos">All projects</option>
            <option value="oficiales">Official</option>
            <option value="ausentes">Official not in the last Excel ({numAusentes})</option>
            <option value="historicos">Historic</option>
            <option value="mismoNumero">Historic with the number of an official ({numMismoNumero})</option>
          </select>
          <span className="hint" style={{ margin: 0 }}>Official projects are read-only (only their Billing order can change). New tests and project changes use official projects.</span>
        </div>
      )}
    </div>
  );

  return (
    <div className="sec" id="config-proyectos">
      <h2><Icono nombre="folder" /> Projects</h2>
      <div className="hint">{fichas && oficial
        ? 'Shared project list feeding the Project selector in every bench: the official catalog (from the official Excel) and the historic projects.'
        : 'Shared project list feeding the Project dropdown in every bench. Add manually, import a .csv/.txt or paste a column.'}</div>
      {/* data-solo-nueva: lo que la 4.9.4 no tiene (facturación); el laboratorio de paridad lo deja fuera (D38). */}
      <div className="hint" data-solo-nueva=""><b>Billing order</b>: accounting order used by Billing (several separated by ;). Only an Admin can
        change it; you can paste &laquo;project&raquo; and &laquo;order&raquo; as two columns (tab or ;).</div>
      {!puedeEditar && (
        <div className="hint" id="proj-solo-ver"><Icono nombre="info" /> View only: only an Admin or a Lab User can add, import or delete projects.</div>
      )}
      {fichas && bloqueOficial()}
      {puedeEditar && !(fichas && oficial) ? <><div className="tools">
        {fichas && <input className="f" id="proj-new-number" placeholder="Project Number" style={{ width: 150 }} value={nuevoNumero}
          inputMode="numeric" disabled={bloqueado} data-solo-nueva="" onChange={(e) => setNuevoNumero(e.target.value)} />}
        <input className="f" id="proj-new" placeholder={fichas ? 'Name (without the number)...' : 'New project...'} style={{ minWidth: 300 }}
          value={nuevo} disabled={bloqueado} onChange={(e) => setNuevo(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && fichas) anadirServidor(); }} />
        <button className="btn sm" disabled={bloqueado} onClick={() => {
          if (fichas) { anadirServidor(); return; }
          const v = nuevo.trim();
          if (!v) return;
          setNuevo('');
          if (!proyectos.includes(v)) void guardar([v, ...proyectos]);
        }}><Icono nombre="plus" /> Add</button>
        <button className="btn ghost sm" disabled={bloqueado} onClick={() => fichero.current?.click()}>&#11014; Import CSV/TXT</button>
        <input ref={fichero} id="proj-file" type="file" accept=".csv,.txt" style={{ display: 'none' }} onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          if (/\.xlsx?$/i.test(f.name)) { window.alert('Please save the Excel as .csv first, then import it here.'); return; }
          void f.text().then((t) => anadirVarios(leerLineasConOrden(t), (n) => `${n} items imported.`));
        }} />
        <input className="f" id="proj-search" placeholder="Search..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
          style={{ marginLeft: 'auto', minWidth: 200 }} />
        <button className="btn ghost sm" disabled={bloqueado} onClick={() => { if (window.confirm('Clear the whole list?')) void guardar([]); }}><Icono nombre="trash" /> Clear all</button>
      </div>
      <textarea id="proj-paste" placeholder="Paste a table/column here (one project per line) then press Add pasted" value={pegado}
        disabled={bloqueado} onChange={(e) => setPegado(e.target.value)} />
      <div className="tools">
        <button className="btn sm" disabled={bloqueado} onClick={() => { const t = pegado; setPegado(''); anadirVarios(leerLineasConOrden(t), (n) => `${n} added.`); }}><Icono nombre="plus" /> Add pasted</button>
        <span className="hint">{proyectos.length} projects{q ? ` \u00b7 ${visibles.length} shown` : ''}</span>
      </div></> : (
        <div className="tools">
          <input className="f" id="proj-search" placeholder={fichas ? 'Search by number or name...' : 'Search...'} value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)} style={{ minWidth: 260 }} />
          <span className="hint">{proyectos.length} projects{filtrado ? ` \u00b7 ${visibles.length} shown` : ''}</span>
          {fichas && oficial && puedeEditar && (
            <span className="hint" id="proj-sin-altas">New projects come only from the official Excel. Historic projects can still be renamed or deleted.</span>
          )}
        </div>
      )}
      {fichas && conNumeroEnNombre > 0 && (
        <div className="hint" id="proj-con-numero" data-solo-nueva=""><Icono nombre="alert" /> {conNumeroEnNombre} project(s) still have the number in
          the name. Move it to <b>Project Number</b> and leave only the name: tests are updated automatically.{' '}
          <button className="btn ghost sm" onClick={() => setSoloConNumero((v) => !v)}>{soloConNumero ? 'Show all' : 'Show them'}</button>
        </div>
      )}
      {informe && <InformeOficial informe={informe} fichero={excel?.nombre ?? informe.fichero} trabajando={trabajando}
        onImportar={() => void importar()} onCerrar={() => { setInforme(null); setExcel(null); }} />}
      {fichas ? tablaServidor() : <div className="card" style={{ maxHeight: '52vh', overflow: 'auto', padding: 0 }}>
        <table className="lst">
          <thead><tr><th>#</th><th>Project</th><th data-solo-nueva="">Billing order</th><th /></tr></thead>
          <tbody>
            {visibles.length ? visibles.map((p, i) => (
              <tr key={p}>
                <td style={{ color: 'var(--muted)' }}>{i + 1}</td><td>{p}</td>
                {celdaOrden(p)}
                <td style={{ textAlign: 'right' }}>
                  {puedeEditar && <button className="icbtn del" title="Delete" onClick={() => void guardar(proyectos.filter((x) => x !== p))}><Icono nombre="trash" titulo="trash" /></button>}
                </td>
              </tr>
            )) : <tr><td colSpan={4} className="empty">No projects.</td></tr>}
          </tbody>
        </table>
      </div>}
    </div>
  );
}

/** D70: previsualización (o resultado) de la importación del Excel oficial. */
function InformeOficial({ informe, fichero, trabajando, onImportar, onCerrar }: {
  informe: InformeCatalogoOficial;
  fichero: string;
  trabajando: boolean;
  onImportar: () => void;
  onCerrar: () => void;
}) {
  const r = informe.recuentos;
  const importado = informe.resultado === 'IMPORTADO';
  const sinCambios = informe.resultado === 'SIN_CAMBIOS';
  const fila = (texto: string, valor: number, clase?: string) => (
    <tr className={clase}><td>{texto}</td><td style={{ textAlign: 'right' }}><b>{valor}</b></td></tr>
  );
  const lista = <T,>(titulo: string, elementos: T[], total: number, pintar: (x: T, i: number) => ReactNode, abierto = false) => (
    total > 0 ? (
      <details open={abierto} style={{ margin: '6px 0' }}>
        <summary>{titulo} ({total}){total > elementos.length ? ` \u00b7 first ${elementos.length}` : ''}</summary>
        <ul style={{ margin: '4px 0 0', maxHeight: 220, overflow: 'auto' }}>{elementos.map(pintar)}</ul>
      </details>
    ) : null
  );
  const candidatos = (c: { id: number; etiqueta: string; ensayos: number }[]) => c.map((x) => `#${x.id} \u00ab${x.etiqueta}\u00bb (${x.ensayos} test(s))`).join('; ');
  return (
    <Dialogo abierto ancho="xwide" onCerrar={trabajando ? undefined : onCerrar}>
      <h3 style={{ marginTop: 0 }}>{importado ? 'Official catalog imported' : 'Official catalog preview'}</h3>
      <div className="hint" style={{ marginTop: 0 }}>{fichero}{informe.hoja ? ` \u00b7 sheet \u00ab${informe.hoja}\u00bb` : ''} &middot; only column C (Number) and column P (Description OK) are used.</div>
      {informe.bloqueado && (
        <div className="hint" id="proj-oficial-bloqueado" style={{ color: 'var(--danger)', fontWeight: 600 }}>
          &#9940; Import blocked: some official labels would repeat historic projects (listed below). Rename or delete those historic projects and preview again. Nothing has been changed.
        </div>
      )}
      {sinCambios && <div className="hint"><Icono nombre="check" /> The official catalog is already up to date with this file: importing it again changes nothing.</div>}
      {importado && <div className="hint" style={{ color: 'var(--ok)' }}><Icono nombre="check" /> Imported. {informe.ensayosActualizados ?? 0} test(s) now show the official project label.</div>}
      <div style={{ maxHeight: '62vh', overflow: 'auto', fontSize: 13 }}>
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <table className="lst" style={{ minWidth: 300, width: 'auto', flex: 1 }}><tbody>
          {fila('Rows read', r.filas)}
          {fila('Official numbers', r.numeros)}
          {fila('Identical duplicate rows grouped', r.filasAgrupadas)}
          {fila('Numbers with two or more descriptions (omitted)', r.conflictos, r.conflictos ? 'proj-aviso' : undefined)}
          {fila('Rows without number or name (omitted)', r.invalidas, r.invalidas ? 'proj-aviso' : undefined)}
          {fila('Excel rows not imported', r.filasOmitidas, r.filasOmitidas ? 'proj-aviso' : undefined)}
          {r.oficialesOmitidos > 0 && fila('Official projects kept unchanged (number omitted)', r.oficialesOmitidos, 'proj-aviso')}
          {fila('Repeated labels (blocking)', r.bloqueos, r.bloqueos ? 'proj-mal' : undefined)}
        </tbody></table>
        <table className="lst" style={{ minWidth: 300, width: 'auto', flex: 1 }}><tbody>
          {fila('New official projects', r.crear)}
          {fila('Renamed (new description)', r.actualizar)}
          {fila('Historic projects that become official', r.conciliar)}
          {fila('Back in the catalog', r.vuelven)}
          {fila('Not in this file (kept)', r.ausentes + r.yaAusentes)}
          {fila('Unchanged', r.sinCambios)}
          {fila('Tests that get the official label', r.ensayos)}
          {fila('Ambiguous matches (not resolved)', r.ambiguos, r.ambiguos ? 'proj-aviso' : undefined)}
          {fila('Same name only (not resolved)', r.porNombre, r.porNombre ? 'proj-aviso' : undefined)}
          {fila('Historic projects kept', r.historicos)}
        </tbody></table>
      </div>
      {lista('Omitted: numbers with two or more descriptions (fix them in the official list)', informe.conflictos, r.conflictos, (c, i) => (
        <li key={i}><b>{c.numero}</b>: {c.variantes.map((v) => `\u00ab${v.nombre}\u00bb (row ${v.filas.join(', ')})`).join(' / ')}</li>), true)}
      {lista('Omitted: rows without number or name', informe.invalidas, r.invalidas, (x, i) => (
        <li key={i}>Row {x.fila}: {x.motivo}{x.descripcion ? ` \u00b7 \u00ab${x.descripcion}\u00bb` : ''}</li>), true)}
      {lista('Repeated labels', informe.bloqueos, r.bloqueos, (x, i) => <li key={i}>{x}</li>, true)}
      {lista('Ambiguous matches (kept as they are; review them)', informe.ambiguos, r.ambiguos, (a, i) => (
        <li key={i}><b>{a.numero}</b> {a.nombre}: {a.nota} {candidatos(a.candidatos)}</li>), !informe.bloqueado)}
      {lista('Same name only (not merged)', informe.porNombre, r.porNombre, (a, i) => (
        <li key={i}><b>{a.numero}</b> {a.nombre}: {candidatos(a.candidatos)}</li>))}
      {lista('Historic projects that become official', informe.conciliar, r.conciliar, (c, i) => (
        <li key={i}>#{c.id} &laquo;{c.antes}&raquo; &rarr; &laquo;{c.despues}&raquo; ({c.motivo}; {c.ensayos} test(s))</li>))}
      {lista('Renamed', informe.actualizar, r.actualizar, (c, i) => (
        <li key={i}>&laquo;{c.antes}&raquo; &rarr; &laquo;{c.despues}&raquo; ({c.ensayos} test(s))</li>))}
      {lista('New official projects', informe.crear, r.crear, (c, i) => <li key={i}>{c.etiqueta}</li>)}
      {lista('Not in this file (kept, marked \u00abnot in last Excel\u00bb)', informe.ausentes, r.ausentes, (p, i) => <li key={i}>{p.etiqueta}</li>)}
      {lista('Identical duplicate rows grouped', informe.agrupadas, r.agrupadas, (g, i) => (
        <li key={i}><b>{g.numero}</b> {g.nombre} (rows {g.filas.join(', ')})</li>))}
      </div>
      <div className="tools" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
        <button className="btn ghost" disabled={trabajando} onClick={onCerrar}>{importado || sinCambios || informe.bloqueado ? 'Close' : 'Cancel'}</button>
        {!importado && !sinCambios && !informe.bloqueado && (
          <button className="btn" id="proj-confirmar-oficial" disabled={trabajando} onClick={onImportar}>
            {trabajando ? 'Importing\u2026' : 'Confirm import'}
          </button>
        )}
      </div>
    </Dialogo>
  );
}
