import { usePaginacion } from './Paginacion';
import { useEffect, useState } from 'react';
import { apiHorarios } from '../../api/horarios';
import type { AjusteEE, CatalogoEE, GestionHorarios, PasoEE, TipoEE } from '../../api/tipos';
import { inicioLaborable, tipoEnBanco, valoresIniciales, fecha, fin, instante, ordenar, pausa, precio } from './secuencia';
import './electrico.css';

const euros = (n: number) => Number(n.toFixed(2));
const horas = (s: number) => Number((s / 3600).toFixed(6));
const personalizado = { nombre: '', segundos: 3600, activo: true, tarifaFija: null };

// Mantiene el texto mientras se escribe, sin devolver al campo el redondeo a segundos.
function Numero({ etiqueta, valor, cambiar }: { etiqueta: string; valor: number; cambiar: (v: number) => void }) {
  const [texto, escribir] = useState<string | null>(null);
  return <input aria-label={etiqueta} type="number" min="0" step="any" value={texto ?? valor}
    onChange={e => {
      escribir(e.target.value);
      if (e.target.value !== '') cambiar(Number(e.target.value));
    }}
    onBlur={() => escribir(null)} />;
}

export function PantallaCatalogoEE({ soloLectura }: { soloLectura: boolean }) {
  const [gestion, cargar] = useState<GestionHorarios>();
  const [mensaje, indicar] = useState('');
  useEffect(() => {
    apiHorarios.gestion().then(cargar).catch(e => indicar(String(e)));
  }, []);
  return <section className="sec ee-pagina">
    <h2>Electrical Test Catalogue</h2>
    <p className="hint">Defaults for new electrical tests only. Edit individual reservations in Working Hours.</p>
    {mensaje && <p role="status">{mensaje}</p>}
    {gestion?.adminEE && gestion.ee && <CatalogoElectrico key={gestion.ee.version} datos={gestion.ee}
      soloLectura={soloLectura || !gestion.puedeEditar} guardar={g => { cargar(g); indicar('Catalogue saved.'); }} />}
  </section>;
}

function DuracionBanco({ tipo, ajuste, cambiar, disponible }: {
  tipo: TipoEE; ajuste?: AjusteEE; cambiar: (v?: number) => void; disponible: boolean;
}) {
  const [texto, escribir] = useState<string | null>(null);
  return <input aria-label={'Hours · ' + tipo.nombre} disabled={!disponible} type="number" step="any"
    min=".0002777" max="87840" placeholder={String(horas(tipo.segundos))}
    value={texto ?? (ajuste?.segundos === undefined ? '' : horas(ajuste.segundos))}
    onBlur={() => escribir(null)} onChange={e => {
      escribir(e.target.value);
      cambiar(e.target.value === '' ? undefined : Math.round(Number(e.target.value) * 3600));
    }} />;
}

