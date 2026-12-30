// Pruebas de logica.js. Se corren con: node pruebas.js
// Los resultados esperados están escritos a mano; la cuenta aparece al lado.
import assert from 'node:assert/strict';
import * as L from './logica.js';
import { ejemplo, tablasConErrores, tablasEjemplo, PRODUCTO_DETENIDO } from './datos.js';

let buenas = 0, malas = 0;
function prueba(nombre, fn) {
  try { fn(); buenas++; console.log(`  bien   ${nombre}`); }
  catch (e) { malas++; console.log(`  FALLA  ${nombre}\n         ${e.message.split('\n').slice(0, 6).join('\n         ')}`); }
}
const igual = assert.deepEqual;
const cerca = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} no es ${b}`);
const falla = (fn, titulo) => assert.throws(fn, (e) => e instanceof L.ErrorDeArchivo && titulo.test(e.titulo));
const HOY = '2026-03-10';

const CSV = `fecha;sucursal;vendedor;producto;cantidad;total;costo
01-01-2026;Centro;Ana;Silla;1;10.000;6000
2026-01-10;Centro;Ana;Silla;2;20000;12000
15-01-2026;Norte;Beto;Mesa;1;$50.000;30000
20-01-2026;Norte;Beto;Lámpara;1;30000;
31-01-2026;Centro;Ana;Mesa;1;50000;30000
01-02-2026;Centro;Ana;Silla;3;30000;18000
05-02-2026;Centro;Ana;Mesa;1;50000;30000
10-02-2026;Norte;Beto;Silla;1;10000;
14-02-2026;Norte;Beto;Mesa;1;40000;30000
20-02-2026;Centro;Caro;Silla;1;10000;6000
28-02-2026;Centro;Caro;Silla;1;0;5000
28-02-2026;Norte;Beto;Silla;2;20000;12000
`;
const METAS = [['mes', 'sucursal', 'meta'], ['2026-02', 'Centro', 100000], ['2026-02', 'Norte', 100000]].map((celdas, i) => ({ n: i + 1, celdas }));
const lectura = L.revisar(L.parsearCSV(CSV), METAS, HOY);
const D = L.preparar(lectura.filas, lectura.metas, HOY);
const FEB = { desde: '2026-02-01', hasta: '2026-02-28', sucursal: '', vendedor: '', producto: '' };

console.log('\nFórmulas, con un archivo de 12 filas');
prueba('lee las 12 filas y las 2 metas', () => { igual([lectura.leidas, lectura.filas.length, lectura.metas.length, lectura.rechazadas.length], [12, 12, 2, 0]); });
const i = L.indicadores(D, FEB);
prueba('ventas: 30+50+10+40+10+0+20 mil = 160.000', () => igual(i.ventas, 160000));
prueba('cantidad de ventas: 7 filas en febrero', () => igual(i.cantidad, 7));
prueba('venta promedio: 160.000 ÷ 7 = 22.857,14', () => { cerca(i.promedio, 22857.142857142857); igual(L.pesos(i.promedio), '$22.857'); });
prueba('margen: (150.000 − 101.000) ÷ 150.000 = 32,7%, con 6 de 7 filas', () => { cerca(i.margen, 49000 / 150000); igual([i.conCosto, L.porcentaje(i.margen)], [6, '32,7%']); });
prueba('cumplimiento: 160.000 ÷ 200.000 = 80%', () => igual([i.cumplimiento, i.metaTotal], [0.8, 200000]));
prueba('variación: 28 días contra los 28 anteriores (4 al 31 de enero): (160 − 150) ÷ 150 = 6,7%', () => {
  igual(i.anterior, { desde: '2026-01-04', hasta: '2026-01-31' });
  igual(i.ventasAnterior, 150000); igual(L.porcentaje(i.variacion), '6,7%');
});
prueba('todo el archivo: 160.000 de enero + 160.000 de febrero = 320.000 en 12 filas y sin variación, porque no hay período anterior', () => {
  const t = L.indicadores(D, { ...FEB, ...L.periodoDe(D, 'todo') });
  igual([t.ventas, t.cantidad, t.variacion], [320000, 12, null]);
});
prueba('filtros combinados: Centro + Caro = 10.000 en 2 filas', () => {
  const t = L.indicadores(D, { ...FEB, sucursal: 'Centro', vendedor: 'Caro' });
  igual([t.ventas, t.cantidad, t.promedio], [10000, 2, 5000]);
});
prueba('filtro de producto Mesa en febrero: 50.000 + 40.000 = 90.000', () => igual(L.indicadores(D, { ...FEB, producto: 'Mesa' }).ventas, 90000));
prueba('por sucursal: Centro 90.000 (90% de la meta) y Norte 70.000 (70%)', () => {
  igual(L.porSucursal(D, FEB).map((s) => [s.nombre, s.ventas, s.cumplimiento]), [['Centro', 90000, 0.9], ['Norte', 70000, 0.7]]);
});
prueba('por producto: Mesa 90.000 y Silla 70.000', () => igual(L.porProducto(D, FEB).map((p) => [p.nombre, p.ventas, p.unidades]), [['Mesa', 90000, 2], ['Silla', 70000, 8]]));
prueba('por mes: enero 160.000 y febrero 160.000, con la parte que cae dentro del período', () => {
  const m = L.porMes(D, { ...FEB, hasta: '2026-02-10' });
  igual(m.map((x) => [x.mes, x.ventas, x.dentro, x.meta]), [['2026-01', 160000, 0, null], ['2026-02', 160000, 90000, 200000]]);
});
prueba('cada detalle suma lo mismo que su indicador', () => {
  for (const t of ['ventas', 'cantidad', 'promedio']) igual(L.detalle(D, FEB, t).grupos[0].total, 160000);
  igual(L.detalle(D, FEB, 'margen').grupos[0].total, 150000);
  igual(L.detalle(D, FEB, 'cumplimiento').grupos[0].total, 160000);
  igual(L.detalle(D, FEB, 'variacion').grupos.map((g) => g.total), [160000, 150000]);
  igual(L.detalle(D, FEB, 'mes', '2026-01').grupos[0].total, 160000);
  igual(L.detalle(D, FEB, 'sucursal', 'Norte').grupos[0].total, 70000);
  igual(L.detalle(D, FEB, 'producto', 'Mesa').grupos[0].total, 90000);
});

console.log('\nDivisión por cero y datos que faltan');
prueba('sin filas: promedio, margen y variación quedan sin datos, nunca 0% ni infinito', () => {
  const t = L.indicadores(D, { ...FEB, vendedor: 'Nadie' });
  igual([t.ventas, t.cantidad, t.promedio, t.margen, t.cumplimiento, t.variacion], [0, 0, null, null, null, null]);
  for (const x of [null, undefined, NaN, Infinity]) igual(L.porcentaje(x), 'Sin datos');
});
prueba('período anterior con ventas en cero: variación sin datos', () => {
  const t = L.indicadores(D, { ...FEB, vendedor: 'Caro' });
  igual([t.ventas, t.ventasAnterior, t.variacion], [10000, 0, null]);
});
prueba('ventas con costo pero total cero: margen sin datos', () => igual(L.indicadores(D, { ...FEB, desde: '2026-02-28', sucursal: 'Centro' }).margen, null));
prueba('meta en cero: cumplimiento sin datos', () => igual(L.indicadores({ ...D, metas: [{ mes: '2026-02', sucursal: 'Centro', meta: 0 }] }, FEB).cumplimiento, null));
prueba('sin meta para el mes, o con filtro de vendedor: cumplimiento sin datos', () => {
  igual(L.indicadores(D, { ...FEB, desde: '2026-01-01', hasta: '2026-01-31' }).cumplimiento, null);
  igual(L.indicadores(D, { ...FEB, vendedor: 'Ana' }).cumplimiento, null);
});
prueba('un mes a medias no se compara con la meta completa', () => igual(L.indicadores(D, { ...FEB, hasta: '2026-02-20' }).cumplimiento, null));
prueba('una sucursal con meta y sin ventas en el mes sí muestra 0% real', () => {
  const d = L.preparar(lectura.filas.filter((f) => !(f.sucursal === 'Norte' && f.fecha >= '2026-02')), lectura.metas, HOY);
  igual(L.indicadores(d, { ...FEB, sucursal: 'Norte' }).cumplimiento, 0);
});

prueba('20.000 filas con 20.000 sucursales distintas se calculan en menos de 2 segundos', () => {
  const filas = Array.from({ length: 20000 }, (_, k) => ({ fecha: L.sumarDias('2026-01-01', k % 59), sucursal: `S${k}`, vendedor: 'Ana', producto: `P${k}`, cantidad: 1, total: 1000, costo: null }));
  const d = L.preparar(filas, [], HOY), t = Date.now();
  L.porSucursal(d, FEB); L.alertas(d, FEB); L.porMes(d, FEB); L.resumen(d, FEB);
  assert.ok(Date.now() - t < 2000, `${Date.now() - t} ms`);
});

console.log('\nAlertas');
const A = L.alertas(D, FEB);
prueba('Norte al 70% de su meta sí avisa; Centro al 90% no', () => igual(A.filter((a) => a.tipo === 'meta').map((a) => a.sucursal), ['Norte']));
prueba('la alerta de meta explica 70.000 de 100.000 y los 30.000 que faltaron', () => assert.match(A[0].texto, /\$70\.000 .*\$100\.000.*\$30\.000/));
prueba('Lámpara se vendió el 20 de enero y no en los últimos 30 días: avisa', () => igual(A.filter((a) => a.tipo === 'producto').map((a) => a.producto), ['Lámpara']));
prueba('si el período no llega al final del archivo, no revisa productos', () => igual(L.alertas(D, { ...FEB, hasta: '2026-02-27' }).filter((a) => a.tipo === 'producto'), []));
prueba('Norte cayó 12,5%: no alcanza para avisar', () => igual(A.filter((a) => a.tipo === 'caida'), []));
const dosVentas = (a, b, metas = []) => L.preparar([['2026-01-01', 1], ['2026-01-20', a], ['2026-02-28', b]].map(([fecha, total]) => ({ fecha, total, sucursal: 'Centro', vendedor: 'Ana', producto: 'Silla', cantidad: 1, costo: null })), metas, HOY);
prueba('caída de 20% justo avisa; 19,9% no', () => {
  igual(L.alertas(dosVentas(1000, 800), FEB).map((a) => a.tipo), ['caida']);
  igual(L.alertas(dosVentas(1000, 801), FEB), []);
});
prueba('80% justo de la meta no avisa; 79,96% sí, y no se muestra como 80%', () => {
  const m = [{ mes: '2026-02', sucursal: 'Centro', meta: 10000 }];
  igual(L.alertas(dosVentas(8000, 8000, m), FEB), []);
  const [a] = L.alertas(dosVentas(8000, 7996, m), FEB);
  assert.match(a.titulo, /79,96%/);
});
prueba('un mes sin cerrar no avisa por meta', () => {
  const d = L.preparar(lectura.filas.filter((f) => f.fecha <= '2026-02-14'), lectura.metas, '2026-02-15');
  igual([d.ultimoCerrado, L.alertas(d, { ...FEB }).filter((a) => a.tipo === 'meta').length], ['2026-01', 0]);
});
prueba('un mes que terminó en domingo sin ventas igual se da por cerrado', () => {
  const d = L.preparar(lectura.filas.map((f) => ({ ...f, fecha: f.fecha === '2026-02-28' ? '2026-02-27' : f.fecha })), lectura.metas, HOY);
  igual([d.ultimoCerrado, d.fin], ['2026-02', '2026-02-28']);
});
prueba('el detalle de cada alerta trae sus filas', () => {
  for (const a of A) assert.ok(L.detalle(D, FEB, 'alerta', a.id).grupos[0].filas.length > 0);
  igual(L.detalle(D, FEB, 'alerta', 'no existe'), null);
});

console.log('\nAvisos agrupados y titular');
const G = L.agruparAlertas(A);
const venta = (fecha, sucursal, producto, total) => ({ fecha, sucursal, vendedor: 'Ana', producto, cantidad: 1, total, costo: null });
const M = [{ mes: '2026-02', sucursal: 'Norte', meta: 1000 }];
// Norte: 1.000 en enero y 600 en febrero, con meta de 1.000. Es 60% de la meta y 40% de baja.
const dJunta = L.preparar([venta('2026-01-01', 'Norte', 'Silla', 1), venta('2026-01-20', 'Norte', 'Silla', 1000), venta('2026-02-28', 'Norte', 'Silla', 600)], M, HOY);
prueba('meta y caída de la misma sucursal: siguen siendo dos reglas y se muestran como un aviso', () => {
  const dos = L.alertas(dJunta, FEB), [uno, ...resto] = L.agruparAlertas(dos);
  igual([dos.map((a) => a.tipo), resto.length], [['meta', 'caida'], 0]);
  igual(uno.titulo, 'Norte llegó al 60% de su meta en febrero y bajó 40%');
  assert.match(uno.texto, /\$600 de una meta de \$1\.000: le faltaron \$400\. En los 28 días anteriores había vendido \$1\.000: son \$400 menos/);
  igual(L.detalle(dJunta, FEB, 'alerta', uno.id).grupos.map((g) => g.total), [600, 1000]);
});
prueba('no une la meta de una sucursal con la caída de otra', () => {
  // Norte: 600 de una meta de 700 (86%) y baja 40%. Sur: 700 de una meta de 1.000 (70%) y baja 12,5%.
  const d = L.preparar([...dJunta.filas, venta('2026-01-20', 'Sur', 'Silla', 800), venta('2026-02-28', 'Sur', 'Silla', 700)], [{ ...M[0], meta: 700 }, { mes: '2026-02', sucursal: 'Sur', meta: 1000 }], HOY);
  igual(L.agruparAlertas(L.alertas(d, FEB)).map((a) => [a.tipo, a.sucursal]), [['caida', null], ['meta', 'Sur'], ['caida', 'Norte']]);
});
prueba('si el período es más largo que el mes de la meta, dice las dos ventas y muestra tres grupos', () => {
  const d = L.preparar([venta('2025-11-01', 'Norte', 'Silla', 4000), venta('2025-12-10', 'Norte', 'Silla', 1000), venta('2026-01-20', 'Norte', 'Silla', 900), venta('2026-02-28', 'Norte', 'Silla', 600)], M, HOY);
  const f = { ...FEB, desde: '2026-01-01' }; // 59 días; antes: 3 de noviembre al 31 de diciembre = 1.000
  igual(L.agruparAlertas(L.alertas(d, f)).map((a) => a.tipo), ['meta']); // subió de 1.000 a 1.500
  const d2 = L.preparar(d.filas.map((x) => (x.total === 1000 ? { ...x, total: 3000 } : x)), M, HOY);
  const [a] = L.agruparAlertas(L.alertas(d2, f)); // de 3.000 a 1.500: 50%
  igual(a.titulo, 'Norte llegó al 60% de su meta en febrero y bajó 50% en el período');
  assert.match(a.texto, /En febrero vendió \$600.*En todo el período vendió \$1\.500\..*\$3\.000: son \$1\.500 menos/);
  igual(L.detalle(d2, f, 'alerta', a.id).grupos.map((g) => g.total), [600, 1500, 3000]);
});
prueba('un solo producto detenido queda como aviso propio', () => igual(G.map((a) => a.tipo), ['meta', 'producto']));
prueba('varios productos detenidos: un aviso, ordenados por lo que vendían antes', () => {
  const d = L.preparar([venta('2026-01-10', 'Centro', 'A', 100), venta('2026-01-11', 'Centro', 'B', 300), venta('2026-01-12', 'Centro', 'B', 50), venta('2026-01-13', 'Centro', 'C', 200), venta('2026-02-28', 'Centro', 'D', 900)], [], HOY);
  const crudas = L.alertas(d, FEB), [uno, ...resto] = L.agruparAlertas(crudas);
  igual([crudas.length, resto.length, uno.productos.map((p) => [p.producto, p.peso])], [3, 0, [['B', 350], ['C', 200], ['A', 100]]]);
  igual(uno.titulo, '3 productos sin ventas en 30 días');
  assert.match(uno.texto, /sumaron 4 ventas por \$650/);
  for (const p of uno.productos) igual(L.detalle(d, FEB, 'alerta', p.id).grupos[0].total, p.peso);
});
prueba('el titular dice contra qué compara', () => {
  igual(L.resumen(D, FEB).titulo, 'Vendiste 6,7% más que en los 28 días anteriores');
  igual(L.resumen(D, { ...FEB, desde: '2026-02-28' }).titulo, 'Vendiste $20.000'); // el 27 no hubo ventas
  const d = L.preparar([venta('2026-02-01', 'Centro', 'A', 100), venta('2026-02-02', 'Centro', 'A', 50)], [], HOY);
  igual(L.resumen(d, { ...FEB, desde: '2026-02-02', hasta: '2026-02-02' }).titulo, 'Vendiste 50% menos que el día anterior');
});

console.log('\nFechas');
prueba('los tres formatos dan la misma fecha', () => igual([new Date(Date.UTC(2026, 2, 5)), '05-03-2026', '2026-03-05'].map((v) => L.leerFecha(v).valor), ['2026-03-05', '2026-03-05', '2026-03-05']));
prueba('una fecha de Excel no se corre de día, ni a las 00:00 ni a las 23:59', () => igual([L.leerFecha(new Date('2026-01-01T00:00:00Z')).valor, L.leerFecha(new Date('2026-12-31T23:59:59Z')).valor], ['2026-01-01', '2026-12-31']));
prueba('acepta barras, un solo dígito y hora al final', () => igual(['5/3/2026', '2026-03-05 00:00:00', '05-03-2026 14:30'].map((v) => L.leerFecha(v).valor), Array(3).fill('2026-03-05')));
prueba('29 de febrero solo en año bisiesto', () => { igual(L.leerFecha('29-02-2028').valor, '2028-02-29'); assert.ok(L.leerFecha('29-02-2026').motivo); });
prueba('rechaza fechas que no existen o no se entienden', () => { for (const v of ['31-02-2026', '2026-13-01', '03-25-2026', 'ayer', '05-03-26', 46000, '', null, { error: '#N/A' }]) assert.ok(L.leerFecha(v).motivo, String(v)); });

console.log('\nNúmeros');
prueba('punto de miles, signo peso y espacios', () => igual(['1.234.567', '$ 45.990', ' 1200 ', '12.000', '12,0', 3.0000000000000004, '1500.00'].map((v) => L.leerEntero(v, 'x', 0).valor), [1234567, 45990, 1200, 12000, 12, 3, 1500]));
prueba('rechaza decimales, negativos, textos y formatos dudosos', () => { for (const v of ['1.234,5', 1.5, -1, '-45.990', 'pendiente', '1.23.456', '1,234,567', '1e5', '', null, true, { error: '#REF!' }]) assert.ok(L.leerEntero(v, 'x', 0).motivo, String(v)); });
prueba('cantidad exige más de cero; total acepta cero', () => { assert.ok(L.leerEntero(0, 'x', 1).motivo); igual(L.leerEntero(0, 'x', 0).valor, 0); });
prueba('toma el resultado de una fórmula, texto con formato y enlaces', () => {
  igual(L.leerEntero({ formula: 'A1*2', result: 500 }, 'x', 0).valor, 500);
  igual([L.comoTexto({ richText: [{ text: 'Ce' }, { text: 'ntro' }] }), L.comoTexto({ text: 'Ana', hyperlink: 'x' })], ['Centro', 'Ana']);
});

console.log('\nCSV');
const t2 = (s) => L.parsearCSV(s).map((f) => f.celdas);
prueba('separador ; o , o tabulación', () => { for (const s of [';', ',', '\t']) igual(t2(`a${s}b\n1${s}2`), [['a', 'b'], ['1', '2']]); });
prueba('comillas, separador y salto de línea dentro de una celda', () => igual(t2('a;b\r\n"x; ""y""\r\nz";2\r\n'), [['a', 'b'], ['x; "y"\r\nz', '2']]));
prueba('marca BOM, línea sep= y filas en blanco, con el número de fila correcto', () => {
  igual(L.parsearCSV('\ufeffa;b\n\n;\n1;2'), [{ n: 1, celdas: ['a', 'b'] }, { n: 4, celdas: ['1', '2'] }]);
  igual(L.parsearCSV('sep=;\na;b\n1;2').map((f) => f.n), [2, 3]);
});
prueba('tildes en UTF-8 y en el formato antiguo de Excel', () => {
  igual(L.decodificar(new TextEncoder().encode('Ñuñoa')), 'Ñuñoa');
  igual(L.decodificar(Uint8Array.from([0xd1, 0x75, 0xf1, 0x6f, 0x61])), 'Ñuñoa');
});
prueba('comillas sin cerrar: avisa', () => falla(() => L.parsearCSV('a;b\n"x;2\n'), /comillas/));

console.log('\nValidación del archivo');
const rev = (s, hoy = HOY) => L.revisar(L.parsearCSV(s), null, hoy);
const CAB = 'fecha;sucursal;vendedor;producto;cantidad;total\n';
prueba('columnas en otro orden, con mayúsculas y tildes', () => igual(rev('TOTAL;Cantidad;PRODÚCTO; Vendedor ;Sucursal;Fecha;extra\n1000;2;Silla;Ana;Centro;05-03-2026;x').filas[0], { n: 2, fecha: '2026-03-05', sucursal: 'Centro', vendedor: 'Ana', producto: 'Silla', cantidad: 2, total: 1000, costo: null }));
prueba('archivo vacío o solo con títulos', () => { falla(() => rev(''), /vacío/); falla(() => rev('\n;;\n'), /vacío/); falla(() => rev(CAB), /solo trae los títulos/); });
prueba('columnas faltantes: dice cuáles', () => {
  assert.throws(() => rev('fecha;sucursal;monto\n1;2;3'), (e) => { igual(e.columnas.faltan, ['vendedor', 'producto', 'cantidad', 'total']); igual(e.columnas.encontradas, ['fecha', 'sucursal', 'monto']); return true; });
  falla(() => rev('fecha;sucursal;vendedor;producto;cantidad\n1;2;3;4;5'), /Falta la columna "total"/);
});
prueba('columna repetida: avisa', () => falla(() => rev(CAB.trim() + ';total\n'), /repetida/));
prueba('fila inválida: número de fila y todos sus motivos', () => {
  const r = rev(CAB + '05-03-2026;Centro;Ana;Silla;1;100\n31-02-2026;;Ana;Silla;0;abc\n06-03-2026;Centro;Ana;Silla;1;200');
  igual([r.leidas, r.filas.length, r.rechazadas.length, r.rechazadas[0].n], [3, 2, 1, 3]);
  igual(r.rechazadas[0].problemas.map((p) => p.columna), ['fecha', 'sucursal', 'cantidad', 'total']);
});
prueba('costo mal escrito rechaza la fila; costo vacío no', () => { const r = L.revisar(L.parsearCSV('fecha;sucursal;vendedor;producto;cantidad;total;costo\n05-03-2026;C;A;S;1;100;x\n05-03-2026;C;A;S;1;100;'), null, HOY); igual([r.filas.length, r.rechazadas.length], [1, 1]); });
prueba('une nombres escritos con otras mayúsculas', () => { const r = rev(CAB + '05-03-2026;Centro;Ana;Silla;1;100\n05-03-2026;CENTRO ;ana;Silla;1;100'); igual(new Set(r.filas.map((f) => f.sucursal + f.vendedor)).size, 1); assert.match(r.avisos.join(), /Unimos 2 nombres/); });
prueba('avisa las fechas futuras', () => assert.match(rev(CAB + '05-03-2062;Centro;Ana;Silla;1;100').avisos.join(), /posterior a hoy/));
prueba('20.000 filas se aceptan; 20.001 no', () => {
  const cab = { n: 1, celdas: CAB.trim().split(';') }, f = (n) => ({ n, celdas: ['05-03-2026', 'C', 'A', 'S', 1, 100] });
  const muchas = [cab, ...Array.from({ length: 20000 }, (_, k) => f(k + 2))];
  igual(L.revisar(muchas, null, HOY).filas.length, 20000);
  falla(() => L.revisar([...muchas, f(20002)], null, HOY), /demasiadas/);
});
prueba('metas: mes como fecha de Excel, sucursal desconocida, repetida y mal escrita', () => {
  const r = L.revisar(L.parsearCSV(CSV), [['Mes', 'Sucursal', 'Meta'], [new Date(Date.UTC(2026, 0, 1)), 'centro', 10], ['2026-01', 'Centro', 20], ['2026-01', 'Oeste', 20], ['enero', 'Norte', 'x']].map((celdas, k) => ({ n: k + 1, celdas })), HOY);
  igual(r.metas, [{ mes: '2026-01', sucursal: 'Centro', meta: 10 }]);
  igual(r.rechazadas.map((x) => [x.hoja, x.n]), [['metas', 3], ['metas', 4], ['metas', 5]]);
});

console.log('\nExportación');
prueba('neutraliza textos que empiezan con =, +, - y @', () => {
  for (const s of ['=1+1', '+56', '-2', '@SUMA(A1)', ' =1', '\t=1']) igual(L.neutralizar(s), `'${s}`);
  igual(L.neutralizar('Silla-mesa'), 'Silla-mesa');
});
prueba('CSV con BOM, separador ;, comillas y fecha chilena', () => {
  const csv = L.filasACSV([{ fecha: '2026-03-05', sucursal: '=HOY()', vendedor: 'O"Ryan; Ana', producto: 'Silla', cantidad: 2, total: 1000, costo: null }]);
  igual(csv, '\ufefffecha;sucursal;vendedor;producto;cantidad;total;costo\r\n05-03-2026;\'=HOY();"O""Ryan; Ana";Silla;2;1000;\r\n');
});
prueba('lo exportado se puede volver a cargar y da lo mismo', () => {
  const r = L.revisar(L.parsearCSV(L.filasACSV(D.filas)), null, HOY);
  igual(r.filas, D.filas);
});

