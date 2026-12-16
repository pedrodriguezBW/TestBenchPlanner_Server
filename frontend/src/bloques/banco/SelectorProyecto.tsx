import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { FichaProyecto } from '../../api/cliente';
import { usePlanificador } from '../../estado/Planificador';
import { buscarProyectos, proyectoExacto, type CatalogoOficial } from '../../utilidades/buscarProyectos';
import { Entrada, texto } from './Celdas';

/*
 * D70: proyecto de un ensayo.
 *
 * Sin catálogo oficial (antes de la primera importación, o fuera del servidor)
 * es la casilla de siempre con su lista de sugerencias. Con catálogo oficial es
 * un buscador: se escribe un trozo del número o del nombre (sin importar
 * mayúsculas ni acentos) y solo se puede elegir un proyecto OFICIAL; el cambio
 * se guarda al elegirlo, no mientras se escribe. Un ensayo con un proyecto
 * histórico lo conserva (en cursiva y con aviso) hasta que se elija otro, y
 * sus demás campos se siguen editando con normalidad.
 */
export function SelectorProyecto({ valor, onCambio }: { valor: unknown; onCambio: (v: string) => void }) {
  const { catalogoOficial, soloLectura } = usePlanificador();
  if (!catalogoOficial) {
    return <Entrada campo="project" lista="dl-proj" valor={valor} marcador="project..." onCambio={onCambio} />;
  }
  return <BuscadorProyecto valor={texto(valor)} catalogo={catalogoOficial} desactivado={soloLectura} onCambio={onCambio} />;
}

const MAXIMO = 60;

function BuscadorProyecto({ valor, catalogo, desactivado, onCambio }: {
  valor: string;
  catalogo: CatalogoOficial<FichaProyecto>;
  desactivado: boolean;
  onCambio: (v: string) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [consulta, setConsulta] = useState('');
  const [activo, setActivo] = useState(0);
  const [posicion, setPosicion] = useState<{ left: number; top: number; width: number; arriba: boolean } | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  // Al elegir o cancelar, la casilla pierde el foco: ese «blur» no debe volver a decidir nada.
  const sinDecidirAlSalir = useRef(false);
  const historico = valor !== '' && !catalogo.etiquetas.has(valor);
  const { resultados, total } = useMemo(() => (abierto ? buscarProyectos(catalogo, consulta, MAXIMO) : { resultados: [], total: 0 }),
    [abierto, catalogo, consulta]);

  const colocar = () => {
    const r = entrada.current?.getBoundingClientRect();
    if (!r) return;
    const arriba = r.bottom + 330 > window.innerHeight && r.top > 330;
    const ancho = Math.min(Math.max(r.width, 460), window.innerWidth - 8);
    setPosicion({ left: Math.max(4, Math.min(r.left, window.innerWidth - ancho - 4)), top: arriba ? r.top - 4 : r.bottom + 2, width: ancho, arriba });
  };
  // Mientras está abierta, la lista sigue a la casilla (desplazamiento o cambio de tamaño de la ventana).
  useEffect(() => {
    if (!abierto) return undefined;
    const mover = (e: Event) => { if (!(e.target instanceof Node && lista.current?.contains(e.target))) colocar(); };
    window.addEventListener('scroll', mover, true);
    window.addEventListener('resize', mover);
    return () => { window.removeEventListener('scroll', mover, true); window.removeEventListener('resize', mover); };
  }, [abierto]);
  useEffect(() => {
    lista.current?.querySelector('.opt.on')?.scrollIntoView({ block: 'nearest' });
  }, [activo]);

  const abrir = () => { colocar(); setAbierto(true); };
  const cerrar = () => { setAbierto(false); setConsulta(''); setActivo(0); };
  const elegir = (etiqueta: string) => {
    cerrar();
    if (etiqueta !== valor) onCambio(etiqueta);
    sinDecidirAlSalir.current = true;
    entrada.current?.blur();
  };

  return (
    <>
      <input
        ref={entrada} type="text" data-f="project" disabled={desactivado} autoComplete="off"
        className={historico && !abierto ? 'proj-historico' : undefined}
        value={abierto ? consulta : valor}
        placeholder={abierto ? (valor || 'number or name...') : 'project...'}
        title={historico ? `${valor}\nHistoric project (not in the official catalog): choose an official one to change it.` : valor || undefined}
        role="combobox" aria-expanded={abierto} aria-autocomplete="list"
        onFocus={() => { setConsulta(''); setActivo(0); abrir(); }}
        onChange={(e) => { setConsulta(e.target.value); setActivo(0); if (!abierto) abrir(); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActivo((a) => Math.min(a + 1, Math.max(resultados.length - 1, 0))); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((a) => Math.max(a - 1, 0)); }
          else if (e.key === 'Enter') {
            e.preventDefault();
            const elegido = resultados[activo];
            if (elegido) elegir(elegido.label);
          } else if (e.key === 'Escape') { e.preventDefault(); cerrar(); sinDecidirAlSalir.current = true; entrada.current?.blur(); }
        }}
        onBlur={() => {
          if (sinDecidirAlSalir.current) { sinDecidirAlSalir.current = false; return; }
          // Si lo escrito es exactamente un número o una etiqueta oficial, se toma; si no, vuelve el valor.
          const exacto = consulta ? proyectoExacto(catalogo, consulta) : null;
          cerrar();
          if (exacto && exacto.label !== valor) onCambio(exacto.label);
        }}
      />
      {abierto && posicion && createPortal(
        <div ref={lista} className="proj-combo-lista" role="listbox"
          style={{ left: posicion.left, top: posicion.top, width: posicion.width,
            transform: posicion.arriba ? 'translateY(-100%)' : undefined }}
          onMouseDown={(e) => e.preventDefault()}>
          {historico && !consulta && <div className="pie aviso">Current: {valor} (historic project, not in the official catalog)</div>}
          {resultados.map((p, i) => (
            <div key={p.label} role="option" aria-selected={i === activo} className={'opt' + (i === activo ? ' on' : '')}
              title={p.label} onMouseEnter={() => setActivo(i)} onMouseDown={(e) => { e.preventDefault(); elegir(p.label); }}>
              <b>{p.number}</b><span>{p.name}</span>
            </div>
          ))}
          {!resultados.length && <div className="pie">No official project matches &laquo;{consulta}&raquo;.</div>}
          {total > resultados.length && <div className="pie">{total - resultados.length} more: keep typing the number or the name.</div>}
          {valor && (
            <div className="opt quitar" onMouseDown={(e) => { e.preventDefault(); elegir(''); }}>&#10005; Remove the project from this test</div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
