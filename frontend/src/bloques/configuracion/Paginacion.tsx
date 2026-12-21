import { useRef, useState } from 'react';
import './paginacion.css';

export function usePaginacion(total: number, filtro = '') {
  const cabecera = useRef<HTMLDivElement>(null);
  const [tam, cambiarTam] = useState(25);
  const [vista, cambiar] = useState({ filtro, pagina: 1 });
  const paginas = Math.max(1, Math.ceil(total / tam));
  const pagina = vista.filtro === filtro ? Math.min(vista.pagina, paginas) : 1;
  if (pagina !== vista.pagina || filtro !== vista.filtro) cambiar({ filtro, pagina });
  const inicio = (pagina - 1) * tam;
  const fin = Math.min(inicio + tam, total);
  function ir(destino: number) {
    cambiar({ filtro, pagina: destino });
    cabecera.current?.scrollIntoView({ block: 'nearest' });
  }
  function controles(pie = false) {
    if (pie && paginas === 1) return null;
    return <div className="lista-paginas" ref={pie ? undefined : cabecera}>
      <label>Rows per page <select className="f" value={tam} onChange={e => {
        cambiarTam(Number(e.target.value));
        ir(1);
      }}>{[25, 50, 100].map(n => <option key={n}>{n}</option>)}</select></label>
      <span aria-live="polite">{total ? inicio + 1 : 0}–{fin} of {total}</span>
      <button type="button" className="btn ghost sm" disabled={pagina === 1} onClick={() => ir(1)} aria-label="First page">«</button>
      <button type="button" className="btn ghost sm" disabled={pagina === 1} onClick={() => ir(pagina - 1)}>Previous</button>
      <strong>{pagina} / {paginas}</strong>
      <button type="button" className="btn ghost sm" disabled={pagina === paginas} onClick={() => ir(pagina + 1)}>Next</button>
      <button type="button" className="btn ghost sm" disabled={pagina === paginas} onClick={() => ir(paginas)} aria-label="Last page">»</button>
    </div>;
  }
  return { inicio, fin, controles, ir };
}
