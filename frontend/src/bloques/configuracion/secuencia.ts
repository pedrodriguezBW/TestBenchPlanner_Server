import type { PasoEE, TipoEE } from '../../api/tipos';

// Fechas civiles de la planificación. UTC solo evita conversiones a la zona del navegador.
export const instante = (inicio: string) => Date.parse(inicio + 'Z') / 1000;
export const fecha = (s: number) => Number.isFinite(s) && Math.abs(s) < 253402300800 ? new Date(s * 1000).toISOString().slice(0, 19) : '';
export const fin = (p: PasoEE) => instante(p.inicio) + p.segundos;
export const precio = (s: number, tarifa: number) => s * tarifa / 3600;
export const pausa = (lista: PasoEE[], i: number) => i ? instante(lista[i].inicio) - fin(lista[i - 1]) : 0;

// Mantiene los huecos entre posiciones al mover, cambiar duración o editar un inicio.
export function ordenar(lista: PasoEE[], desde: number, cambio: Partial<PasoEE>, mover = desde) {
  const copia = lista.slice();
  copia[desde] = { ...lista[desde], ...cambio };
  [copia[desde], copia[mover]] = [copia[mover], copia[desde]];
  const base = Math.min(desde, mover);
  copia[base] = { ...copia[base], inicio: cambio.inicio ?? lista[base].inicio };
  for (let i = base + 1; i < lista.length; i++) {
    copia[i] = { ...copia[i], inicio: fecha(fin(copia[i - 1]) + Math.max(0, pausa(lista, i))) };
  }
  return copia;
}

// Solo se indexan los segundos visibles, incluso al cruzar la medianoche.
export function franjasElectricas(lista: PasoEE[], primerDia: string, dias: number) {
  const base = instante(primerDia + 'T00:00');
  const limite = base + dias * 86400;
  const celdas = new Map<number, { desde: number; hasta: number; detalle: string }[]>();
  for (const p of lista) {
    const inicio = instante(p.inicio);
    const final = fin(p);
    const detalle = p.nombre + ' · ' + fecha(inicio).slice(11) + ' – ' + fecha(final).slice(11);
    for (let t = Math.max(inicio, base); t < Math.min(final, limite);) {
      const indice = Math.floor((t - base) / 1800);
      const origen = base + indice * 1800;
      const corte = Math.min(final, origen + 1800);
      const tramos = celdas.get(indice) ?? [];
      tramos.push({ desde: t - origen, hasta: corte - origen, detalle });
      celdas.set(indice, tramos);
      t = corte;
    }
  }
  return celdas;
}

export function valoresIniciales(tipo: TipoEE, tarifaBanco: number) {
  const tarifa = tipo.tarifaFija ?? tarifaBanco;
  return { tarifa, precio: precio(tipo.segundos, tarifa) };
}

// La configuración específica se aplica únicamente al crear una copia para la reserva.
export function tipoEnBanco(tipo: TipoEE, id: string): TipoEE {
  const ajuste = tipo.porBanco?.[id];
  return {
    ...tipo,
    activo: tipo.activo && ajuste?.compatible !== false,
    segundos: ajuste?.segundos ?? tipo.segundos,
    tarifaFija: ajuste?.tarifaFija ?? tipo.tarifaFija,
  };
}

// El final es exclusivo. Si el paso no cabe antes del descanso, se propone entero
// desde el siguiente día permitido, sin fraccionarlo ni cambiar su precio.
export function inicioLaborable(inicio: string, segundos: number, ultimoDia: string, festivos: Set<string>) {
  const limite = instante(ultimoDia + 'T00:00') + 86400;
  let candidato = instante(inicio);
  while (candidato + segundos <= limite) {
    let d = Math.floor(candidato / 86400) * 86400;
    for (; d < candidato + segundos; d += 86400) {
      const semana = new Date(d * 1000).getUTCDay();
      if (semana === 0 || semana === 6 || festivos.has(fecha(d).slice(0, 10))) break;
    }
    if (d >= candidato + segundos) return fecha(candidato);
    candidato = d + 86400;
  }
  return null;
}
