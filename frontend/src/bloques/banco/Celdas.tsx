import { ListaOpciones, Sugerencias } from './ListaOpciones';
import { normalizarBusqueda } from '../../utilidades/buscarProyectos';
import { useContext, useId, useEffect, useRef, useState, type CSSProperties } from 'react';
import { usePlanificador } from '../../estado/Planificador';

/*
 * Controles de celda. Cada uno conserva lo que el usuario está escribiendo
 * mientras tiene el foco, aunque llegue una relectura del servidor; al perder
 * el foco vuelve a mostrar el valor recibido.
 */

function useValorLocal(externo: string): [string, (v: string) => void, { onFocus: () => void; onBlur: () => void }] {
  const [local, setLocal] = useState(externo);
  const conFoco = useRef(false);
  useEffect(() => {
    if (!conFoco.current) setLocal(externo);
  }, [externo]);
  return [local, setLocal, {
    onFocus: () => { conFoco.current = true; },
    onBlur: () => { conFoco.current = false; setLocal(externo); },
  }];
}

export function texto(valor: unknown): string {
  return valor === undefined || valor === null ? '' : String(valor);
}

/** Caja de texto o número que avisa de cada cambio (como el evento «input» de la 4.9.4). */
export function Entrada({ campo, valor, onCambio, tipo = 'text', sugerencias, marcador, titulo, desactivado, clase, min, paso, estilo }: {
  campo: string;
  valor: unknown;
  onCambio: (v: string) => void;
  tipo?: 'text' | 'number';
  sugerencias?: boolean;
  marcador?: string;
  titulo?: string;
  desactivado?: boolean;
  clase?: string;
  min?: string;
  paso?: string;
  estilo?: CSSProperties;
}) {
  const { soloLectura } = usePlanificador();
  const [local, setLocal, foco] = useValorLocal(texto(valor));
  const entrada = useRef<HTMLInputElement>(null);
  const id = useId();
  const catalogos = useContext(Sugerencias);
  const [abierto, abrir] = useState(false);
  const [activo, activar] = useState(-1);
  const [anterior, setAnterior] = useState<string | null>(null);
  const visible = sugerencias && abierto && !soloLectura && !desactivado;
  const palabras = visible ? normalizarBusqueda(local).split(' ') : [];
  const resultados = visible ? (catalogos[campo] ?? []).filter(v => {
    const nombre = normalizarBusqueda(v);
    return palabras.every(p => nombre.includes(p));
  }) : [];
  const cambiar = (v: string) => {
    setLocal(v);
    onCambio(v);
  };
  const elegir = (v: string) => {
    if (v !== texto(valor)) cambiar(v);
    entrada.current?.blur();
  };
  return <>
    <input
      ref={entrada} type={tipo} data-f={campo} placeholder={anterior ?? marcador} title={titulo}
      disabled={soloLectura || desactivado}
      className={clase} min={min} step={paso} style={estilo} value={local}
      {...(sugerencias ? {
        autoComplete: 'off', role: 'combobox', 'aria-autocomplete': 'list' as const,
        'aria-expanded': !!visible, 'aria-controls': visible ? id : undefined,
        'aria-activedescendant': visible && resultados[activo] ? id + '-' + activo : undefined,
      } : {})}
      onFocus={() => {
        foco.onFocus();
        if (!sugerencias) return;
        abrir(true);
        activar(-1);
        if (local !== '') { setAnterior(local); setLocal(''); }
      }}
      onBlur={() => { abrir(false); setAnterior(null); foco.onBlur(); }}
      onChange={e => { activar(-1); cambiar(e.target.value); }}
      onKeyDown={e => {
        if (!visible || e.nativeEvent.isComposing) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          activar(e.key === 'ArrowDown' ? Math.min(activo + 1, resultados.length - 1) : Math.max(0, activo - 1));
        } else if (e.key === 'Enter' && resultados[activo]) {
          e.preventDefault();
          elegir(resultados[activo]);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          entrada.current?.blur();
        }
      }}
    />
    {visible && <ListaOpciones id={id} entrada={entrada} activo={activo} activar={activar} elegir={elegir}
      ancho={campo === 'project' ? 460 : 240}
      opciones={resultados.map(v => {
        const separador = campo === 'project' ? v.indexOf(' - ') : -1;
        return separador > 0
          ? { valor: v, codigo: v.slice(0, separador), nombre: v.slice(separador + 3) }
          : { valor: v, nombre: v };
      })}>
      {!resultados.length && <div className="pie">No suggestions</div>}
    </ListaOpciones>}
  </>;
}

export function Selector({ campo, valor, opciones, onCambio, desactivado, titulo, estilo }: {
  campo: string;
  valor: string;
  opciones: [string, string][];
  onCambio: (v: string) => void;
  desactivado?: boolean;
  titulo?: string;
  estilo?: CSSProperties;
}) {
  const { soloLectura } = usePlanificador();
  return (
    <select data-f={campo} value={valor} disabled={soloLectura || desactivado} title={titulo} style={estilo}
      onChange={(e) => onCambio(e.target.value)}>
      {opciones.map(([v, etiqueta]) => <option key={v} value={v}>{etiqueta}</option>)}
    </select>
  );
}
