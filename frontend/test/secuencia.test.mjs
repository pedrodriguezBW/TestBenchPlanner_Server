import test from 'node:test';
import assert from 'node:assert/strict';
import { ordenar, pausa, fin, fecha, precio } from '../target-test/bloques/configuracion/secuencia.js';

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
