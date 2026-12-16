import type { UsuarioLista } from '../api/tipos';

/** Los filtros de responsables usan las cuentas Admin y Editor de TBP, no el catálogo legacy. */
export function responsablesFiltrables(usuarios: readonly UsuarioLista[]): string[] {
  return [...new Set(usuarios.filter(({ role }) => ['admin', 'editor'].includes((role ?? '').trim().toLowerCase()))
    .map(({ responsibleName }) => (responsibleName ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
