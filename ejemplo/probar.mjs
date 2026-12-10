import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const codigo = fs.readFileSync(path.join(raiz, 'js/app.js'), 'utf8');
const sandbox = {
  console,
  URLSearchParams,
  Intl,
  Date,
  Number,
  String,
  Math,
  JSON,
  Object,
  Array,
  Set,
  Map,
  RegExp,
  setInterval: () => 0,
  clearInterval() {},
  setTimeout: () => 0,
  clearTimeout() {},
  requestAnimationFrame(fn) { return fn(); },
};
vm.createContext(sandbox);
vm.runInContext(codigo, sandbox, { filename: 'js/app.js' });
const api = sandbox.Brazadas;

const archivo = fs.readFileSync(path.join(raiz, 'ejemplo/datos_landing.csv'), 'utf8');
const irregular = fs.readFileSync(path.join(raiz, 'ejemplo/datos_irregular.csv'), 'utf8');

// Los arreglos que arma el lector viven en otro contexto. Así se comparan por valor.
function plano(valor) {
  return JSON.parse(JSON.stringify(valor));
}

test('la página lee el CSV público y no una clave', () => {
  assert.equal(
    api.CSV_URL,
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vSygG7g9wElRQiVBMa8GdCB8EJOdTl5j8Bsb69cTkGcV8bo1GvRBAWbKGLGHfSBBrnO_4i3QmA9xrea/pub?gid=1086998956&single=true&output=csv',
  );
  assert.equal(api.ESCALA_METROS, 150000);
  assert.equal(api.REFRESH_MS, 120000);
});

