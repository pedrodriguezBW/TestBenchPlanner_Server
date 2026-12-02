
import test from 'node:test';
import assert from 'node:assert/strict';
import { enlaceTiming, grupoOrden, leerRutaTiming, nuevoOrdenDiario, ordenarCola, ordenarTareas, opcionesFiltrosTiming, coincideFiltrosTiming, tituloTareaTiming, vistaInicialTiming, vistasTiming } from '../target-test/bloques/timing/modelo.js';

test('abre enlaces de Timing sin capturar la navegación histórica del Planner', () => {
  assert.equal(leerRutaTiming('#/timing'), null);
  assert.equal(leerRutaTiming('#/shaker%2F1'), null);
  assert.deepEqual(leerRutaTiming(enlaceTiming()), {});
  assert.deepEqual(leerRutaTiming(enlaceTiming('planificacion', 42)), { vista: 'planificacion', id: 42 });
  assert.deepEqual(leerRutaTiming('#/timing/planificacion/tarea/no-valida'), { invalida: true });
  assert.deepEqual(leerRutaTiming('#/timing/configuracion/tarea/42'), { invalida: true });
});

test('oculta Timing sin un perfil y elige la vista principal por perfil', () => {
  assert.deepEqual(vistasTiming({ modoServidor: true, esAdmin: true, timingRoles: [] }), []);
  assert.deepEqual(vistasTiming({ modoServidor: false, timingRoles: ['tecnico'] }), []);
  const tecnico = vistasTiming({ modoServidor: true, rol: 'readonly', timingRoles: ['solicitante', 'tecnico'] });
  assert.deepEqual(tecnico, ['solicitudes', 'cola', 'historico']);
  assert.equal(vistaInicialTiming(tecnico), 'cola');
  assert.equal(vistaInicialTiming([...tecnico, 'planificacion']), 'planificacion');
});

test('ordena la cola como Timing R&T: orden del día, cola (9) y genéricas (99), después prioridad', () => {
  const tareas = [
    { id: 1, ordenDiario: 9, prioridad: 2 },
    { id: 2, ordenDiario: 1, prioridad: 50 },
    { id: 3, ordenDiario: 99, prioridad: 999 },
    { id: 4, ordenDiario: 0, prioridad: 100 },
    { id: 5, prioridad: 1 },
    { id: 6, ordenDiario: -0.5 },
  ];
  assert.deepEqual(ordenarCola(tareas).map((t) => t.id), [6, 4, 2, 5, 1, 3]);
  assert.deepEqual(tareas.map(grupoOrden), ['cola', 'dia', 'final', 'dia', 'cola', 'dia']);
});

test('el panel del coordinador numera el día y solo envía lo que cambia', () => {
  const a = { id: 1, ordenDiario: 1 }, b = { id: 2, ordenDiario: 9 }, c = { id: 3, ordenDiario: 0 }, d = { id: 4, ordenDiario: 99 }, e = { id: 5, ordenDiario: 3 };
  const cambios = nuevoOrdenDiario({ dia: [a, b], cola: [c, { id: 6, ordenDiario: 9.5 }], final: [d, e] });
  assert.deepEqual(cambios.map((x) => [x.tarea.id, x.ordenDiario]), [[2, 2], [3, 9], [5, 99]]);
  // Sin mover nada no hay cambios, aunque el día empiece en 0.
  assert.deepEqual(nuevoOrdenDiario({ dia: [c, a], cola: [b], final: [d] }), []);
});

test('ordena los números de proyecto y deja al final las tareas sin número', () => {
  const tareas = [{ id: 1, cuenta: '010' }, { id: 2, cuenta: '002' }, { id: 3 }];
  assert.deepEqual(ordenarTareas(tareas, { columna: 'cuenta', descendente: false }).map((t) => t.id), [2, 1, 3]);
  assert.deepEqual(ordenarTareas(tareas, { columna: 'cuenta', descendente: true }).map((t) => t.id), [1, 2, 3]);
});

