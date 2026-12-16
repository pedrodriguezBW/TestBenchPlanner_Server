import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buscarProyectos, coincideBusqueda, crearCatalogoOficial, normalizarBusqueda, proyectoExacto, proyectosConEnsayos,
} from '../target-test/utilidades/buscarProyectos.js';

// D70: catálogo oficial de prueba (mismo formato que projectItems del backend).
const ficha = (number, name) => ({ id: 0, label: `${number} - ${name}`, number, name, official: true, inLastCatalog: true });
const catalogo = crearCatalogoOficial([
  ficha('NA', 'Integration - 2 in 1'),
  ficha('ARA-021', 'V2P Visctronic - A44 heavy tractor'),
  ficha('05135', 'Turbo Actuator - SBA'),
  ficha('10606', 'EGR Module - Gamma2 1.5L MPI'),
  ficha('106060', 'Cámara climática'),
  ficha('80002067', 'HVCH - CX735 400V 5kW'),
  ficha('80001867', 'HVCH - CX735 PHEV HVCH_replaced by 80002067'),
  ficha('99999', 'HVCH - CX735 400V 5kW'),
]);
const numeros = (r) => r.resultados.map((p) => p.number);

test('normaliza sin mayúsculas, sin acentos y con los espacios reducidos', () => {
  assert.equal(normalizarBusqueda('  Cámara   CLIMÁTICA '), 'camara climatica');
  assert.equal(normalizarBusqueda('ÑANDÚ'), 'nandu');
  assert.equal(normalizarBusqueda(''), '');
});

test('busca por un trozo del número o del nombre, sin mayúsculas ni acentos', () => {
  assert.deepEqual(numeros(buscarProyectos(catalogo, 'ara-0')), ['ARA-021']);
  assert.deepEqual(numeros(buscarProyectos(catalogo, 'visctronic')), ['ARA-021']);
  assert.deepEqual(numeros(buscarProyectos(catalogo, 'CAMARA')), ['106060']);
  assert.deepEqual(numeros(buscarProyectos(catalogo, 'climatica cam')), ['106060'], 'varias palabras en cualquier orden');
  assert.deepEqual(numeros(buscarProyectos(catalogo, '0513')), ['05135'], 'ceros iniciales');
  assert.deepEqual(numeros(buscarProyectos(catalogo, 'na')).slice(0, 1), ['NA'], 'NA es un número literal y va primero');
  assert.deepEqual(numeros(buscarProyectos(catalogo, 'zzz')), []);
});

test('el número exacto va primero, después los que empiezan por lo buscado y luego el resto', () => {
  assert.deepEqual(numeros(buscarProyectos(catalogo, '10606')), ['10606', '106060']);
  assert.deepEqual(numeros(buscarProyectos(catalogo, '80002067')), ['80002067', '80001867'],
    'el que solo lo menciona en el nombre, detrás');
});

test('nombres repetidos con distinto número salen los dos', () => {
  assert.deepEqual(numeros(buscarProyectos(catalogo, 'cx735 400v')), ['80002067', '99999']);
});

test('límite de resultados con el total', () => {
  const r = buscarProyectos(catalogo, 'hvch', 2);
  assert.equal(r.resultados.length, 2);
  assert.equal(r.total, 3);
  assert.equal(buscarProyectos(catalogo, '', 3).total, 8, 'sin consulta: todo el catálogo');
});

test('proyecto exacto por etiqueta o por número (para aceptar lo escrito al salir de la casilla)', () => {
  assert.equal(proyectoExacto(catalogo, 'ara-021')?.label, 'ARA-021 - V2P Visctronic - A44 heavy tractor');
  assert.equal(proyectoExacto(catalogo, '106060 - CAMARA CLIMATICA')?.number, '106060');
  assert.equal(proyectoExacto(catalogo, '1060'), null);
  assert.equal(proyectoExacto(catalogo, ''), null);
  assert.ok(catalogo.etiquetas.has('NA - Integration - 2 in 1'));
});

test('coincidencia simple para filtrar listas (Configuration › Projects)', () => {
  assert.ok(coincideBusqueda('camara 1060', '106060', 'Cámara climática'));
  assert.ok(!coincideBusqueda('camara 999', '106060', 'Cámara climática'));
  assert.ok(coincideBusqueda('', 'x'));
});

test('foco de proyecto con catálogo oficial: solo los que usan los ensayos', () => {
  const lista = catalogo.proyectos.map((p) => p.label);
  assert.deepEqual(proyectosConEnsayos(lista, ['05135 - Turbo Actuator - SBA', '', 'Histórico B', 'NA - Integration - 2 in 1', 'Histórico A']),
    ['NA - Integration - 2 in 1', '05135 - Turbo Actuator - SBA', 'Histórico A', 'Histórico B']);
});
