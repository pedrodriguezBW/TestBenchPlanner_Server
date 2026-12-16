/*
 * D70: búsqueda de proyectos por número y nombre para el catálogo oficial.
 *
 * Parcial (cualquier trozo del número o del nombre, varias palabras en
 * cualquier orden) y sin distinguir mayúsculas ni acentos («camara» encuentra
 * «Cámara», «ara-021» encuentra «ARA-021»). El índice se prepara una vez por
 * catálogo para no normalizar miles de textos en cada pulsación.
 */

/** Lo mínimo de un proyecto para buscarlo: etiqueta «número - nombre», número y nombre. */
export interface ProyectoBuscable {
  label: string;
  number: string;
  name: string;
}

interface Indexado<T> {
  proyecto: T;
  numero: string;
  etiqueta: string;
  texto: string;
}

/** Catálogo oficial ya preparado: lista (en su orden), etiquetas y el índice de búsqueda. */
export interface CatalogoOficial<T extends ProyectoBuscable = ProyectoBuscable> {
  proyectos: T[];
  etiquetas: Set<string>;
  indice: Indexado<T>[];
}

/** Sin acentos ni mayúsculas, con los espacios reducidos. */
export function normalizarBusqueda(texto: string): string {
  return (texto || '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function crearCatalogoOficial<T extends ProyectoBuscable>(proyectos: T[]): CatalogoOficial<T> {
  return {
    proyectos,
    etiquetas: new Set(proyectos.map((p) => p.label)),
    indice: proyectos.map((p) => {
      const numero = normalizarBusqueda(p.number);
      const etiqueta = normalizarBusqueda(p.label);
      return { proyecto: p, numero, etiqueta, texto: `${numero} ${normalizarBusqueda(p.name)} ${etiqueta}` };
    }),
  };
}

/**
 * Proyectos que contienen TODAS las palabras buscadas (en el número o en el
 * nombre). Orden: primero el número exacto, después los que empiezan por lo
 * buscado y luego el resto, cada grupo en el orden del catálogo.
 */
export function buscarProyectos<T extends ProyectoBuscable>(catalogo: CatalogoOficial<T>, consulta: string, maximo = 50):
  { resultados: T[]; total: number } {
  const q = normalizarBusqueda(consulta);
  if (!q) return { resultados: catalogo.proyectos.slice(0, maximo), total: catalogo.proyectos.length };
  const palabras = q.split(' ');
  const exactos: T[] = [];
  const empiezan: T[] = [];
  const resto: T[] = [];
  for (const x of catalogo.indice) {
    if (!palabras.every((w) => x.texto.includes(w))) continue;
    if (x.numero === q) exactos.push(x.proyecto);
    else if (x.numero.startsWith(q) || x.etiqueta.startsWith(q)) empiezan.push(x.proyecto);
    else resto.push(x.proyecto);
  }
  const todos = [...exactos, ...empiezan, ...resto];
  return { resultados: todos.slice(0, maximo), total: todos.length };
}

/** El proyecto cuya etiqueta o cuyo número es exactamente lo escrito (sin mayúsculas ni acentos), o null. */
export function proyectoExacto<T extends ProyectoBuscable>(catalogo: CatalogoOficial<T>, texto: string): T | null {
  const q = normalizarBusqueda(texto);
  if (!q) return null;
  return catalogo.indice.find((x) => x.etiqueta === q)?.proyecto ?? catalogo.indice.find((x) => x.numero === q)?.proyecto ?? null;
}

/**
 * Proyectos de los selectores «Focus proyecto» con catálogo oficial (miles de
 * proyectos): solo los que usan los ensayos, en el orden del catálogo y, al
 * final, los que no están en él (históricos o escritos a mano).
 */
export function proyectosConEnsayos(catalogo: string[], usados: Iterable<string>): string[] {
  const enUso = new Set([...usados].filter(Boolean));
  const ordenados = catalogo.filter((p) => enUso.has(p));
  const enCatalogo = new Set(ordenados);
  return [...ordenados, ...[...enUso].filter((p) => !enCatalogo.has(p)).sort((a, b) => a.localeCompare(b))];
}

/** ¿Coincide el texto con la búsqueda (todas las palabras, sin mayúsculas ni acentos)? Para filtrar listas sencillas. */
export function coincideBusqueda(consulta: string, ...textos: string[]): boolean {
  const q = normalizarBusqueda(consulta);
  if (!q) return true;
  const texto = normalizarBusqueda(textos.join(' '));
  return q.split(' ').every((w) => texto.includes(w));
}
