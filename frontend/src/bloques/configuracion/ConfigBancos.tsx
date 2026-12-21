import { Icono } from '../../componentes/Icono';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/cliente';
import { apiFacturacion } from '../../api/facturacion';
import type { BancoCatalogo } from '../../api/tipos';
import { colaConfiguracion } from '../../estado/colaConfiguracion';
import { usePlanificador } from '../../estado/Planificador';
import { useAlVaciarConfiguracion } from '../../estado/useColaConfiguracion';
import { areasDe, nombresArea, normalizarArea, type CodigoArea, type DefinicionArea } from '../../utilidades/areas';
import { GestorAreas } from './GestorAreas';

/*
 * 🔧 Test Benches (renderBenchesCfg de la 4.9.4, solo Admin): categorías y
 * bancos. Renombrar un banco conserva sus ensayos; borrar un banco o una
 * categoría con bancos borra sus ensayos (con confirmación, como en la 4.9.4).
 * Cada cambio se ve en el acto y se guarda en segundo plano (cola de configuración):
 * lista de bancos y, si hace falta, ensayos. Si el guardado falla se avisa y la
 * pantalla vuelve a lo guardado.
 *
 * Facturación: columna «Equipment Type» (EquipmentType en TestBenchBenches): el
 * Equipment Type del banco, que da la tarifa y la regla de cálculo de sus tareas
 * (los Equipment Types se mantienen en Billing › Configuration).
 *
 * Áreas: arriba, el gestor de áreas (D56: alta, nombre, orden y baja con
 * PostgreSQL); debajo, las categorías de cada área en el orden de las áreas.
 */

interface Categoria { key: string; name: string; dot: string; area: CodigoArea; benches: { name: string; org: string }[] }

/** slugKey de la 4.9.4: clave a partir del nombre con un sufijo aleatorio. */
const claveDe = (s: string) => `${(s || 'grp').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')}_${Math.random().toString(36).slice(2, 5)}`;

/** Organización fija del área (null = se elige banco a banco). */
const fijaDe = (areas: DefinicionArea[], area: CodigoArea) => areas.find((a) => a.clave === area)?.organizacionFija ?? null;

/** Organización que se guarda: la fija del área o la elegida (BW / CTAG) en un área banco a banco. */
const orgDe = (areas: DefinicionArea[], area: CodigoArea, org: string) => fijaDe(areas, area) ?? (org === 'CTAG' ? 'CTAG' : 'BW');

/** Categorías juntas por área, en el orden de las áreas (dentro de cada área, el orden que tienen). */
const ordenarPorArea = (areas: DefinicionArea[], categorias: Categoria[]) =>
  areas.flatMap((a) => categorias.filter((g) => g.area === a.clave));

/** cfgSnapshot: una fila por banco, en orden, con su categoría, área y organización (y su categoría de facturación). */
function instantanea(areas: DefinicionArea[], categorias: Categoria[], facturacion?: Record<string, string>): BancoCatalogo[] {
  let seq = 0;
  return ordenarPorArea(areas, categorias).flatMap((g) => g.benches.map((b) => ({ name: b.name, groupKey: g.key, groupName: g.name, dot: g.dot,
    org: orgDe(areas, g.area, b.org), area: g.area, seq: ++seq,
    ...(facturacion ? { equipmentType: facturacion[b.name] ?? '' } : {}) })));
}

const estiloSelect = { padding: 6, borderRadius: 6, background: 'var(--navy)', color: 'var(--text)', border: '1px solid var(--line)', fontSize: 12 };