function CatalogoElectrico({ datos, guardar, soloLectura }: { datos: CatalogoEE; soloLectura: boolean; guardar: (g: GestionHorarios) => void }) {
  const [ee, editar] = useState(datos);
  const [nombreBanco, seleccionar] = useState('');
  const { inicio, fin, controles, ir } = usePaginacion(ee.tipos.length);
  const filas = ee.tipos.slice(inicio, fin).map((t, j) => ({ t, i: inicio + j }));
  const banco = ee.bancos[nombreBanco];
  const [error, mensaje] = useState('');
  const [ocupado, esperar] = useState(false);
  const tipo = (i: number, cambio: Partial<TipoEE>) =>
    editar({ ...ee, tipos: ee.tipos.map((t, j) => i === j ? { ...t, ...cambio } : t) });
  function ajustar(i: number, cambio?: AjusteEE) {
    const porBanco = { ...ee.tipos[i].porBanco };
    const ajuste = cambio ? { ...porBanco[banco.id], ...cambio } : {};
    if (ajuste.compatible !== false) delete ajuste.compatible;
    if (ajuste.segundos === undefined) delete ajuste.segundos;
    if (ajuste.tarifaFija === undefined) delete ajuste.tarifaFija;
    if (Object.keys(ajuste).length) porBanco[banco.id] = ajuste;
    else delete porBanco[banco.id];
    tipo(i, { porBanco });
  }

  async function enviar() {
    esperar(true);
    try {
      guardar(await apiHorarios.guardarEE(ee));
    } catch (e) { mensaje(String(e)); }
    finally { esperar(false); }
  }
  return <section className="ee ee-catalogo">
    <form onSubmit={e => { e.preventDefault(); void enviar(); }}>
      <fieldset disabled={ocupado || soloLectura}>
        <section className="card ee-precios">
        <h3>Hourly rates</h3>
        <div className="ee-tarifas">
          <label>Default €/h <input required min="0" step="any" type="number" value={ee.tarifa}
            onChange={e => editar({ ...ee, tarifa: Number(e.target.value) })} /></label>
          {Object.entries(ee.bancos).map(([nombre, b]) => <label key={b.id}>{nombre} €/h <input type="number"
            min="0" step="any" placeholder={String(ee.tarifa)} value={b.tarifa ?? ''}
            onChange={e => editar({ ...ee, bancos: { ...ee.bancos, [nombre]: { ...b, tarifa: e.target.value === '' ? null : Number(e.target.value) } } })} /></label>)}
        </div>
        <p className="hint">Leave a bench rate blank to use the default hourly rate.</p>
        </section>
      </fieldset>
      <section className="card ee-tipos">
      <fieldset disabled={ocupado || soloLectura}>
        <div className="ee-titulo">
          <h3>Test types · {ee.tipos.length}</h3>
        <div className="tools">
          {!banco && <button type="button" className="btn sm" onClick={() => { ir(1); editar({ ...ee, tipos: [personalizado, ...ee.tipos] }); }}>+ Test type</button>}
          <button className="btn primary" disabled={ee === datos}>Save catalogue</button>
          {error && <span role="alert">{error}</span>}
        </div>
        </div>
        <div className="tools ee-bancos" role="group" aria-label="Catalogue scope">
          {['', ...Object.keys(ee.bancos)].map(nombre =>
            <button type="button" className={'btn sm' + (nombreBanco === nombre ? '' : ' ghost')} key={nombre}
              aria-pressed={nombreBanco === nombre} onClick={() => seleccionar(nombre)}>{nombre || 'Shared defaults'}</button>)}
        </div>
      </fieldset>
      {controles()}
      <fieldset disabled={ocupado || soloLectura}>
        {banco ? <>
          <p className="hint">Only {nombreBanco} · Clear a field to inherit the value shown in grey. Uncheck Compatible to hide a test on this bench.</p>
          <div className="ee-list" key={banco.id}><table className="lst">
            <thead><tr><th>Test</th><th>Compatible</th><th>Duration (h)</th><th>Fixed €/h</th><th>Estimate €</th><th>Settings</th></tr></thead>
            <tbody>{filas.map(({ t, i }) => {
              const ajuste = t.porBanco?.[banco.id];
              const efectivo = tipoEnBanco(t, banco.id);
              const tarifa = banco.tarifa ?? ee.tarifa;
              return <tr key={i}>
                <td>{t.nombre}</td>
                <td>{t.activo ? <input type="checkbox" aria-label={'Compatible · ' + t.nombre}
                  checked={efectivo.activo} onChange={e => ajustar(i, { compatible: e.target.checked })} /> : 'Inactive globally'}</td>
                <td><DuracionBanco tipo={t} ajuste={ajuste} disponible={efectivo.activo}
                  cambiar={segundos => ajustar(i, { segundos })} /></td>
                <td><input aria-label={'Rate · ' + t.nombre} disabled={!efectivo.activo} type="number" step="any" min="0"
                  placeholder={String(t.tarifaFija ?? tarifa)} value={ajuste?.tarifaFija ?? ''}
                  onChange={e => ajustar(i, { tarifaFija: e.target.value === '' ? undefined : Number(e.target.value) })} /></td>
                <td>{efectivo.activo ? valoresIniciales(efectivo, tarifa).precio.toFixed(2) : '—'}</td>
                <td>{ajuste ? <button className="btn ghost sm" type="button" onClick={() => ajustar(i)}>Reset</button> : 'Inherited'}</td>
              </tr>;
            })}</tbody>
          </table></div>
        </> : <>
        <p className="hint">Fixed €/h overrides the bench rate. Leave it blank for automatic pricing. The estimate uses the default rate when no override is set.</p>
        <div className="ee-list"><table className="lst">
          <thead><tr><th>Test</th><th>Duration (h)</th><th>Fixed €/h</th><th>Estimate €</th><th>Active</th></tr></thead>
          <tbody>{filas.map(({ t, i }) => <tr key={ee.tipos.length-i}>
            <td><input required maxLength={200} aria-label="Test name" value={t.nombre} onChange={e => tipo(i, { nombre: e.target.value })} /></td>
            <td><input required type="number" min=".0002777" step="any" aria-label="Duration in hours" defaultValue={horas(t.segundos)}
              onChange={e => tipo(i, { segundos: Math.round(Number(e.target.value) * 3600) })} /></td>
            <td><input type="number" min="0" step="any" placeholder="Auto" aria-label="Fixed hourly rate" value={t.tarifaFija ?? ''}
              onChange={e => tipo(i, { tarifaFija: e.target.value === '' ? null : Number(e.target.value) })} /></td>
            <td>{precio(t.segundos, t.tarifaFija ?? ee.tarifa).toFixed(2)}</td>
            <td><input type="checkbox" aria-label="Active" checked={t.activo} onChange={e => tipo(i, { activo: e.target.checked })} /></td>
          </tr>)}</tbody>
        </table></div>
        </>}
      </fieldset>
      {controles(true)}
        </section>
    </form>
  </section>;
}

