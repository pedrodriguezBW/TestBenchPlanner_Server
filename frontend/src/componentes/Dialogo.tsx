import type { ReactNode } from 'react';

/** Contenedor común de los diálogos de la aplicación. */
export function Dialogo({ abierto, ancho, onCerrar, children }: {
  abierto: boolean;
  ancho?: 'wide' | 'xwide';
  onCerrar?: () => void;
  children: ReactNode;
}) {
  if (!abierto) return null;
  return (
    <div className="modal-bg show" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar?.(); }}>
      <div role="dialog" aria-modal="true" className={`modal${ancho ? ' ' + ancho : ''}`}>{children}</div>
    </div>
  );
}