export function ConfigBancos() {
  const { vista, soloLectura } = usePlanificador();
  // Caja «New category» de cada área.
  const [nuevaCategoria, setNuevaCategoria] = useState<Record<string, string>>({});
  const [colorCategoria, setColorCategoria] = useState<Record<string, string>>({});
  const [nuevos, setNuevos] = useState<Record<string, string>>({});
  const [version, setVersion] = useState(0); // vuelve a pintar las cajas de texto si un cambio no se aplica (solo las cajas: remontar los bloques enteros hacía saltar la página arriba)
  // Categorías recién creadas sin bancos: como en la 4.9.4, solo existen en esta
  // pantalla hasta que se les añade un banco (la lista compartida es de bancos).
  const [vacias, setVacias] = useState<Categoria[]>([]);
  // Lo que se ve mientras el guardado va en segundo plano (como pushConfig de la 4.9.4).
  // alias: nombre nuevo → nombre con el que el servidor conoce el banco (para contar sus ensayos).
  const [local, setLocal] = useState<{ categorias: Categoria[]; alias: Record<string, string> } | null>(null);
  // Categoría de facturación de cada banco (lista compartida) y categorías disponibles (Billing › Configuration).
  const [facturacion, setFacturacion] = useState<Record<string, string> | null>(null);
  const [categoriasFact, setCategoriasFact] = useState<string[]>([]);
  const leerFacturacion = () => {
    api.catalogos().then((c) => setFacturacion(Object.fromEntries((c.benches ?? []).map((b) => [b.name, String(b.equipmentType ?? '')]))))
      .catch(() => setFacturacion(null));
    apiFacturacion.tiposEquipo().then((d) => setCategoriasFact([...new Set(d.tipos.map((t) => t.titulo))].sort((a, b) => a.localeCompare(b))))
      .catch(() => setCategoriasFact([]));
  };
  useEffect(leerFacturacion, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Guardado terminado (la vista ya está recargada): se suelta la copia local y se relee la facturación.
  const alVaciar = useCallback(() => {
    setLocal(null);
    setVersion((v) => v + 1);
    leerFacturacion();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAlVaciarConfiguracion(alVaciar);
  const [seleccion, seleccionar] = useState<{ area: CodigoArea; categoria?: string; banco?: string }>();
  const [busqueda, buscar] = useState('');
  useEffect(() => {
    if (seleccion?.banco) {
      document.querySelector<HTMLElement>('#config-bancos .bc-hit')?.scrollIntoView({ block: 'nearest' });
    }
  }, [seleccion]);
  if (!vista) return null;

  const areas = areasDe(vista);
  const delServidor: Categoria[] = vista.grupos.map((g) => ({
    key: g.clave, name: g.nombre, dot: g.color, area: normalizarArea(g.area, vista), benches: g.bancos.map((b) => ({ name: b.nombre, org: b.organizacion })),
  }));
  const nombres = nombresArea(vista);
  const categorias: Categoria[] = local?.categorias
    ?? [...delServidor, ...vacias.filter((v) => !delServidor.some((g) => g.key === v.key))];
  const alias = local?.alias ?? {};
  const todos = new Set(categorias.flatMap((g) => g.benches.map((b) => b.name)));
  const ensayos = (b: string) => vista.bancos[alias[b] ?? b] ?? [];
  const activos = (b: string) => ensayos(b).filter((f) => !f.cerrado).length;
  const total = (b: string) => ensayos(b).length;
  const bloqueado = soloLectura;

  /**
   * La pantalla cambia en el acto y el guardado va a la cola (en segundo plano,
   * en orden). Si falla, se avisa y la pantalla vuelve a lo guardado.
   */
  const guardar = (nuevas: Categoria[], renombrados: Record<string, string> = {}, nuevaFacturacion?: Record<string, string>) => {
    nuevas = ordenarPorArea(areas, nuevas);
    setVacias(nuevas.filter((g) => !g.benches.length).map((g) => ({ ...g, benches: [] })));
    if (JSON.stringify(instantanea(areas, nuevas)) === JSON.stringify(instantanea(areas, categorias))
      && !Object.keys(renombrados).length && !nuevaFacturacion) {
      setLocal(local ? { ...local, categorias: nuevas } : null);
      return; // solo cambian categorías vacías: no hay nada que guardar
    }
    // Categoría de facturación: un banco renombrado conserva la suya.
    let fact: Record<string, string> | undefined = nuevaFacturacion ?? (facturacion ? { ...facturacion } : undefined);
    if (fact) {
      fact = { ...fact };
      Object.entries(renombrados).forEach(([a, n]) => { if (fact && fact[a] !== undefined) { fact[n] = fact[a]; delete fact[a]; } });
      setFacturacion(fact);
    }
    const nuevoAlias = { ...alias };
    Object.entries(renombrados).forEach(([a, n]) => { nuevoAlias[n] = alias[a] ?? a; delete nuevoAlias[a]; });
    setLocal({ categorias: nuevas, alias: nuevoAlias });
    const bancos = instantanea(areas, nuevas, fact);
    colaConfiguracion.encolar({
      clave: 'bancos',
      fusionable: !Object.keys(renombrados).length,
      ejecutar: async () => {
        // Los proyectos se guardan tal como están en ese momento: aquí solo cambian los bancos.
        const catalogo = await api.catalogos();
        await api.guardarBancos(catalogo.projects ?? [], bancos, renombrados);
      },
    });
  };
  const copia = () => categorias.map((g) => ({ ...g, benches: g.benches.map((b) => ({ ...b })) }));

  const anadirCategoria = (area: CodigoArea) => {
    const v = (nuevaCategoria[area] || '').trim();
    if (!v) return;
    seleccionar({ area, categoria: claveDe(v) });
    setNuevaCategoria({ ...nuevaCategoria, [area]: '' });
    void guardar([...copia(), { key: claveDe(v), name: v, dot: colorCategoria[area] || '#23BCA3', area, benches: [] }]);
  };
  /** Pasa la categoría (con sus bancos) a otra área; va al final de esa área. */
  const moverCategoriaAArea = (gi: number, area: CodigoArea) => {
    const g = categorias[gi];
    if (g.area === area) return;
    const fija = fijaDe(areas, area);
    const aviso = fija ? `Its benches will be organisation ${fija}.` : 'Its benches will be BW unless they were CTAG; you can change it afterwards.';
    if (!window.confirm(`Move category "${g.name}" (${g.benches.length} bench(es)) to ${nombres[area]}? ${aviso}`)) { setVersion((n) => n + 1); return; }
    const c = copia();
    const [movida] = c.splice(gi, 1);
    movida.area = area;
    movida.benches = movida.benches.map((b) => ({ ...b, org: orgDe(areas, area, b.org) }));
    c.push(movida);
    seleccionar({ area, categoria: movida.key });
    void guardar(c);
  };
  const cambiarCategoria = (gi: number, cambio: Partial<Categoria>) => {
    const c = copia();
    c[gi] = { ...c[gi], ...cambio };
    void guardar(c);
  };
  /** ▲/▼ de categoría: dentro de su área (salta las categorías de otras áreas). */
  const moverCategoria = (gi: number, d: number) => {
    const c = copia();
    let ni = gi + d;
    while (ni >= 0 && ni < c.length && c[ni].area !== c[gi].area) ni += d;
    if (ni < 0 || ni >= c.length) return;
    [c[gi], c[ni]] = [c[ni], c[gi]];
    void guardar(c);
  };
  const borrarCategoria = (gi: number) => {
    const g = categorias[gi];
    const nt = g.benches.reduce((s, b) => s + total(b.name), 0);
    if (!window.confirm(`Delete category "${g.name}"${g.benches.length ? ` and its ${g.benches.length} bench(es)${nt ? ` with ${nt} test(s) \u2014 THIS DELETES DATA` : ''}` : ''}?`)) return;
    const c = copia();
    c.splice(gi, 1);
    void guardar(c);
  };
  const anadirBanco = (gi: number) => {
    const v = (nuevos[categorias[gi].key] || '').trim();
    if (!v) return;
    if (todos.has(v)) {
      window.alert(`A bench named "${v}" already exists.`);
      setNuevos({ ...nuevos, [categorias[gi].key]: '' }); // la 4.9.4 vuelve a pintar la pantalla y la caja queda vacía
      return;
    }
    const c = copia();
    c[gi].benches.push({ name: v, org: orgDe(areas, c[gi].area, 'BW') });
    setNuevos({ ...nuevos, [categorias[gi].key]: '' });
    void guardar(c);
  };
  const renombrarBanco = (gi: number, bi: number, v: string) => {
    v = v.trim();
    const antiguo = categorias[gi].benches[bi].name;
    if (!v || v === antiguo) { setVersion((n) => n + 1); return; }
    if (todos.has(v)) { window.alert(`A bench named "${v}" already exists.`); setVersion((n) => n + 1); return; }
    if (!window.confirm(`Rename bench "${antiguo}" to "${v}"? Its tests will be kept.`)) { setVersion((n) => n + 1); return; }
    const c = copia();
    c[gi].benches[bi].name = v;
    void guardar(c, { [antiguo]: v });
  };
  const orgBanco = (gi: number, bi: number, org: string) => {
    const c = copia();
    c[gi].benches[bi].org = org;
    void guardar(c);
  };
  const cambiarCategoriaFacturacion = (banco: string, valor: string) => {
    if (!facturacion) return;
    void guardar(copia(), {}, { ...facturacion, [banco]: valor });
  };
  const borrarBanco = (gi: number, bi: number) => {
    const bn = categorias[gi].benches[bi].name;
    const nt = total(bn);
    if (!window.confirm(`Delete bench "${bn}"${nt ? ` and its ${nt} test(s) \u2014 THIS DELETES DATA` : ''}?`)) return;
    const c = copia();
    c[gi].benches.splice(bi, 1);
    void guardar(c);
  };
  const moverBanco = (gi: number, bi: number, d: number) => {
    const c = copia(), lista = c[gi].benches, ni = bi + d;
    if (ni < 0 || ni >= lista.length) return;
    [lista[bi], lista[ni]] = [lista[ni], lista[bi]];
    void guardar(c);
  };
  const moverACategoria = (gi: number, bi: number, gj: number) => {
    if (Number.isNaN(gj)) return;
    const c = copia();
    const [b] = c[gi].benches.splice(bi, 1);
    c[gj].benches.push({ ...b, org: orgDe(areas, c[gj].area, b.org) });
    void guardar(c);
  };

  const actual = areas.find(a => a.clave === seleccion?.area) ?? areas[0];
  if (!actual) return <GestorAreas />;
  const { clave: area, organizacionFija } = actual;
  const primera = actual === areas[0];
  const conOrg = organizacionFija === null;
  const enArea = categorias.map((g, gi) => ({ g, gi })).filter(x => x.g.area === area);
  const elegida = enArea.find(x => x.g.key === seleccion?.categoria) ?? enArea[0];
  const filtro = busqueda.trim().toLocaleLowerCase();
  const resultados = filtro ? areas.flatMap(a => [
    { area: a.clave, categoria: undefined, banco: undefined, ruta: a.nombre },
    ...categorias.filter(g => g.area === a.clave).flatMap(g => [
      { area: a.clave, categoria: g.key, banco: undefined, ruta: a.nombre + ' / ' + g.name },
      ...g.benches.map(b => ({ area: a.clave, categoria: g.key, banco: b.name, ruta: [a.nombre, g.name, b.name].join(' / ') })),
    ]),
  ]).filter(r => r.ruta.toLocaleLowerCase().includes(filtro)) : [];

  return (
    <div className="sec bc-workspace" id="config-bancos">
      <h2>Test Benches</h2>
      <p className="hint">Organise areas, categories and test benches.</p>
      <div className="bc-searchline">
        <Icono nombre="search" />
        <input type="search" className="f" aria-label="Find area category or bench" placeholder="Find any area, category or bench…"
          value={busqueda} onChange={e => buscar(e.target.value)} />
      </div>
      {filtro && <div className="card bc-results-list">
        {!resultados.length && <span role="status">No results</span>}
        {resultados.map((r, i) => <button key={i} data-banco-resultado={r.banco} className="bc-result" onClick={() => { seleccionar(r); buscar(''); }}>
          <Icono nombre={r.banco ? 'equipment' : r.categoria ? 'folder' : 'layers'} />{r.ruta}
        </button>)}
      </div>}
      <div className="bc-stage-label"><i>1</i> Areas</div>
      <div className="bc-area-list">{areas.map(a => {
        const grupos = categorias.filter(g => g.area === a.clave);
        return <button key={a.clave} data-area={a.clave} aria-pressed={a === actual} className={'bc-area-card' + (a === actual ? ' chosen' : '')}
          onClick={() => seleccionar({ area: a.clave })}>
          <span className="bc-area-icon"><Icono nombre="layers" /></span>
          <span className="bc-area-text"><strong>{a.nombre}</strong><small>{a.organizacionFija || 'BW / CTAG'}</small><small>{grupos.length} categories</small></span>
          <span className="bc-num">{grupos.reduce((n, g) => n + g.benches.length, 0)}<small>benches</small></span>
        </button>;
      })}</div>
      <GestorAreas seleccion={area} />
      <div className="bc-layout" data-area={area}>
        <section className="card bc-catalogue">
          <div className="bc-stage-label"><i>2</i> Categories</div>
          <div className="bc-list">
            {enArea.map(({ g }) => <button key={g.key} aria-pressed={elegida?.g === g}
              className={'bc-cat-item' + (elegida?.g === g ? ' selected' : '')} onClick={() => seleccionar({ area, categoria: g.key })}>
              <span className="bc-color" style={{ background: g.dot }} />
              <span className="bc-cat-name">{g.name}</span><span className="bc-count">{g.benches.length}</span><Icono nombre="right" />
            </button>)}
          </div>
            <div className="tools">
              <input className="f" {...(primera ? { id: 'newcat' } : {})} placeholder="New category name..." style={{ minWidth: 0, width: "100%" }}
                value={nuevaCategoria[area] || ''} disabled={bloqueado} onChange={(e) => setNuevaCategoria({ ...nuevaCategoria, [area]: e.target.value })} />
              <input type="color" {...(primera ? { id: 'newcatcol' } : {})} value={colorCategoria[area] || '#23BCA3'} disabled={bloqueado}
                onChange={(e) => setColorCategoria({ ...colorCategoria, [area]: e.target.value })}
                style={{ width: 44, height: 36, padding: 0, border: '1px solid var(--line)', borderRadius: 6, background: 'var(--navy)' }} />
              <button className="btn sm" disabled={bloqueado} onClick={() => anadirCategoria(area)}><Icono nombre="plus" /> Add category</button>
            </div>
        </section>
        <section className="card bc-detail">
          <div className="bc-stage-label"><i>3</i> Test benches</div>
          {!elegida && <div className="bc-empty">No categories in this area yet.</div>}
          {enArea.map(({ g, gi }, indiceEnArea) => g !== elegida.g ? null : (
            <div className="cfg-cat" key={g.key} data-categoria={g.name}>
              <div className="catrow bc-catbar">
                <input type="color" key={`color|${g.dot}|${version}`} defaultValue={g.dot} title="Category color" disabled={bloqueado}
                  onChange={(e) => cambiarCategoria(gi, { dot: e.target.value })} />
                <input className="f" key={`nombre|${g.name}|${version}`} defaultValue={g.name} style={{ minWidth: 130, fontWeight: 700 }} disabled={bloqueado}
                  onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== g.name) cambiarCategoria(gi, { name: v }); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
                <span className="hint" style={{ margin: 0 }}>{g.benches.length} bench(es)</span>
                <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                  <select value={g.area} style={estiloSelect} disabled={bloqueado} title="Move this category to another area" data-solo-nueva=""
                    data-area-categoria={g.name} onChange={(e) => moverCategoriaAArea(gi, e.target.value as CodigoArea)}>
                    {areas.map((a) => <option key={a.clave} value={a.clave}>{a.nombre}</option>)}
                  </select>
                  <button className="btn ghost sm" disabled={bloqueado || indiceEnArea === 0} onClick={() => moverCategoria(gi, -1)}><Icono nombre="up" titulo="up" /></button>
                  <button className="btn ghost sm" disabled={bloqueado || indiceEnArea === enArea.length - 1} onClick={() => moverCategoria(gi, 1)}><Icono nombre="down" titulo="down" /></button>
                  <button className="btn sm" disabled={bloqueado} style={{ background: 'var(--danger)', color: '#2a0b0b' }} onClick={() => borrarCategoria(gi)}><Icono nombre="trash" /> Delete</button>
                </span>
              </div>
              <div className="bc-table-wrap"><table className="lst bc-table">
                <thead><tr><th>#</th><th>Bench</th>{conOrg && <th>Org</th>}<th data-solo-nueva="">Equipment Type</th><th>Active tests</th><th>Move to category</th><th /></tr></thead>
                <tbody>
                  {g.benches.map((b, bi) => (
                    <tr className={seleccion?.banco === b.name ? "bc-hit" : undefined} key={b.name} data-banco={b.name}>
                      <td style={{ color: 'var(--muted)' }}>{bi + 1}</td>
                      <td className="bc-namecell"><input className="f" key={`banco|${b.name}|${version}`} defaultValue={b.name} style={{ minWidth: 140 }} disabled={bloqueado}
                        onBlur={(e) => renombrarBanco(gi, bi, e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></td>
                      {conOrg && (
                        <td>
                          <select value={b.org} style={estiloSelect} disabled={bloqueado} onChange={(e) => orgBanco(gi, bi, e.target.value)}>
                            <option>BW</option><option>CTAG</option>
                          </select>
                        </td>
                      )}
                      <td data-categoria-facturacion={b.name} data-solo-nueva="">
                        {facturacion ? (
                          <select value={facturacion[b.name] ?? ''} style={estiloSelect} disabled={bloqueado}
                            onChange={(e) => cambiarCategoriaFacturacion(b.name, e.target.value)}>
                            <option value="">&mdash;</option>
                            {[...new Set([...categoriasFact, ...(facturacion[b.name] ? [facturacion[b.name]] : [])])].map((c) => (
                              <option key={c} value={c}>{c}{categoriasFact.includes(c) ? '' : ' (no existe)'}</option>))}
                          </select>
                        ) : <span className="hint" style={{ margin: 0 }}>&hellip;</span>}
                      </td>
                      <td className="bc-tests">{activos(b.name)}</td>
                      <td>
                        <select value="" style={estiloSelect} disabled={bloqueado} onChange={(e) => moverACategoria(gi, bi, parseInt(e.target.value, 10))}>
                          <option value="">move&hellip;</option>
                          {categorias.map((g2, gj) => (gj === gi ? null : (
                            <option key={g2.key} value={gj}>{g2.name}{g2.area !== g.area ? ` (${nombres[g2.area]})` : ''}</option>)))}
                        </select>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button className="btn ghost sm" disabled={bloqueado || bi === 0} onClick={() => moverBanco(gi, bi, -1)}><Icono nombre="up" titulo="up" /></button>
                        <button className="btn ghost sm" disabled={bloqueado || bi === g.benches.length - 1} onClick={() => moverBanco(gi, bi, 1)}><Icono nombre="down" titulo="down" /></button>
                        <button className="icbtn del" disabled={bloqueado} onClick={() => borrarBanco(gi, bi)}><Icono nombre="trash" titulo="trash" /></button>
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td />
                    <td colSpan={conOrg ? 5 : 4}>
                      <input className="f" placeholder={`New bench in ${g.name}...`} style={{ minWidth: 220 }} value={nuevos[g.key] || ''} disabled={bloqueado}
                        onChange={(e) => setNuevos({ ...nuevos, [g.key]: e.target.value })} />
                      <button className="btn sm" style={{ marginLeft: 8 }} disabled={bloqueado} onClick={() => anadirBanco(gi)}><Icono nombre="plus" /> Add bench</button>
                    </td>
                  </tr>
                </tbody>
              </table></div>
            </div>
          ))}
          <p className="hint">Renaming a bench keeps its tests. Equipment Type determines billing rates and rules.</p>
        </section>
      </div>
    </div>
  );
}