test('lee números con miles y coma decimal', () => {
  assert.equal(api.parsearNumero('12.000'), 12000);
  assert.equal(api.parsearNumero('"4.200"'.replace(/"/g, '')), 4200);
  assert.equal(api.parsearNumero('3.000'), 3000);
  assert.equal(api.parsearNumero('12.5'), 12.5);
  assert.equal(api.parsearNumero('12.50'), 12.5);
  assert.equal(api.parsearNumero('0.500'), 0.5);
  assert.equal(api.parsearNumero('261,4'), 261.4);
  assert.equal(api.parsearNumero('270,0'), 270);
  assert.equal(api.parsearNumero('1.234,50'), 1234.5);
  assert.equal(api.parsearNumero('1,234.50'), 1234.5);
  assert.equal(api.parsearNumero('1.234.567'), 1234567);
  assert.equal(api.parsearNumero('1,234,567'), 1234567);
  assert.equal(api.parsearNumero(' 12.000 '), 12000);
  assert.equal(api.parsearNumero('12\u00a0000'), 12000);
  assert.equal(api.parsearNumero('40200'), 40200);
  assert.equal(api.parsearNumero('0'), 0);
  assert.equal(api.parsearNumero(''), null);
  assert.equal(api.parsearNumero('   '), null);
  assert.equal(api.parsearNumero('—'), null);
  assert.equal(api.parsearNumero('-5'), null);
  assert.equal(api.parsearNumero('-4.200'), null);
  assert.equal(api.parsearNumero('s/d'), null);
});

test('formatea en español', () => {
  assert.equal(api.formatearMetros(40200), '40.200');
  assert.equal(api.formatearMetros(253.8), '253,8');
  assert.equal(api.formatearMetros(270), '270');
  assert.equal(api.formatearMomento('2026-12-16 19:30'), '16 de diciembre de 2026, 19:30');
  assert.equal(api.formatearMomento('16/12/2026 18:00'), '16 de diciembre de 2026, 18:00');
});

test('entiende fechas y sedes con y sin acento', () => {
  assert.equal(api.parsearFecha('2026-12-14'), '2026-12-14');
  assert.equal(api.parsearFecha('14/12/2026'), '2026-12-14');
  assert.equal(api.parsearFecha('2026-12-14 19:30:00'), '2026-12-14');
  assert.equal(api.parsearFecha('46370'), '2026-12-14');
  assert.equal(api.parsearFecha('32/13/2026'), null);
  assert.equal(api.parsearFecha(''), null);
  assert.equal(api.idSede('Argüello'), 'arguello');
  assert.equal(api.idSede('Arguello'), 'arguello');
  assert.equal(api.idSede('Deán Funes'), 'dean-funes');
  assert.equal(api.idSede('Dean Funes'), 'dean-funes');
  assert.equal(api.idSede('Ruta 20'), 'ruta-20');
  assert.equal(api.idSede('Ruta20'), 'ruta-20');
  assert.equal(api.idSede('Total general'), 'total');
  assert.equal(api.normalizar('Última actualización'), 'ultima_actualizacion');
  assert.equal(api.normalizar('Metros día'), 'metros_dia');
});

test('el CSV respeta comillas, saltos de Windows y la marca BOM', () => {
  assert.deepEqual(plano(api.parsearCsv('a,"b,c","d""e"\r\n1,2,3\r\n')), [
    ['a', 'b,c', 'd"e'],
    ['1', '2', '3'],
  ]);
  const conBom = api.interpretar(`\uFEFF${api.CSV_EJEMPLO}`);
  assert.equal(conBom.ok, true);
  assert.equal(conBom.total.metros, 40200);
});

test('el cache-bust agrega la hora sin romper la URL', () => {
  assert.match(api.conCacheBust('ejemplo/datos_landing.csv'), /^ejemplo\/datos_landing\.csv\?t=\d+$/);
  assert.match(api.conCacheBust('https://docs.google.com/spreadsheets/d/e/x/pub?output=csv'), /&t=\d+$/);
});

test('el CSV de ejemplo y los datos embebidos cuentan la misma historia', () => {
  assert.match(archivo, /Total general[^\n]*\n\nFecha,/);
  const desdeArchivo = api.interpretar(archivo);
  const embebido = api.interpretar(api.CSV_EJEMPLO);
  assert.equal(desdeArchivo.ok, true);
  assert.equal(embebido.ok, true);
  assert.equal(desdeArchivo.total.metros, 40200);
  assert.equal(desdeArchivo.total.participantes, 154);
  assert.equal(desdeArchivo.total.promedio, 261);
  assert.equal(desdeArchivo.actualizacion, '2026-12-16 19:30');
  assert.deepEqual(
    plano(desdeArchivo.sedes.map((s) => [s.nombre, s.metros, s.participantes, s.promedio])),
    [
      ['Argüello', 12000, 48, 250],
      ['Cerro', 9000, 36, 250],
      ['Deán Funes', 10800, 40, 270],
      ['Ruta 20', 8400, 30, 280],
    ],
  );
  assert.deepEqual(plano(desdeArchivo.dias), plano(embebido.dias));
  assert.equal(desdeArchivo.dias.length, 6);
  assert.equal(desdeArchivo.dias[0].fecha, '2026-12-14');
  assert.equal(desdeArchivo.dias[0].porSede.arguello.dia, 4000);
  assert.equal(desdeArchivo.dias[1].porSede.cerro.dia, 3000);
  assert.equal(desdeArchivo.dias[2].porSede['dean-funes'].dia, 3000);
  assert.equal(desdeArchivo.dias[2].porSede.arguello.acum, 12000);
  assert.equal(desdeArchivo.dias[2].porSede['ruta-20'].dia, 2900);
  assert.equal(desdeArchivo.dias[3].porSede.arguello.dia, null);
  assert.equal(desdeArchivo.dias[3].porSede.cerro.acum, null);
  assert.equal(desdeArchivo.dias[5].fecha, '2026-12-19');
  assert.equal(desdeArchivo.dias[5].porSede['ruta-20'].dia, null);
});

test('detecta las dos tablas aunque no estén en la fila 1 y la fila 8', () => {
  const raro = api.interpretar(irregular);
  assert.equal(raro.ok, true);
  assert.deepEqual(
    plano(raro.sedes.map((s) => [s.id, s.metros, s.participantes, s.promedio])),
    [
      ['arguello', 13200, 52, 253.8],
      ['cerro', 9350, 35, 267.1],
      ['dean-funes', 10800, 40, 270],
      ['ruta-20', 8200, 33, 248.5],
    ],
  );
  assert.equal(raro.total.metros, 41550);
  assert.equal(raro.total.participantes, 160);
  assert.equal(raro.total.promedio, 259.7);
  assert.equal(raro.actualizacion, '2026-12-16 18:00');
  const dia14 = raro.dias.find((d) => d.fecha === '2026-12-14');
  assert.equal(dia14.porSede.arguello.dia, 4350);
  assert.equal(dia14.porSede.cerro.dia, null);
  assert.equal(dia14.porSede.cerro.acum, 2800);
  const dia15 = raro.dias.find((d) => d.fecha === '2026-12-15');
  assert.equal(dia15.porSede['dean-funes'].dia, 4200);
  assert.equal(dia15.porSede['dean-funes'].acum, 7950);
  const dia17 = raro.dias.find((d) => d.fecha === '2026-12-17');
  assert.equal(dia17.porSede['ruta-20'].dia, null);
  assert.equal(dia17.porSede['ruta-20'].acum, null);
  const extra = raro.dias.find((d) => d.fecha === '2026-12-20');
  assert.equal(extra.porSede.cerro.dia, 1000);
  assert.ok(raro.dias.length > 6);
});

test('no depende de la fila vacía ni del orden de las columnas', () => {
  const pegado = api.interpretar([
    'Participantes,Sede,Metros_acumulados,Promedio_por_participante,Ultima_actualizacion',
    '10,Argüello,1000,100,2026-12-14',
    'Fecha,Sede,Metros_dia,Metros_acumulado',
    '2026-12-14,Cerro,5,5',
  ].join('\n'));
  assert.equal(pegado.ok, true);
  assert.equal(pegado.sedes[0].metros, 1000);
  assert.equal(pegado.sedes[0].participantes, 10);
  assert.equal(pegado.dias[0].porSede.cerro.dia, 5);

  const conAcentos = api.interpretar([
    'Sede,Metros acumulados,Participantes,Promedio por participante,Última actualización',
    'Deán Funes,1500,5,"300,0",2026-12-16',
  ].join('\n'));
  assert.equal(conAcentos.sedes[2].metros, 1500);
  assert.equal(conAcentos.sedes[2].promedio, 300);
  assert.equal(conAcentos.actualizacion, '2026-12-16');
});

test('un 0 no es una celda vacía, y sin resumen usa el diario', () => {
  const ceros = api.interpretar([
    'Sede,Metros_acumulados,Participantes,Promedio_por_participante,Ultima_actualizacion',
    'Argüello,0,0,,2026-12-16',
    'Fecha,Sede,Metros_dia,Metros_acumulado',
    '2026-12-14,Argüello,0,0',
    '2026-12-14,Cerro,,',
  ].join('\n'));
  assert.equal(ceros.sedes[0].metros, 0);
  assert.equal(ceros.sedes[0].participantes, 0);
  assert.equal(ceros.sedes[0].promedio, null);
  assert.equal(ceros.dias[0].porSede.arguello.dia, 0);
  assert.equal(ceros.dias[0].porSede.cerro.dia, null);

  const soloDiario = api.interpretar([
    'Fecha,Sede,Metros_dia,Metros_acumulado',
    '2026-12-14,Argüello,1000,1000',
    '2026-12-15,Argüello,500,1500',
    '2026-12-14,Cerro,200,',
    '2026-12-15,Cerro,300,',
  ].join('\n'));
  assert.equal(soloDiario.sedes[0].metros, 1500);
  assert.equal(soloDiario.sedes[1].metros, 500);
  assert.equal(soloDiario.total.metros, 2000);
});

test('encabezados solos son un evento todavía vacío, y un texto cualquiera no', () => {
  const vacio = api.interpretar([
    'Sede,Metros_acumulados,Participantes,Promedio_por_participante,Ultima_actualizacion',
    'Fecha,Sede,Metros_dia,Metros_acumulado',
  ].join('\n'));
  assert.equal(vacio.ok, true);
  assert.equal(vacio.dias.length, 6);
  assert.ok(vacio.sedes.every((s) => s.metros == null));
  assert.equal(vacio.total.metros, null);

  assert.equal(api.interpretar('hola,mundo\n1,2').ok, false);
  assert.equal(api.interpretar('').ok, false);
});

test('el CSV publicado, con todo en cero, se lee sin romperse', () => {
  const publicado = fs.readFileSync(path.join(raiz, 'ejemplo/datos_publicado.csv'), 'utf8');
  assert.match(publicado, /"0,0"/);
  assert.match(publicado, /\n,,,,\r?\n/);
  assert.match(publicado, /Metros_acumulado,/);
  const datos = api.interpretar(publicado);
  assert.equal(datos.ok, true);
  assert.equal(datos.actualizacion, null);
  assert.equal(datos.total.metros, 0);
  assert.equal(datos.total.participantes, 0);
  assert.equal(datos.total.promedio, 0);
  assert.equal(Number.isFinite(datos.total.promedio), true);
  assert.deepEqual(
    plano(datos.sedes.map((s) => [s.nombre, s.metros, s.participantes, s.promedio])),
    [
      ['Argüello', 0, 0, 0],
      ['Cerro', 0, 0, 0],
      ['Deán Funes', 0, 0, 0],
      ['Ruta 20', 0, 0, 0],
    ],
  );
  assert.equal(datos.dias.length, 6);
  assert.equal(datos.dias[0].fecha, '2026-12-14');
  assert.equal(datos.dias[5].fecha, '2026-12-19');
  datos.dias.forEach((dia) => {
    SEDES: {
      for (const id of ['arguello', 'cerro', 'dean-funes', 'ruta-20']) {
        assert.equal(dia.porSede[id].dia, 0);
        assert.equal(dia.porSede[id].acum, 0);
      }
    }
    assert.equal(api.diaSinCarga(dia.fecha, [0, 0, 0, 0], '2026-12-09'), true);
  });
});

test('un día futuro o un día pasado en cero es sin carga, y no divide por cero', () => {
  assert.equal(api.fechaHoyCordoba(new Date('2026-12-09T16:51:00Z')), '2026-12-09');
  assert.equal(api.fechaHoyCordoba(new Date('2026-12-09T02:30:00Z')), '2026-12-08');
  assert.equal(api.diaSinCarga('2026-12-14', [0, 0, 0, 0], '2026-12-09'), true);
  assert.equal(api.diaSinCarga('2026-12-14', [0, 0, 0, 0], '2026-12-16'), true);
  assert.equal(api.diaSinCarga('2026-12-14', [100, 0, null, 0], '2026-12-16'), false);
  assert.equal(api.diaSinCarga('2026-12-16', [0, 0, 0, 0], '2026-12-16'), false);
  assert.equal(api.diaSinCarga('2026-12-18', [0, 0, 0, 0], '2026-12-16'), true);
  assert.equal(api.diaSinCarga('2026-12-18', [50, 0, 0, 0], '2026-12-16'), false);
  assert.equal(api.diaSinCarga('2026-12-14', [4000, 2800, 3600, 2600], '2026-12-09'), false);
  assert.equal(api.diaSinCarga('2026-12-15', [null, null, null, null], '2026-12-20'), true);
  assert.equal(api.promedioParaMostrar(0, 0), null);
  assert.equal(api.promedioParaMostrar(250, 48), 250);

  const sinGente = api.interpretar([
    'Sede,Metros_acumulados,Participantes,Promedio_por_participante,Ultima_actualizacion',
    'Argüello,0,0,,',
    'Total general,0,0,,',
  ].join('\n'));
  assert.equal(sinGente.sedes[0].promedio, null);
  assert.equal(sinGente.total.promedio, null);
  assert.equal(Number.isFinite(sinGente.total.metros), true);
});

test('la página no nombra montos ni personas', () => {
  const archivos = [
    'index.html',
    'css/estilos.css',
    'js/app.js',
    'README.md',
    'ejemplo/datos_landing.csv',
    'ejemplo/datos_irregular.csv',
    'ejemplo/datos_publicado.csv',
  ];
  const prohibidas = [/donaci/i, /\bpesos\b/i, /recaud/i, /\bplata\b/i, /transferenc/i, /gaspar/i, /\$\s*\d/];
  for (const rel of archivos) {
    const texto = fs.readFileSync(path.join(raiz, rel), 'utf8');
    for (const regla of prohibidas) {
      assert.equal(regla.test(texto), false, `${rel} no debería coincidir con ${regla}`);
    }
  }
  const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
  assert.match(html, /Datos de ejemplo/);
  assert.match(html, /css\/estilos\.css/);
  assert.match(html, /js\/app\.js/);
});
