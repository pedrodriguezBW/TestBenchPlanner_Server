import test from 'node:test';
import assert from 'node:assert/strict';
import { inicioLaborable, tipoEnBanco, valoresIniciales, franjasElectricas, ordenar, pausa, fin, fecha, precio } from '../target-test/bloques/configuracion/secuencia.js';

const a = { inicio: '2026-11-20T23:55', nombre:'A', segundos:603, precio:10.72, tarifa:64 };
const b = { ...a, inicio:'2026-11-21T00:10:03', nombre:'B', segundos:3600, precio:48 };

test('secuencia conserva segundos y huecos al reordenar', () => {
  assert.equal(fecha(fin(a)), '2026-11-21T00:05:03');
  assert.equal(precio(a.segundos,a.tarifa),10.72);
  const lista = ordenar([a,b], 1, {}, 0);
  assert.equal(lista[0].nombre, 'B');
  assert.equal(lista[0].precio, 48);
  assert.equal(pausa(lista,1),300);
  assert.equal(fecha(fin(lista[1])),fecha(fin(b)));
});

test('ampliar o desplazar conserva la pausa y el precio del siguiente ensayo', () => {
  const lista = ordenar([a,b],0,{segundos:1200});
  assert.equal(lista[1].inicio,'2026-11-21T00:20:00');
  assert.equal(lista[1].precio,48);
  assert.equal(b.inicio,'2026-11-21T00:10:03');
});

test('solo cuatro celdas activas en 48 días de reserva para un ensayo de 10 a 12', () => {
  const grid = franjasElectricas([{ ...a, inicio:'2026-11-04T10:00', segundos:7200 }], '2026-11-04', 48);
  assert.deepEqual([...grid.keys()], [20,21,22,23]);
  for (const [p] of grid.values()) assert.equal(p.hasta - p.desde, 1800);
  assert.equal(franjasElectricas([], '2026-11-04', 48).size, 0);
});

test('la rejilla reparte segundos entre días y deja huecos dentro de una celda', () => {
  const grid = franjasElectricas([a,b], '2026-11-20', 2);
  assert.deepEqual([...grid.keys()], [47,48,49,50]);
  assert.equal(grid.get(47)[0].desde,1500);
  assert.deepEqual(grid.get(48).map(p => [p.desde,p.hasta]), [[0,303],[603,1800]]);
  assert.equal(grid.get(50)[0].hasta,603);
});

test('la tarifa fija sustituye a la del banco por hora y solo al añadir el paso', () => {
  const tipo = { nombre:'E-01', segundos:7200, activo:true, tarifaFija:70 };
  const registro = valoresIniciales(tipo,44);
  assert.deepEqual(registro,{tarifa:70, precio:140});
  tipo.tarifaFija = null;
  assert.equal(valoresIniciales(tipo,44).precio,88);
  assert.equal(registro.precio,140);
  assert.equal(valoresIniciales({...tipo,tarifaFija:0},44).precio,0);
});

test('compatibilidad, horas y tarifas independientes por banco sin modificar el tipo ni reservas', () => {
  const tipo = {nombre:'E-01', activo:true, segundos:7200, tarifaFija:60, porBanco:{
    '1': { segundos:5400, tarifaFija:70 },
    '2': { segundos:10800, tarifaFija:50 },
    '3': { compatible:false }
  }};
  const a = tipoEnBanco(tipo,'1');
  const b = tipoEnBanco(tipo,'2');
  const valores = valoresIniciales(a,44);
  assert.equal(valores.precio,105);
  assert.equal(valoresIniciales(b,74).precio,150);
  assert.equal(tipoEnBanco(tipo,'3').activo,false);
  assert.equal(valoresIniciales(tipoEnBanco(tipo,'4'),64).precio,120);
  assert.equal(tipoEnBanco({...tipo,activo:false},'1').activo,false);
  tipo.porBanco['1'].tarifaFija = 0;
  assert.equal(valoresIniciales(tipoEnBanco(tipo,'1'),44).precio,0);
  assert.equal(valores.precio,105);
  assert.equal(tipo.segundos,7200);
});

test('Weekend No exige un hueco continuo y permite terminar justo a medianoche', () => {
  const festivos = new Set(['2026-11-23']);
  const inicio = '2026-11-20T23:55';
  assert.equal(inicioLaborable(inicio, 300, '2026-11-20', festivos), inicio + ':00');
  assert.equal(inicioLaborable(inicio, 301, '2026-11-24', festivos), '2026-11-24T00:00:00');
  assert.equal(inicioLaborable('2026-11-21T06:00', 603, '2026-11-23', festivos), null);
  assert.equal(inicioLaborable('2026-11-22T13:00', 603, '2026-11-24', festivos), '2026-11-24T00:00:00');
});