export function SecuenciaElectrica({ ee, banco, inicio, lista, editable, cambiar: aplicar, weekend, ultimoDia, festivos }: {
  weekend: boolean; ultimoDia: string; festivos: Set<string>;
  ee: CatalogoEE; banco: string; inicio: string; lista: PasoEE[]; editable: boolean; cambiar: (p: PasoEE[]) => void;
}) {
  const tarifa = ee.bancos[banco].tarifa ?? ee.tarifa;
  const tipos = ee.tipos.map(t => tipoEnBanco(t, ee.bancos[banco].id)).filter(t => t.activo);
  const [indice, elegir] = useState(-1);
  const [aviso, avisar] = useState('');
  useEffect(() => avisar(''), [weekend, ultimoDia]);
  function cambiar(pasos: PasoEE[]) {
    avisar('');
    aplicar(pasos);
  }
  const agregar = (tipo: TipoEE | PasoEE) => {
    const propuesto = lista.length ? fecha(fin(lista[lista.length - 1])) : inicio;
    const siguiente = weekend ? propuesto : inicioLaborable(propuesto, tipo.segundos, ultimoDia, festivos);
    if (!siguiente) {
      avisar('Test not added. No continuous working days available for this duration within the reservation.');
      return;
    }
    cambiar([...lista, { inicio: siguiente, nombre: tipo.nombre, segundos: tipo.segundos,
      ...('tarifa' in tipo ? { tarifa: tipo.tarifa, precio: tipo.precio } : valoresIniciales(tipo, tarifa)) }]);
    if (instante(siguiente) !== instante(propuesto))
      avisar('Skipped non-working days. New start: ' + siguiente.replace('T', ' '));
  };
  const ultimo = lista.length && fin(lista[lista.length - 1]);
  const primero = lista.length && instante(lista[0].inicio);
  return <section className="card ee">
    <h3>Electrical Test Sequence · Bench rate {tarifa} €/h</h3>
    <fieldset disabled={!editable}>
      <div className="tools">
        <select aria-label="Electrical test" value={indice} onChange={e => elegir(Number(e.target.value))}>
          <option value={-1}>Custom test</option>
          {tipos.map((t,i) => <option key={i} value={i}>{t.nombre} · {horas(t.segundos)} h · {euros(precio(t.segundos, t.tarifaFija ?? tarifa))} €</option>)}
        </select>
        <button className="btn primary" onClick={() => agregar(tipos[indice] ?? personalizado)}>+ Add test</button>
      </div>
      {aviso && <div role="alert" className="fac-aviso">{aviso}</div>}
      {!!lista.length && <>
        <p className="hint">Changes apply only to this reservation. Use ↑ ↓ to reorder. Editing hours or €/h recalculates the total. Gaps are free.</p>
        <div className="ee-track">{lista.map((p,i) => <span key={i} title={p.nombre + ' · ' + p.inicio + ' → ' + fecha(fin(p))}
          style={{ left: (instante(p.inicio)-primero)*100/(ultimo-primero)+'%', width: p.segundos*100/(ultimo-primero)+'%' }} />)}</div>
        <div className="ee-list"><table className="lst">
          <thead><tr><th>Test</th><th>Gap (min)</th><th>Start</th><th>Hours</th><th>End</th><th>€/h</th><th>Total €</th><th>Actions</th></tr></thead>
          <tbody>{lista.map((p,i) => {
            const modificar = (c: Partial<PasoEE>) => cambiar(ordenar(lista,i,c));
            return <tr key={i}>
              <td><input aria-label="Test name" maxLength={200} value={p.nombre} onChange={e => modificar({ nombre: e.target.value })} /></td>
              <td>{i > 0 && <Numero etiqueta="Idle minutes" valor={Number((pausa(lista,i)/60).toFixed(4))}
                cambiar={min => modificar({ inicio: fecha(fin(lista[i-1])+Math.round(min*60)) })} />}</td>
              <td><input aria-label="Start" type="datetime-local" step="1" value={p.inicio}
                onChange={e => { if (e.target.value) modificar({ inicio: e.target.value }); }} /></td>
              <td><Numero etiqueta="Hours" valor={horas(p.segundos)}
                cambiar={h => { const segundos = Math.round(h*3600); modificar({ segundos, precio: precio(segundos,p.tarifa) }); }} /></td>
              <td>{fecha(fin(p)).replace('T',' ')}</td>
              <td><Numero etiqueta="Hourly rate" valor={p.tarifa} cambiar={tarifa => modificar({ tarifa, precio: precio(p.segundos, tarifa) })} /></td>
              <td><Numero etiqueta="Price" valor={euros(p.precio)} cambiar={v => modificar({ precio:v })} /></td>
              <td>
                <button className="btn ghost sm" title="Move up" disabled={!i} onClick={() => cambiar(ordenar(lista,i,{},i-1))}>↑</button>
                <button className="btn ghost sm" title="Move down" disabled={i === lista.length-1} onClick={() => cambiar(ordenar(lista,i,{},i+1))}>↓</button>
                <button className="btn ghost sm" title="Repeat at end" onClick={() => agregar(p)}>+</button>
                <button className="btn ghost sm" title="Remove test" onClick={() => cambiar(lista.filter((_,j) => j !== i))}>×</button>
              </td>
            </tr>;
          })}</tbody>
        </table></div>
        <b>Planned · {horas(lista.reduce((s,p) => s+p.segundos,0))} h · {lista.reduce((s,p) => s+p.precio,0).toFixed(2)} €</b>
      </>}
    </fieldset>
  </section>;
}
