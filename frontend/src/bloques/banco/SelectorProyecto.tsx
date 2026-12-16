import { useId, useMemo, useRef, useState } from 'react';
import { ListaOpciones } from './ListaOpciones';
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
    return <Entrada campo="project" sugerencias valor={valor} marcador="project..." onCambio={onCambio} />;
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
  const entrada = useRef<HTMLInputElement>(null);
  const id = useId();
  // Al elegir o cancelar, la casilla pierde el foco: ese «blur» no debe volver a decidir nada.
  const sinDecidirAlSalir = useRef(false);
  const historico = valor !== '' && !catalogo.etiquetas.has(valor);
  const { resultados, total } = useMemo(() => (abierto ? buscarProyectos(catalogo, consulta, MAXIMO) : { resultados: [], total: 0 }),
    [abierto, catalogo, consulta]);

  const abrir = () => setAbierto(true);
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
        role="combobox" aria-expanded={abierto} aria-controls={abierto ? id : undefined}
        aria-activedescendant={abierto && resultados[activo] ? id + '-' + activo : undefined} aria-autocomplete="list"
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
      {abierto && !desactivado && (
        <ListaOpciones id={id} entrada={entrada} ancho={460} activo={activo} activar={setActivo} elegir={elegir}
          opciones={resultados.map(p => ({ valor: p.label, codigo: p.number, nombre: p.name }))}
          aviso={historico && !consulta && <div className="pie aviso">Current: {valor} (historic project, not in the official catalog)</div>}>
          {!resultados.length && <div className="pie">No official project matches &laquo;{consulta}&raquo;.</div>}
          {total > resultados.length && <div className="pie">{total - resultados.length} more: keep typing the number or the name.</div>}
          {valor && (
            <div className="opt quitar" onMouseDown={(e) => { e.preventDefault(); elegir(''); }}>&#10005; Remove the project from this test</div>
          )}
        </ListaOpciones>
      )}
    </>
  );
}