test('mantiene los valores importados de proyectos y bancos, pero toma las personas solo del catálogo', () => {
  const tareas = [{ cuenta: '00123', proyecto: 'Proyecto histórico', responsableOrigen: 'Responsable importado',
    tecnicoOrigen: 'Técnico importado', tecnico: 'ajeno@ejemplo', banco: 'Banco 3' }];
  const opciones = {
    proyectos: [{ nombre: 'Proyecto actual', cuenta: '00456' }], equipos: [],
    personas: [
      { email: 'ana@ejemplo', nombre: 'Ana', responsable: true, tecnico: true },
      { email: 'ana2@ejemplo', nombre: 'Ana', responsable: true, tecnico: true },
      { email: 'coordinador@ejemplo', nombre: 'Coordinador', responsable: true, tecnico: true, coordinador: true },
      { email: 'solicitante@ejemplo', nombre: 'Solicitante', responsable: true, tecnico: true, solicitante: true },
      { email: 'berta@ejemplo', nombre: 'Berta', responsable: true, tecnico: false, coordinador: true },
      { email: 'carla@ejemplo', nombre: 'Carla', responsable: true, tecnico: false },
      { email: 'externo@ejemplo', nombre: 'Externo', responsable: false, tecnico: false },
    ],
  };
  assert.deepEqual(opcionesFiltrosTiming(tareas, opciones), {
    proyecto: [{ valor: 'Proyecto actual', etiqueta: 'Proyecto actual' }, { valor: 'Proyecto histórico', etiqueta: 'Proyecto histórico' }],
    cuenta: [{ valor: '00123', etiqueta: '00123' }, { valor: '00456', etiqueta: '00456' }],
    responsable: [{ valor: 'berta@ejemplo', etiqueta: 'Berta' }, { valor: 'carla@ejemplo', etiqueta: 'Carla' }],
    tecnico: [{ valor: 'ana@ejemplo', etiqueta: 'Ana (ana@ejemplo)' }, { valor: 'ana2@ejemplo', etiqueta: 'Ana (ana2@ejemplo)' }],
    banco: [{ valor: 'Banco 3', etiqueta: 'Banco 3' }],
  });
});

test('combina búsqueda parcial general con filtros exactos por valor o por correo', () => {
  const t = { id: 25, origenId: 264, codigo: 'HEAT-3', descripcion: 'Inspección', tipo: 'HEAT', disponible: true,
    proyecto: 'Motor grande', cuenta: '00042', banco: 'Banco 10', responsable: 'ana@ejemplo', tecnico: 'bea@ejemplo', tecnicoNombre: 'Bea' };
  const f = { tipo: 'HEAT', disponibilidad: 'si', proyecto: 'Motor grande', cuenta: '00042', banco: 'Banco 10',
    responsable: 'ana@ejemplo', tecnico: 'bea@ejemplo' };
  for (const texto of ['heat-', 'inspec', '26', '']) assert.equal(coincideFiltrosTiming(t, f, texto), true);
  assert.equal(coincideFiltrosTiming(t, f, '25'), false);
  for (const [campo, valor] of Object.entries({ proyecto: 'Motor', cuenta: '42', banco: 'Banco 1',
    responsable: 'ana', tecnico: 'Bea', tipo: 'HE', disponibilidad: 'no' })) {
    assert.equal(coincideFiltrosTiming(t, { ...f, [campo]: valor }, ''), false, campo);
  }
  assert.equal(coincideFiltrosTiming(t, { ...f, proyecto: 'Motor renombrado' }, '', 'Motor renombrado'), true);
  assert.equal(coincideFiltrosTiming({ ...t, tecnico: '', tecnicoOrigen: 'bea@ejemplo' }, f, ''), false);
});

test('filtra En proceso por estado y conserva Disponible y No disponible por indicador', () => {
  const tareas = ['pendiente', 'en-proceso', 'cerrada', 'cancelada'].flatMap((estado) =>
    [true, false].map((disponible) => ({ estado, disponible })));
  const filtrar = (disponibilidad) => tareas.filter((t) => coincideFiltrosTiming(t, { disponibilidad }, ''));
  assert.deepEqual(filtrar('en-proceso'), tareas.slice(2, 4));
  assert.deepEqual(filtrar('si'), tareas.filter((t) => t.disponible));
  assert.deepEqual(filtrar('no'), tareas.filter((t) => !t.disponible));
  assert.deepEqual(filtrar(''), tareas);
});

test('el título de lista identifica la tarea aunque no tenga proyecto o banco', () => {
  const t = { codigo: 'HEAT-3', proyecto: 'Motor', banco: 'Banco 1', descripcion: 'Inspección' };
  assert.equal(tituloTareaTiming(t), 'HEAT-3 · Motor · Banco 1');
  assert.equal(tituloTareaTiming({ codigo: 'HEAT-3' }, 'Motor'), 'HEAT-3 · Motor');
  assert.equal(tituloTareaTiming({ codigo: 'HEAT-3' }), 'HEAT-3');
});
