'use strict';
// Crea su propio servidor local en un puerto libre. Nunca apunta a un servidor externo.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function comprobar(p, base, tema) {
  const errores = [];
  const capturar = async nombre => {
    if (!process.env.TBP_CAPTURAS) return;
    const destino = path.join(process.env.TBP_CAPTURAS, tema, nombre + '.png');
    await p.screenshot({ path: destino, animations: 'disabled' });
  };
  p.on('pageerror', e => errores.push(e.message));
  p.setDefaultTimeout(10000);
  await p.goto(base);
  const ir = texto => p.locator('nav .tab').filter({ hasText: texto }).first().click();
  const boton = nombre => p.getByRole('button', { name: nombre, exact: true }).first();
  if (tema === 'dark') await boton('Dark theme').click();
  await p.locator('html[data-theme=' + tema + ']').waitFor();
  await ir('About');
  await p.locator('#acerca-de .wordmark svg').waitFor();
  assert.match(await p.locator('#acerca-de').innerText(), /6\.0\.0/);
  await ir('Test Benches');
  await p.locator('.bc-searchline input').fill('Banco QA');
  await p.locator('.bc-result').click();
  assert.equal(await p.locator('.bc-hit').getAttribute('data-banco'), 'Banco QA');
  await ir('Banco QA');
  if (tema === 'light') await boton('Add test').click();
  const tipo = p.locator('tr[data-id] input[data-f=type]').first();
  await tipo.click();
  const lista = p.getByRole('listbox');
  await lista.getByRole('option', { name: 'Thermal Fatigue' }).waitFor();
  await capturar('Tipos de ensayo');
  await tipo.fill('therm fat');
  await tipo.press('ArrowDown');
  await tipo.press('Enter');
  await p.waitForFunction(() => document.querySelector('tr[data-id] input[data-f=type]')?.value === 'Thermal Fatigue');
  assert.equal(await tipo.inputValue(), 'Thermal Fatigue');
  await p.locator('tr[data-id] input[data-f=resp]').first().click();
  await lista.getByRole('option', { name: 'Laboratorio' }).click();
  await tipo.click();
  await tipo.press('Escape');
  assert.equal(await tipo.inputValue(), 'Thermal Fatigue');
  const inputs = p.locator('tr[data-id] select[data-f=inputs]').first();
  await inputs.click();
  await p.waitForFunction(() => document.querySelector('select[data-f=inputs]').matches(':open'));
  await capturar('Inputs');
  await p.keyboard.press('Escape');
  await inputs.selectOption('yes');
  assert.equal(await inputs.inputValue(), 'yes');
  assert.equal(await p.locator('.test-detail').count(), 0);
  assert.equal(await p.locator('td.record-actions .test-actions button').count(), 3);
  await boton('Additional fields').click();
  const campos = p.locator('.record-grid');
  const comprobarFila = async () => {
    const errores = await p.locator('table.work').evaluate(tabla => {
      const fila = tabla.querySelector('tr[data-id]');
      const fallos = [];
      const filas = [...tabla.querySelectorAll('tbody tr[data-id]')];
      if (new Set(filas.map(f => f.offsetHeight)).size > 1) fallos.push('Alturas desiguales');
      for (const celda of fila.cells) {
        const siguiente = celda.nextElementSibling;
        if (siguiente && celda.getBoundingClientRect().right > siguiente.getBoundingClientRect().left + 1)
          fallos.push('Solapamiento en ' + celda.dataset.col);
        if (celda.offsetTop !== fila.cells[0].offsetTop) fallos.push('Fila partida');
      }
      const titulo = tabla.querySelector('th[data-col=progPct] .colh-lbl');
      if (titulo.getClientRects().length !== 1) fallos.push('Cabecera de progreso partida');
      const progreso = fila.querySelector('[data-c=prog]');
      const barra = progreso.querySelector('progress').getBoundingClientRect();
      const texto = document.createRange();
      texto.selectNodeContents(progreso.querySelector('progress').nextSibling);
      const porcentaje = texto.getBoundingClientRect();
      if (porcentaje.left < barra.right || porcentaje.top >= barra.bottom || porcentaje.bottom <= barra.top)
        fallos.push('Porcentaje fuera de línea');
      return fallos;
    });
    assert.deepEqual(errores, []);
  };
  assert.equal(await p.locator('tr[data-id] [data-f=approvalId]').count(), 0);
  assert.equal(await campos.locator('[data-f=approvalId]').count(), 1);
  const tamano = p.viewportSize();
  for (const width of [768, 1024, 1280, 1440, 1600, 1920]) {
    await p.setViewportSize({ width, height: tamano.height });
    await comprobarFila();
  }
  await p.setViewportSize(tamano);
  await campos.locator('[data-f=comments]').fill('QA ' + tema);
  await campos.locator('[data-f=durManual]').fill('4');
  await campos.locator('[data-f=durManual]').blur();
  await p.locator('.interval').waitFor();
  await capturar('Detalle');
  await boton('Additional fields').click();
  await boton('Test record').click();
  assert.equal(await p.locator('.modal .record-field').count(), 34);
  await capturar('Ficha');
  const responsable = p.locator('.modal input[data-f=resp]');
  assert.equal(await responsable.inputValue(), 'Laboratorio');
  await responsable.click();
  await lista.getByRole('option', { name: 'Laboratorio' }).waitFor();
  await responsable.press('Escape');
  assert.equal(await p.locator('.modal [data-f=comments]').inputValue(), 'QA ' + tema);
  await p.locator('.modal [data-f=comments]').fill('Ficha ' + tema);
  await p.locator('.modal .queue-head button').click();
  const cabecera = clave => p.locator('th[data-col="' + clave + '"] .colh-lbl');
  const ordenVisible = () => p.locator('th[data-col]').evaluateAll(c => c.map(th => th.dataset.col));
  await cabecera('project').dragTo(cabecera('type'));
  const compacto = await ordenVisible();
  assert.deepEqual(compacto.slice(0, 3), ['prio', 'type', 'project']);
  await boton('All columns').click();
  assert.equal(await p.locator('th[data-col]').count(), 34);
  assert.equal(await p.locator('td.act').evaluate(td => getComputedStyle(td).textAlign), 'left');
  // Prueba del tamaño intrínseco sin emitir eventos de edición ni guardar datos.
  const medidas = await p.locator('table.work').evaluate(tabla => {
    const medir = campo => {
      const input = tabla.querySelector('input[data-f=' + campo + ']');
      const original = input.value;
      const antes = input.clientWidth;
      input.value = 'Texto de prueba largo '.repeat(6);
      const resultado = [antes, input.clientWidth, input.scrollWidth];
      input.value = original;
      return resultado;
    };
    return { tipo: medir('type'), notas: medir('comments') };
  });
  assert.ok(medidas.tipo[1] > medidas.tipo[0] && medidas.tipo[2] <= medidas.tipo[1] + 1);
  assert.equal(medidas.notas[0], medidas.notas[1]);
  await comprobarFila();
  await capturar('Columnas');
  const inicial = await ordenVisible();
  await cabecera('project').press('Alt+ArrowLeft');
  const completo = await ordenVisible();
  assert.equal(completo.indexOf('project'), inicial.indexOf('project') - 1);
  await boton('Compact').click();
  assert.deepEqual(await ordenVisible(), compacto);
  await boton('Full year').click();
  assert.equal(await p.locator('.bench-time > .periods > div').count(), 12);
  await capturar('Anual');
  await boton('Full schedule').click();
  await p.locator('#ganttbox .g-bar.interval').first().waitFor();
  await capturar('Full schedule');
  assert.equal(await p.locator('#bsdiv, #ganttbox .g-lwgrip').count(), 0);
  await p.locator('#sp-status').filter({ hasText: /Synced/ }).waitFor();
  const datos = await (await fetch(base + '/api/v1/planificacion')).json();
  assert.equal(datos.bancos['Banco QA'][0].datos.comments, 'Ficha ' + tema);
  await p.reload({ waitUntil: "networkidle" });
  await p.locator('html[data-theme=' + tema + ']').waitFor();
  await cabecera('project').waitFor();
  assert.deepEqual(await ordenVisible(), compacto);
  await boton('All columns').click();
  assert.deepEqual(await ordenVisible(), completo);
  await boton('Compact').click();
  await p.locator('.interval').click();
  assert.equal(await p.locator('.modal [data-f=comments]').inputValue(), 'Ficha ' + tema);
  await p.locator('.modal .queue-head button').click();
  const pestanas = p.locator('nav .tab');
  const titulos = (await pestanas.allTextContents()).map(t => t.trim());
  assert.ok(titulos.includes('Calendar') && titulos.includes('Projects') && titulos.includes('KPI History'));
  for (const [indice, titulo] of titulos.entries()) {
    const pestana = pestanas.nth(indice);
    await pestana.click();
    await p.waitForFunction(i => document.querySelectorAll('nav .tab')[i]?.matches('[aria-current=page]'), indice);
    await p.waitForFunction(() => {
      const texto = document.querySelector('main')?.innerText.trim();
      return texto && !/Loading[ ….]|Conectando…/.test(texto);
    });
    const desborde = await p.locator('main').evaluate(el => el.scrollWidth - el.clientWidth);
    assert.ok(desborde <= 2, titulo + ' desborda el panel en ' + desborde + ' px');
    await capturar(titulo.replaceAll('/', '-'));
  }
  console.log(tema, titulos.length, 'pantallas');
  const descarga = p.waitForEvent('download');
  await boton('Export read-only').click();
  const archivo = await (await descarga).path();
  const foto = await p.context().newPage();
  foto.setDefaultTimeout(10000);
  foto.on('pageerror', e => errores.push(e.message));
  // Servir el HTML descargado sin permitirle consultar el backend.
  await foto.route('**/*', ruta => ruta.request().isNavigationRequest()
    ? ruta.fulfill({ path: archivo, contentType: 'text/html' }) : ruta.abort());
  await foto.goto(base + '/snapshot.html');
  await foto.locator('.foto .wordmark svg').waitFor();
  await foto.locator('nav .tab').filter({ hasText: 'Banco QA' }).click();
  assert.equal(await foto.locator('.row-tools').count(), 0);
  await foto.getByRole('button', { name: 'Test record' }).click();
  assert.ok(await foto.locator('.modal [data-f=comments]').isDisabled());
  assert.equal(await foto.locator('.modal .campo-actions').count(), 0);
  await foto.close();

  // Estado declarado en plazo con una sugerencia de retraso todavía sin aplicar.
  // Sólo se modifica la respuesta en este navegador de pruebas.
  const ensayo = datos.bancos['Banco QA'][0];
  Object.assign(ensayo.calculo, { estado: 'running', estadoDeclarado: 'ok', sugerenciaAbierta: true });
  await p.route('**/api/v1/planificacion*', ruta => ruta.fulfill({ json: datos }));
  await p.reload({ waitUntil: "networkidle" });
  await ir('Banco QA');
  await boton('Test record').click();
  const estado = p.locator('.modal .campo-status');
  await estado.locator('.sug-badge').waitFor();
  for (const width of [768, 1024, 1277, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    const cabe = await estado.evaluate(campo => {
      const limite = campo.getBoundingClientRect();
      return [...campo.querySelectorAll('select, button')].every(control => {
        const rect = control.getBoundingClientRect();
        return rect.left >= limite.left - 1 && rect.right <= limite.right + 1 && rect.bottom <= limite.bottom + 1;
      });
    });
    assert.ok(cabe, 'El aviso de retraso desborda Estado a ' + width + ' px');
    await estado.scrollIntoViewIfNeeded();
    await capturar('Retraso-' + width);
  }
  assert.deepEqual(errores, []);
  console.log(tema + ' OK');
}

