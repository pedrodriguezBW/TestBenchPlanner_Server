import { Icono } from '../../componentes/Icono';
import { useEffect, useRef, useState } from 'react';
import { apiRaven, type PrevisualizacionRaven, type VinculoRaven } from '../../api/raven';
import type { FilaEnsayo, Vista } from '../../api/tipos';
import { Dialogo } from '../../componentes/Dialogo';

const CAMPOS: Record<string, string> = {
  proyectoId: 'Project reference', proyecto: 'Project Name', cuenta: 'Project Number', responsable: 'Task owner',
  fechaEnsayo: 'Scheduled test date', horasEstimadas: 'Estimated hours', banco: 'Test bench', camara: 'Climate chamber',
};

function EnlaceRaven({ tarea, texto = tarea.codigo }: { tarea: VinculoRaven; texto?: string }) {
  return <a className="raven-task-link" href={tarea.url} target="_blank" rel="noopener noreferrer" title={`Open Raven task ${tarea.codigo}`} aria-label={`Open Raven task ${tarea.codigo}`}>
    <Icono nombre="raven" /> <span>{texto}</span> <Icono nombre="link" />
  </a>;
}

export function useRavenBanco(banco: string, habilitada: boolean, soloLectura: boolean, vista?: Vista | null) {
  const [vinculos, setVinculos] = useState<{ banco: string; tareas: Record<string, VinculoRaven> }>();
  const [revision, refrescar] = useState(0);
  const [abierto, setAbierto] = useState<{ banco: string; id: string; vinculo?: VinculoRaven }>();
  const filas = vista?.bancos[banco];

  useEffect(() => {
    if (!habilitada) return;
    let vigente = true;
    apiRaven.vinculos(banco).then((tareas) => { if (vigente) setVinculos({ banco, tareas }); })
      .catch(() => { if (vigente) setVinculos(undefined); });
    return () => { vigente = false; };
  }, [habilitada, banco, revision, filas]);

  const accion = (fila: FilaEnsayo) => {
    if (!habilitada || vinculos?.banco !== banco || fila.optimista) return null;
    const vinculo = vinculos.tareas[fila.id];
    const compatible = !fila.calculo.tipoEspecial && !!fila.datos.project && !!fila.datos.resp;
    return <span className="raven-actions no-print" style={{ whiteSpace: 'nowrap' }}>
      {vinculo && <> <EnlaceRaven tarea={vinculo} /></>}
      {!soloLectura && compatible && <> <button className="btn sm"
        aria-label={vinculo ? 'Update Raven task' : 'Create Raven task'}
        title={vinculo ? 'Review changes to the linked Raven task' : 'Preview a new Raven task for this test'}
        onClick={() => setAbierto({ banco, id: fila.id, vinculo })}><Icono nombre="raven" /><span>{vinculo ? 'Update Raven task' : 'Create Raven task'}</span></button></>}
    </span>;
  };

  const dialogo = abierto?.banco === banco && habilitada && !soloLectura
    ? <RavenEnsayo key={abierto.id} {...abierto} cerrar={() => setAbierto(undefined)} guardar={(tarea) => {
      setVinculos((anterior) => ({ banco, tareas: { ...(anterior?.banco === banco ? anterior.tareas : {}), [abierto.id]: tarea } }));
      refrescar((r) => r + 1);
    }} /> : null;

  return { accion, dialogo };
}

function RavenEnsayo({ banco, id, vinculo, guardar, cerrar }: {
  banco: string; id: string; vinculo?: VinculoRaven; guardar: (tarea: VinculoRaven) => void; cerrar: () => void;
}) {
  const [previsualizacion, setPrevisualizacion] = useState<PrevisualizacionRaven>();
  const [resultado, setResultado] = useState<VinculoRaven>();
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(!!vinculo);
  const [revision, refrescar] = useState(0);
  const vigente = useRef(true);
  useEffect(() => {
    vigente.current = true;
    return () => { vigente.current = false; };
  }, []);

  useEffect(() => {
    if (!vinculo) return;
    let actual = true;
    apiRaven.previsualizar(banco, id).then((previo) => { if (actual) setPrevisualizacion(previo); })
      .catch((e: unknown) => { if (actual) setError(e instanceof Error ? e.message : 'Raven did not respond.'); })
      .finally(() => { if (actual) setOcupado(false); });
    return () => { actual = false; };
  }, [banco, id, vinculo, revision]);

  const aplicar = async () => {
    if (ocupado || (vinculo && !previsualizacion?.diferencias.length)) return;
    setOcupado(true);
    setError('');
    try {
      const enlace = previsualizacion ? await apiRaven.actualizar(banco, id, previsualizacion) : await apiRaven.crear(banco, id);
      if (vigente.current) {
        setResultado(enlace);
        guardar(enlace);
      }
    } catch (e) {
      if (vigente.current) {
        setError(e instanceof Error ? e.message : 'Raven did not respond.');
        if (vinculo) setPrevisualizacion(undefined);
      }
    } finally {
      if (vigente.current) setOcupado(false);
    }
  };

  const tarea = resultado ?? previsualizacion?.vinculo ?? vinculo;
  const titulo = vinculo ? 'Update Raven task' : 'Create Raven task';

  return <Dialogo abierto ancho="wide" onCerrar={() => { if (!ocupado) cerrar(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="raven-ensayo-titulo">
      <h3 id="raven-ensayo-titulo">{titulo}</h3>
      {tarea && <p><EnlaceRaven tarea={tarea} texto={`Open ${tarea.codigo} in Raven`} /></p>}
      {resultado && <p role="status">{vinculo ? 'Raven task updated.' : 'Raven task linked.'}</p>}
      {error && <p role="alert">{error}</p>}
      {ocupado && <p role="status">Contacting Raven…</p>}
      {!resultado && !vinculo && <p>Create a Test Lab task from this test?</p>}
      {!resultado && previsualizacion && (previsualizacion.diferencias.length ? <table className="done">
        <thead><tr><th>Field</th><th>Current in Raven</th><th>From TestBenchPlanner</th></tr></thead>
        <tbody>{previsualizacion.diferencias.map(({ campo, antes, despues }) => <tr key={campo}>
          <th scope="row">{CAMPOS[campo] ?? campo}</th><td>{antes || '—'}</td><td>{despues || '—'}</td>
        </tr>)}</tbody>
      </table> : <p>No changes to apply.</p>)}
      <div style={{ textAlign: 'right', marginTop: 14 }}>
        {!resultado && (!vinculo || !!previsualizacion?.diferencias.length) && <button className="btn" disabled={ocupado}
          onClick={() => void aplicar()}>{vinculo ? 'Apply changes' : 'Create Raven task'}</button>}
        {vinculo && error && <button className="btn ghost" onClick={() => {
          setOcupado(true); setError(''); refrescar((r) => r + 1);
        }}>Preview again</button>}
        {' '}<button className="btn ghost" disabled={ocupado} onClick={cerrar}>Close</button>
      </div>
    </section>
  </Dialogo>;
}
