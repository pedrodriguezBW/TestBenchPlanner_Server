/** Abre el banco por la ruta de App; VistaBanco centra y resalta el ensayo. */
export function abrirEnsayo(banco: string, id: string, cerrado = false) {
  try {
    sessionStorage.setItem('tbp_abrir_ensayo', JSON.stringify({ banco, id, cerrado }));
  } catch {
    // Sin almacenamiento de sesión se abre el banco sin resaltar la fila.
  }
  window.location.hash = '/' + encodeURIComponent(banco);
}