async function main() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tbp-v10-'));
  const escenario = path.join(dir, 'escenario');
  await fs.mkdir(escenario);
  const escribir = (nombre, datos) => fs.writeFile(path.join(escenario, nombre + '.json'), JSON.stringify(datos));
  await escribir('planner', []);
  await escribir('usuarios', [{ title: 'Laboratorio', email: 'laboratorio@ejemplo.local', role: 'admin' }]);
  await escribir('configuracion', { responsibles: ['Laboratorio'], projects: [], benches: [
    { name: 'Banco QA', groupKey: 'qa', groupName: 'Validación', dot: '#4578aa', org: 'BW', area: 'THERMAL' },
  ] });
  const jar = path.resolve(__dirname, '../../backend/target/testbenchplanner.jar');
  const app = spawn('java', ['-Duser.timezone=Europe/Madrid', '-jar', jar, '--server.address=127.0.0.1',
    '--server.port=0', '--planner.almacen=local', '--planner.carpeta-usuario=' + dir,
    '--planner.local.escenario-inicial=' + escenario], { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'] });
  const salida = once(app, 'exit');
  let navegador;
  try {
    let log = '';
    app.stdout.on('data', datos => { log = (log + datos).slice(-16000); });
    for (let i = 0; i < 300 && app.exitCode === null && !log.includes('Started TestBenchPlannerApplication'); i++) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    const puerto = /Tomcat started on port (\d+)/.exec(log)?.[1];
    assert.ok(puerto, log);
    const base = 'http://127.0.0.1:' + puerto;
    const salud = await (await fetch(base + '/api/v1/salud')).json();
    assert.equal(salud.almacen, 'local');
    assert.equal(salud.modoServidor, false);
    navegador = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    for (const tema of ['light', 'dark']) {
      const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Europe/Madrid' });
      await comprobar(await contexto.newPage(), base, tema);
      await contexto.close();
    }
  } finally {
    app.kill();
    await navegador?.close();
    await salida;
    await fs.rm(dir, { recursive: true, force: true });
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
