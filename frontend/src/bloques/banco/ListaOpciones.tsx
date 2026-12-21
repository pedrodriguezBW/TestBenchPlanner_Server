import { createContext, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

export const Sugerencias = createContext<Record<string, readonly string[]>>({});

interface Opcion {
  valor: string;
  codigo?: string;
  nombre: string;
}

/** Una sola superficie para las sugerencias libres y el catálogo oficial.
 * La decisión de qué se puede guardar sigue en el control de cada campo. */
export function ListaOpciones({ id, entrada, opciones, activo, activar, elegir, ancho = 240, aviso, children }: {
  id: string;
  entrada: RefObject<HTMLInputElement | null>;
  opciones: Opcion[];
  activo: number;
  activar: (indice: number) => void;
  elegir: (valor: string) => void;
  ancho?: number;
  aviso?: ReactNode;
  children?: ReactNode;
}) {
  const lista = useRef<HTMLDivElement>(null);
  const [posicion, colocar] = useState<React.CSSProperties>({ visibility: 'hidden' });
  useLayoutEffect(() => {
    const mover = (e?: Event) => {
      if (e?.target instanceof Node && lista.current?.contains(e.target)) return;
      const r = entrada.current?.getBoundingClientRect();
      if (!r) return;
      const debajo = window.innerHeight - r.bottom;
      const arriba = debajo < 338 && r.top > debajo;
      const width = Math.min(Math.max(r.width, ancho), window.innerWidth - 8);
      colocar({
        left: Math.max(4, Math.min(r.left, window.innerWidth - width - 4)),
        top: arriba ? r.top - 3 : r.bottom + 3,
        width, maxHeight: Math.min(330, (arriba ? r.top : debajo) - 8),
        transform: arriba ? 'translateY(-100%)' : undefined,
      });
    };
    mover();
    window.addEventListener('scroll', mover, true);
    window.addEventListener('resize', mover);
    return () => {
      window.removeEventListener('scroll', mover, true);
      window.removeEventListener('resize', mover);
    };
  }, [entrada, ancho]);
  useLayoutEffect(() => {
    lista.current?.querySelector('.opt.on')?.scrollIntoView({ block: 'nearest' });
  }, [activo]);

  return createPortal(
    <div ref={lista} id={id} role="listbox" className="proj-combo-lista" style={posicion}
      onMouseDown={e => e.preventDefault()}>
      {aviso}
      {opciones.map(({ valor, codigo, nombre }, i) => (
        <div key={valor} id={id + '-' + i} role="option" aria-selected={i === activo}
          className={'opt' + (i === activo ? ' on' : '')} title={valor}
          onMouseMove={() => activar(i)} onClick={() => elegir(valor)}>
          {codigo && <b>{codigo}</b>}<span>{nombre}</span>
        </div>
      ))}
      {children}
    </div>, document.body);
}