console.log('\nDatos de ejemplo');
prueba('1.800 filas, 12 meses, 3 sucursales, 6 vendedores y 25 productos, siempre iguales', () => {
  const e = ejemplo('2026-12-30'), d = L.preparar(e.filas, e.metas, '2026-12-30');
  igual([e.filas.length, L.porMes(d, { ...FEB }).length, d.sucursales.length, d.vendedores.length, d.productos.length, e.metas.length], [1800, 12, 3, 6, 25, 36]);
  igual([d.min, d.max], ['2025-12-01', '2026-11-30']);
  igual(e, ejemplo('2026-12-30'));
});
prueba('en cualquier fecha entre 2026 y 2030 hay un caso de cada alerta', () => {
  for (let m = '2026-01'; m <= '2030-12'; m = L.sumarMeses(m, 1)) for (const hoy of [`${m}-01`, L.finDeMes(m)]) {
    const e = ejemplo(hoy), d = L.preparar(e.filas, e.metas, hoy);
    const a = L.alertas(d, { ...FEB, ...L.periodoDe(d, 'mes') });
    igual([e.filas.length, ...a.map((x) => x.id.replace(/\d{4}-\d\d/, 'mes'))], [1800, 'meta|mes|Norte', 'caida|Norte', `producto|${PRODUCTO_DETENIDO}`], hoy);
  }
});
const comoTabla = (t) => t.map((celdas, k) => ({ n: k + 1, celdas }));
prueba('el Excel de ejemplo pasa la validación sin rechazos', () => { const t = tablasEjemplo('2026-12-30'), r = L.revisar(comoTabla(t.ventas), comoTabla(t.metas), '2026-12-30'); igual([r.filas.length, r.metas.length, r.rechazadas.length, r.avisos], [1800, 36, 0, []]); });
prueba('el archivo con errores: 40 filas, 32 buenas, 8 rechazadas y 1 meta rechazada', () => {
  const t = tablasConErrores('2026-12-30'), r = L.revisar(comoTabla(t.ventas), comoTabla(t.metas), '2026-12-30');
  igual([r.leidas, r.filas.length, r.metas.length, r.rechazadas.map((x) => x.n)], [40, 32, 2, [5, 9, 14, 18, 23, 27, 32, 36, 3]]);
});

console.log(`\n${buenas} pruebas bien, ${malas} con falla.`);
process.exitCode = malas ? 1 : 0;
