import type { UsuarioLista } from '../api/tipos';

/** Los filtros de cuentas de TBP no usan el catálogo legacy ni los roles de Timing. */
export function responsablesFiltrables(usuarios: readonly UsuarioLista[]): string[] {
  return [...new Set(usuarios.filter(({ role }) => ['admin', 'editor'].includes((role ?? '').trim().toLowerCase()))
    .map(({ responsibleName }) => (responsibleName ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
