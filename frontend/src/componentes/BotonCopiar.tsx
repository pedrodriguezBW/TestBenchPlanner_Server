import { useLayoutEffect, useRef, useState } from 'react';

interface BotonCopiarProps {
  valor: string;
  etiqueta: string;
  copiado: string;
  error: string;
}

export function BotonCopiar({ valor, etiqueta, copiado, error }: BotonCopiarProps) {
  const [estado, setEstado] = useState<'copiado' | 'error' | null>(null);
  const intento = useRef(0);
  const temporizador = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    setEstado(null);
    return () => {
      intento.current += 1;
      window.clearTimeout(temporizador.current);
    };
  }, [valor]);

  const copiar = async () => {
    const actual = ++intento.current;
    window.clearTimeout(temporizador.current);
    setEstado(null);

    let resultado: 'copiado' | 'error' = 'error';
    try {
      const clipboard = navigator.clipboard;
      if (typeof clipboard?.writeText === 'function') {
        await clipboard.writeText(valor);
        resultado = 'copiado';
      }
    } catch {
      // No mostrar detalles del navegador al copiar datos sensibles.
    }

    if (actual !== intento.current) return;
    setEstado(resultado);
    temporizador.current = window.setTimeout(() => setEstado(null), 3000);
  };

  return (
    <>
      <button type="button" className="btn ghost sm" onClick={() => void copiar()}>{etiqueta}</button>{' '}
      <span role="status">{estado === 'copiado' ? copiado : estado === 'error' ? error : ''}</span>
    </>
  );
}
