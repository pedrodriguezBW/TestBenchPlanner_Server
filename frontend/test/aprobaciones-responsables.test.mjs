import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoAprobacionEnsayo, filtrarAprobaciones, ordenarAprobaciones } from '../target-test/utilidades/aprobaciones.js';
import { responsablesFiltrables } from '../target-test/utilidades/responsables.js';

test('el catálogo combina búsqueda sin distinción de mayúsculas y filtro exacto de estado', () => {
  const lista = [
    { id: 42, requester: 'Alice', service: 'Thermal endurance', raw: 'Approved', status: 'approved' },
    { id: 43, requester: 'Bob', service: 'Thermal check', raw: 'Pending', status: 'pending' },
    { id: 44, requester: 'Alice', service: 'Other', raw: 'NA', status: 'na' },
  ];
  assert.deepEqual(filtrarAprobaciones(lista, '  THERMAL ', 'Pending').map((a) => a.id), [43]);
  assert.deepEqual(filtrarAprobaciones(lista, 'alice').map((a) => a.id), [42, 44]);
  assert.deepEqual(filtrarAprobaciones(lista, '42'), [lista[0]]);
  assert.deepEqual(filtrarAprobaciones(lista, '', 'NA'), [lista[2]]);
});

test('Approval IDs se ordena numéricamente sin mutar los registros de entrada', () => {
  const lista = [100, 2, 11].map((id) => ({ id }));
  const ids = (direccion) => ordenarAprobaciones(lista, { campo: 'id', direccion }).map((a) => a.id);
  assert.deepEqual(ids('ascending'), [2, 11, 100]);
  assert.deepEqual(ids('descending'), [100, 11, 2]);
  assert.deepEqual(lista.map((a) => a.id), [100, 2, 11]);
});

test('Requester name se ordena alfabéticamente y conserva el desempate por ID', () => {
  const lista = [{ id: 3, requester: 'Álice' }, { id: 2, requester: 'Bob' }, { id: 1, requester: 'alice' }];
  const ids = (direccion) => ordenarAprobaciones(lista, { campo: 'requester', direccion }).map((a) => a.id);
  assert.deepEqual(ids('ascending'), [1, 3, 2]);
  assert.deepEqual(ids('descending'), [2, 1, 3]);
});

test('clasifica ID ausente y presente sin aprobar y excluye cerrados y tipos especiales', () => {
  const estados = { 1: 'approved', 2: 'pending', 3: 'rejected', 4: 'na' };
  const fila = (approvalId, cerrado = false, tipoEspecial = false) => ({ cerrado, datos: { approvalId }, calculo: { tipoEspecial } });
  assert.equal(estadoAprobacionEnsayo(fila(undefined), estados), 'sinId');
  assert.equal(estadoAprobacionEnsayo(fila('  '), estados), 'sinId');
  assert.equal(estadoAprobacionEnsayo(fila(' 1 '), estados), null);
  for (const id of ['2', '3', '4', 'unknown']) assert.equal(estadoAprobacionEnsayo(fila(id), estados), 'noAprobado');
  assert.equal(estadoAprobacionEnsayo(fila('', true), estados), null);
  assert.equal(estadoAprobacionEnsayo(fila('', false, true), estados), null);
});

test('solo Admin y Editor normalizados son seleccionables en filtros de cuentas TBP', () => {
  const usuarios = [
    { role: '  EdItOR ', responsibleName: ' Editor ' },
    { role: 'ADMIN', responsibleName: 'Admin' },
    { role: 'Editor', responsibleName: 'Editor' },
    { role: 'ReadOnly', responsibleName: 'Reader' },
    { role: 'LabUser', responsibleName: 'Lab' },
    { role: 'Lab User', responsibleName: 'Lab 2' },
    { role: '', responsibleName: 'Legacy' },
    { role: 'readonly', responsibleName: 'Timing only', timingRoles: ['administrador'] },
    { role: 'Editor', responsibleName: '' },
  ];
  assert.deepEqual(responsablesFiltrables(usuarios), ['Admin', 'Editor']);
});
