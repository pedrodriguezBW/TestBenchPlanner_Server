import { Icono } from '../../componentes/Icono';
import { api } from '../../api/cliente';
import { usePlanificador } from '../../estado/Planificador';
import { dia } from '../../utilidades/fechas';

/*
 * Tools (solo Admin): mantenimiento de las preferencias de este navegador.
 *
 * En el servidor (S2) el calendario es común y «Reset» solo borra las
 * preferencias de pantalla de ESTE navegador: no toca nada compartido.
 */
export function ConfigHerramientas() {
  const { vista, sesion, soloLectura } = usePlanificador();
  const enServidor = !!sesion?.modoServidor;

  const reiniciarLocal = async () => {
    if (enServidor) {
      // Aplicación compartida: el calendario es de todos; solo se olvidan las preferencias de este navegador.
      if (!window.confirm('Reset the display preferences of THIS browser? (shared data is not touched)')) return;
      Object.keys(localStorage).filter((k) => /^(tbp_|bw_)/.test(k)).forEach((k) => localStorage.removeItem(k));
      window.location.reload();
      return;
    }
    if (!window.confirm('Reset all LOCAL data to seed? (SharePoint no se toca)')) return;
    // Lo local de la versión nueva: preferencias de pantalla de este navegador y
    // calendario de este PC (año actual, festivos de Vigo, saltar festivos).
    const anio = (dia(vista?.hoy) ?? new Date()).getFullYear();
    try {
      const c = await api.cambiarAnioCalendario(anio);
      await api.guardarCalendario({ ...c, saltarFestivos: true });
    } catch {
      // sin backend: al menos se limpian las preferencias
    }
    Object.keys(localStorage).filter((k) => /^(tbp_|bw_)/.test(k)).forEach((k) => localStorage.removeItem(k));
    window.location.reload();
  };

  return (
    <div className="sec" id="config-herramientas">
      <h2><Icono nombre="tools" /> Tools</h2>
      <div className="hint">Browser maintenance. Admin only.</div>
      <div className="cfg-tools">
        <button className="btn" style={{ background: 'var(--danger)', color: '#2a0b0b' }} disabled={soloLectura && !enServidor} onClick={() => void reiniciarLocal()}><Icono nombre="undo" /> {enServidor ? 'Reset (this browser)' : 'Reset (local)'}</button>
      </div>
      <div className="hint" style={{ marginTop: 10 }}>
        {enServidor ? 'Reset clears only the display preferences of this browser.'
          : 'Reset restores this PC’s local defaults without changing shared data.'}
      </div>
    </div>
  );
}
