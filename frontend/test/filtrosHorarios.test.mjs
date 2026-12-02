import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogoHorarios, ensayosVisibles, proponerFiltro, resolverFiltros } from '../target-test/bloques/configuracion/filtrosHorarios.js';

const grupo = (area, clave, ...bancos) => ({ area, clave, nombre: 'Categoría con nombre compartido', bancos: bancos.map((nombre) => ({ nombre })) });
const vista = {
  areas: [{ clave: 'NUEVA', nombre: 'Área norte' }, { clave: 'SUR', nombre: 'Área sur' }, { clave: 'VACIA', nombre: 'Área sin categorías' }],
  grupos: [grupo('NUEVA', 'n1', 'N-1', 'N-2'), grupo('NUEVA', 'n2', 'N-3'), grupo('SUR', 's1', 'S-1'), grupo('SUR', 's2')],
};
const catalogo = catalogoHorarios(vista);

test('usa el catálogo dinámico, la clave de categoría y la preferencia de banco anterior', () => {
  assert.deepEqual(catalogo.map((a) => a.nombre), ['Área norte', 'Área sur', 'Área sin categorías']);
  const inicial = resolverFiltros(catalogo, null, 'N-3');
  assert.deepEqual(inicial.seleccion, { area: 'NUEVA', categoria: 'n2', banco: 'N-3' });
  assert.deepEqual(inicial.categorias.map((c) => c.clave), ['n1', 'n2']);
  assert.deepEqual(resolverFiltros(catalogo, { area: 'NUEVA', categoria: 'n1', banco: 'N-2' }, 'N-3').seleccion,
    { area: 'NUEVA', categoria: 'n1', banco: 'N-2' });
});

test('resuelve ambos descendientes en cascada y no conserva un banco de otro padre', () => {
  const inicial = resolverFiltros(catalogo, null, 'N-2').seleccion;
  const otraCategoria = resolverFiltros(catalogo, { ...inicial, categoria: 'n2' });
  assert.deepEqual(otraCategoria.seleccion, { area: 'NUEVA', categoria: 'n2', banco: 'N-3' });
  assert.deepEqual(otraCategoria.bancos.map((b) => b.nombre), ['N-3']);
  const otraArea = resolverFiltros(catalogo, { ...inicial, area: 'SUR' }, 'N-2');
  assert.deepEqual(otraArea.seleccion, { area: 'SUR', categoria: 's1', banco: 'S-1' });
  assert.deepEqual(otraArea.bancos.map((b) => b.nombre), ['S-1']);
});

test('no cambia ningún filtro si se cancela el descarte de un borrador', () => {
  const actual = resolverFiltros(catalogo, null, 'N-2').seleccion;
  assert.equal(proponerFiltro(catalogo, actual, { area: 'SUR' }, () => false), null);
  assert.equal(proponerFiltro(catalogo, actual, { categoria: 'n2' }, () => false), null);
  assert.equal(proponerFiltro(catalogo, actual, { banco: 'N-1' }, () => false), null);
  assert.equal(proponerFiltro(catalogo, actual, { area: 'NUEVA' }, () => assert.fail('no cambió la selección')), null);
  assert.deepEqual(proponerFiltro(catalogo, actual, { area: 'SUR' }, () => true), { area: 'SUR', categoria: 's1', banco: 'S-1' });
  assert.deepEqual(actual, { area: 'NUEVA', categoria: 'n1', banco: 'N-2' });
});

test('deja el banco sin seleccionar en áreas o categorías vacías; no vuelve al banco anterior', () => {
  const anterior = { area: 'SUR', categoria: 's1', banco: 'S-1' };
  assert.deepEqual(resolverFiltros(catalogo, { ...anterior, area: 'VACIA' }).seleccion,
    { area: 'VACIA', categoria: '', banco: '' });
  assert.deepEqual(resolverFiltros(catalogo, { ...anterior, categoria: 's2' }).seleccion,
    { area: 'SUR', categoria: 's2', banco: '' });
  assert.deepEqual(resolverFiltros(catalogoHorarios({ ...vista, areas: [] }), anterior).seleccion,
    { area: '', categoria: '', banco: '' });
});

test('revalida la selección cuando el catálogo elimina o mueve un banco', () => {
  const anterior = { area: 'NUEVA', categoria: 'n1', banco: 'N-2' };
  const grupos = [grupo('NUEVA', 'n1', 'N-1'), grupo('SUR', 's1', 'S-1', 'N-2')];
  assert.deepEqual(resolverFiltros(catalogoHorarios({ ...vista, grupos }), anterior).seleccion,
    { area: 'NUEVA', categoria: 'n1', banco: 'N-1' });
});

test('filtra por fin real del año del backend, con ambos límites y sin cambiar los activos', () => {
  const ensayo = (id, fin, cerrado = true, especial = false) => ({ id, fin, cerrado, especial });
  const ensayos = [
    ensayo('activo-sin-fechas', null, false), ensayo('activo-otro-año', '2025-05-12', false),
    ensayo('diciembre anterior', '2025-12-31'), ensayo('enero', '2026-01-01'), ensayo('mitad', '2026-04-20'),
    ensayo('diciembre', '2026-12-31'), ensayo('enero siguiente', '2027-01-01'), ensayo('sin fin real', null),
    ensayo('especial abierto', null, false, true), ensayo('especial cerrado', '2026-05-01', true, true),
  ];
  const ids = (verCerrados, hoy) => ensayosVisibles(ensayos, verCerrados, hoy.slice(0, 4)).map((e) => e.id);
  assert.deepEqual(ids(true, '2026-11-26'), ['activo-sin-fechas', 'activo-otro-año', 'enero', 'mitad', 'diciembre']);
  assert.deepEqual(ids(false, '2026-11-26'), ['activo-sin-fechas', 'activo-otro-año']);
  assert.deepEqual(ids(true, '2027-01-01'), ['activo-sin-fechas', 'activo-otro-año', 'enero siguiente']);
});
