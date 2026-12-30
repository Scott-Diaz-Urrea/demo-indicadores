// Pantalla y eventos. Todo texto que venga de un archivo se escribe con textContent.
import * as L from './logica.js';
import { ejemplo, tablasEjemplo, tablasConErrores } from './datos.js';

const CLAVE = 'demo-indicadores';
const POR_PAGINA = 50;
const $ = (s, en = document) => en.querySelector(s);
const HOY = L.hoyLocal();
const celular = matchMedia('(max-width: 900px)');

/* ---------- Ayudas para dibujar ---------- */
const NS = 'http://www.w3.org/2000/svg';
function poner(e, props, hijos) {
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
  return e;
}
const h = (t, props, ...hijos) => poner(document.createElement(t), props, hijos);
const s = (t, props, ...hijos) => poner(document.createElementNS(NS, t), props, hijos);
// Evita que una fecha quede cortada entre dos líneas.
const conFechas = (t) => String(t).split(/(\d{2}-\d{2}-\d{4})/).map((x, i) => (i % 2 ? h('span', { class: 'junto' }, x) : x));
const icono = (n) => s('svg', { 'aria-hidden': 'true', class: 'icono' }, s('use', { href: `#i-${n}` }));
const compacto = (n) => (Math.abs(n) >= 1e6 ? `$${String(+(n / 1e6).toFixed(1)).replace('.', ',')} M` : Math.abs(n) >= 1e4 ? `$${Math.round(n / 1e3)} mil` : L.pesos(n));
const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const ruta = (tipo, clave) => `#detalle/${tipo}${clave ? `/${encodeURIComponent(clave)}` : ''}`;

/* ---------- Estado ---------- */
const FILTROS_INICIALES = { preset: 'mes', desde: '', hasta: '', sucursal: '', vendedor: '', producto: '' };
const estado = { datos: null, archivo: null, filtros: { ...FILTROS_INICIALES }, revision: null };

function usarEjemplo() { const e = ejemplo(HOY); estado.datos = L.preparar(e.filas, e.metas, HOY); estado.archivo = null; }

function filtrosValidos(f) {
  const d = estado.datos, v = { ...FILTROS_INICIALES };
  if (['mes', 'trimestre', 'todo', 'fechas'].includes(f?.preset)) v.preset = f.preset;
  if (v.preset !== 'todo' && v.preset !== 'fechas' && !d.ultimoCerrado) v.preset = 'todo';
  const esFecha = (x) => typeof x === 'string' && L.leerFecha(x).valor === x;
  if (v.preset === 'fechas') {
    if (esFecha(f.desde) && esFecha(f.hasta) && f.desde <= f.hasta && f.hasta >= d.inicio && f.desde <= d.fin) { v.desde = f.desde; v.hasta = f.hasta; }
    else v.preset = d.ultimoCerrado ? 'mes' : 'todo';
  }
  if (v.preset !== 'fechas') Object.assign(v, L.periodoDe(d, v.preset));
  if (d.sucursales.includes(f?.sucursal)) v.sucursal = f.sucursal;
  if (d.vendedores.includes(f?.vendedor)) v.vendedor = f.vendedor;
  if (d.productos.includes(f?.producto)) v.producto = f.producto;
  return v;
}
// Solo se guardan los filtros del ejemplo. Nada de un archivo del visitante queda en el navegador.
function guardar() {
  if (estado.archivo) return;
  try { localStorage.setItem(CLAVE, JSON.stringify({ filtros: estado.filtros })); } catch { /* sin almacenamiento, la demo funciona igual */ }
}
function recuperar() { try { return JSON.parse(localStorage.getItem(CLAVE))?.filtros; } catch { return null; } }

let relojAviso;
function avisar(texto) {
  const a = $('#aviso');
  a.textContent = texto; a.classList.add('ver');
  clearTimeout(relojAviso); relojAviso = setTimeout(() => a.classList.remove('ver'), 3500);
}

/* ---------- Filtros ---------- */
const formulario = $('#filtros');
function llenarOpciones() {
  const d = estado.datos;
  const llenar = (n, todos, lista) => formulario.elements[n].replaceChildren(h('option', { value: '' }, todos), ...lista.map((x) => h('option', { value: x }, x)));
  llenar('sucursal', 'Todas', d.sucursales); llenar('vendedor', 'Todos', d.vendedores); llenar('producto', 'Todos', d.productos);
  $('#nombre-mes').textContent = d.ultimoCerrado ? mayuscula(L.nombreMes(d.ultimoCerrado).split(' ')[0]) : 'Último mes';
  for (const r of formulario.querySelectorAll('[value=mes],[value=trimestre]')) r.disabled = !d.ultimoCerrado;
}
function mostrarFiltros() {
  const f = estado.filtros, e = formulario.elements;
  for (const k of ['preset', 'sucursal', 'vendedor', 'producto', 'desde', 'hasta']) if (e[k].value !== f[k]) e[k].value = f[k];
  $('#fechas').hidden = f.preset !== 'fechas';
  $('#error-fechas').textContent = '';
  for (const k of ['desde', 'hasta']) { e[k].min = estado.datos.inicio; e[k].max = estado.datos.fin; e[k].removeAttribute('aria-invalid'); }
  const activos = ['sucursal', 'vendedor', 'producto'].filter((k) => f[k]).length;
  $('#quitar').hidden = !activos && f.preset === filtrosValidos({}).preset;
  const c = $('#cuenta-filtros'); c.hidden = !activos; c.textContent = activos;
}
function cambiarFiltros(cambio, { anunciar = true } = {}) {
  estado.filtros = filtrosValidos({ ...estado.filtros, ...cambio });
  guardar(); mostrarFiltros(); pintar();
  if (anunciar) { const i = L.indicadores(estado.datos, estado.filtros); avisar(`${L.plural(i.cantidad, 'venta', 'ventas')} por ${L.pesos(i.ventas)}`); }
}
formulario.addEventListener('submit', (e) => e.preventDefault());
formulario.addEventListener('change', (ev) => {
  const e = formulario.elements, n = ev.target.name;
  if (n === 'preset' && e.preset.value === 'fechas') { cambiarFiltros({ preset: 'fechas' }, { anunciar: false }); return; }
  if (n === 'desde' || n === 'hasta') {
    const { desde: { value: desde }, hasta: { value: hasta } } = e;
    let error = '';
    if (!desde || !hasta) error = 'Completa las dos fechas.';
    else if (desde > hasta) error = 'La fecha "Desde" va antes que "Hasta".';
    else if (hasta < estado.datos.inicio || desde > estado.datos.fin) error = `El archivo va del ${L.fechaCorta(estado.datos.min)} al ${L.fechaCorta(estado.datos.max)}.`;
    $('#error-fechas').textContent = error;
    e.desde.toggleAttribute('aria-invalid', false);
    for (const k of ['desde', 'hasta']) error ? e[k].setAttribute('aria-invalid', 'true') : e[k].removeAttribute('aria-invalid');
    if (!error) cambiarFiltros({ preset: 'fechas', desde, hasta });
    return;
  }
  cambiarFiltros({ [n]: n === 'preset' ? e.preset.value : ev.target.value });
  if (n === 'sucursal' && ev.target.value) recorrido.hecho('filtrar');
});
$('#quitar').addEventListener('click', () => { cambiarFiltros({ ...FILTROS_INICIALES }); (celular.matches ? $('#cerrar-filtros') : $('#f-sucursal')).focus(); });

// En celular los mismos filtros se abren en una hoja desde abajo.
const hoja = $('#hoja-filtros');
function abrirFiltros() { $('#lugar-hoja').append(formulario); hoja.showModal(); }
hoja.addEventListener('close', () => { $('#lugar-filtros').append(formulario); if (celular.matches) $('#abrir-filtros').focus(); });
hoja.addEventListener('click', (e) => { if (e.target === hoja) hoja.close(); });
$('#abrir-filtros').addEventListener('click', abrirFiltros);
$('#cerrar-filtros').addEventListener('click', () => hoja.close());
$('#ver-resultado').addEventListener('click', () => { hoja.close(); if (rutaActual().vista !== 'archivo') scrollTo({ top: 0 }); });
celular.addEventListener('change', () => { if (hoja.open) hoja.close(); });

/* ---------- Tablas ---------- */
// Los roles van explícitos porque en celular la tabla se muestra como lista.
function tabla(titulo, columnas, filas, clase = '') {
  return h('div', { class: `con-tabla ${clase}`, tabindex: 0, role: 'group', 'aria-label': titulo }, h('table', { role: 'table' },
    h('caption', { class: 'oculto' }, titulo),
    h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, columnas.map((c) => h('th', { role: 'columnheader', scope: 'col', class: c.num && 'num' }, c.titulo)))),
    h('tbody', { role: 'rowgroup' }, filas.map((f) => h('tr', { role: 'row' }, columnas.map((c, i) => h('td', { role: 'cell', class: [c.num && 'num', c.clase].filter(Boolean).join(' ') || null, 'data-titulo': c.titulo }, f[i])))))));
}
const abiertas = new Set();
function conTabla(id, grafico, hacerTabla) {
  const caja = h('div', { id: `t-${id}`, hidden: !abiertas.has(id) });
  if (abiertas.has(id)) caja.append(hacerTabla());
  const texto = () => (caja.hidden ? 'Ver como tabla' : 'Ocultar tabla');
  const b = h('button', { type: 'button', class: 'texto no-imprimir', 'aria-expanded': String(!caja.hidden), 'aria-controls': caja.id, onclick: () => {
    caja.hidden = !caja.hidden; caja.hidden ? abiertas.delete(id) : abiertas.add(id);
    caja.replaceChildren(...(caja.hidden ? [] : [hacerTabla()]));
    b.setAttribute('aria-expanded', String(!caja.hidden)); b.textContent = texto();
  } }, texto());
  return [grafico, b, caja];
}

/* ---------- Panel ---------- */
let verTodasAlertas = false;
const contexto = () => {
  const f = estado.filtros;
  return [mayuscula(L.nombrePeriodo(f.desde, f.hasta)), f.sucursal || (estado.datos.sucursales.length > 1 ? 'Todas las sucursales' : estado.datos.sucursales[0]), f.vendedor, f.producto].filter(Boolean).join(' · ');
};
const etiquetaArchivo = () => (estado.archivo ? `Tu archivo: ${estado.archivo}` : 'Archivo de ejemplo');

function flecha(v) {
  if (v === null || Math.abs(v) < 0.0005) return null;
  return icono(v < 0 ? 'baja' : 'sube');
}
function dato(tipo, nombre, valor, nota, extra) {
  return h('a', { class: 'dato', href: ruta(tipo) }, h('span', { class: 'nombre' }, nombre, icono('ir')), h('strong', { class: valor === 'Sin datos' ? 'sin' : null }, extra?.flecha, valor), extra?.medidor, h('span', { class: 'nota' }, nota));
}
function medidor(x) {
  const bajo = x * 100 < L.META_MINIMA;
  return s('svg', { class: `medidor ${bajo ? 'bajo' : ''}`, 'aria-hidden': 'true', height: 8 }, s('rect', { class: 'fondo', width: '100%', height: 8, rx: 4 }), s('rect', { class: 'lleno', width: `${Math.min(100, x * 100)}%`, height: 8, rx: 4 }));
}

function pintarPanel() {
  const d = estado.datos, f = estado.filtros;
  const i = L.indicadores(d, f), r = L.resumen(d, f, i), al = L.agruparAlertas(L.alertas(d, f));
  const cuenta = $('#cuenta-alertas'); cuenta.hidden = !al.length; cuenta.textContent = al.length;

  const cabeza = h('div', { class: 'resumen' }, h('div', { class: 'dentro' },
    h('p', { class: 'contexto' }, h('span', {}, contexto()), h('span', { class: 'origen' }, etiquetaArchivo()),
      estado.archivo && h('button', { type: 'button', class: 'texto', onclick: volverAlEjemplo }, 'Volver al ejemplo')),
    h('div', { class: 'principal' },
      h('div', {}, h('h1', { tabindex: -1 }, r.titulo), r.causa && h('p', { class: 'causa' }, r.causa),
        !estado.archivo && h('button', { type: 'button', class: 'claro solo-celular no-imprimir', onclick: () => recorrido.empezar() }, 'Hacer el recorrido guiado')),
      h('a', { class: 'ventas', href: ruta('ventas') }, h('span', { class: 'nombre' }, 'Ventas', icono('ir')), h('strong', {}, L.pesos(i.ventas)),
        h('span', { class: 'nota' }, i.variacion === null ? 'Suma de todas las ventas del período' : conFechas(`Antes: ${L.pesos(i.ventasAnterior)} (${L.nombrePeriodo(i.anterior.desde, i.anterior.hasta)})`)))),
    h('div', { class: 'datos' },
      dato('cumplimiento', 'Cumplimiento de la meta', L.porcentaje(i.cumplimiento, L.META_MINIMA), i.cumplimiento === null ? i.motivoCumplimiento : `Meta: ${L.pesos(i.metaTotal)}`, { medidor: i.cumplimiento !== null && medidor(i.cumplimiento) }),
      dato('variacion', 'Variación', L.porcentaje(i.variacion), i.motivoVariacion ?? `Contra los ${L.diasEntre(i.anterior.desde, i.anterior.hasta)} días anteriores`, { flecha: flecha(i.variacion) }),
      dato('margen', 'Margen', L.porcentaje(i.margen), i.margen === null ? 'No hay filas con costo' : `Con ${L.miles(i.conCosto)} de ${L.plural(i.cantidad, 'fila', 'filas')} que traen costo`),
      dato('cantidad', 'Cantidad de ventas', L.miles(i.cantidad), 'Filas del archivo'),
      dato('promedio', 'Venta promedio', i.promedio === null ? 'Sin datos' : L.pesos(i.promedio), 'Ventas ÷ cantidad'))));

  const cuerpo = h('div', { class: 'cuerpo' });
  if (!i.cantidad && !al.length) cuerpo.append(h('div', { class: 'bloque entero vacio' }, h('p', {}, 'No hay ventas para mostrar con esta combinación.'), h('button', { type: 'button', class: 'boton', onclick: () => cambiarFiltros({ ...FILTROS_INICIALES }) }, 'Quitar filtros')));
  else cuerpo.append(bloqueAlertas(al), bloqueSucursales(d, f), bloqueMeses(d, f), bloqueProductos(d, f));
  cuerpo.append(comoSeCalcula());
  $('#v-panel').replaceChildren(cabeza, cuerpo);
  dibujarMeses();
}

function bloqueAlertas(al) {
  const ver = verTodasAlertas ? al : al.slice(0, 4);
  return h('section', { class: 'bloque alertas', id: 'alertas', 'aria-labelledby': 'h-alertas' },
    h('h2', { id: 'h-alertas', tabindex: -1 }, 'Qué revisar', al.length > 0 && h('span', { class: 'cuantos' }, ` (${L.miles(al.length)})`)),
    al.length ? h('ul', { class: 'lista-avisos' }, ver.map((a) => h('li', {}, icono('alerta'), h('div', {},
      h('h3', {}, a.titulo), h('p', {}, conFechas(a.texto), ' ', h('span', { class: 'regla' }, a.regla)),
      a.tipo === 'productos' ? desplegarProductos(a) : h('p', { class: 'enlaces no-imprimir' }, h('a', { href: ruta('alerta', a.id), 'aria-label': `Ver las ventas detrás de: ${a.titulo}` }, 'Ver las ventas'),
        a.sucursal && !estado.filtros.sucursal && h('button', { type: 'button', class: 'texto', onclick: () => { cambiarFiltros({ sucursal: a.sucursal }); enfocarTitulo(); scrollTo({ top: 0 }); recorrido.hecho('filtrar'); } }, `Ver solo ${a.sucursal}`))))))
      : h('p', { class: 'calma' }, icono('bien'), 'Nada fuera de lo normal en este período, según las reglas de aviso.'),
    al.length > 4 && h('button', { type: 'button', class: 'texto no-imprimir', 'aria-expanded': String(verTodasAlertas), onclick: () => { verTodasAlertas = !verTodasAlertas; pintarPanel(); $('#h-alertas').focus(); } }, verTodasAlertas ? 'Ver menos' : `Ver ${al.length - 4} más`));
}

// La lista se dibuja de a 50, por si un archivo trae cientos de productos detenidos.
let productosAbiertos = false, productosVistos = POR_PAGINA;
function desplegarProductos(a) {
  const n = a.productos.length, vistos = Math.min(n, productosVistos);
  const caja = h('details', { class: 'productos-detenidos', open: productosAbiertos }, h('summary', { onclick: () => { productosAbiertos = !caja.open; } }, `Ver los ${L.miles(n)} productos`),
    h('ul', {}, a.productos.slice(0, vistos).map((p) => h('li', {}, h('a', { href: ruta('alerta', p.id), 'aria-label': `Ver las ventas anteriores de ${p.producto}` }, p.producto), h('span', {}, `Antes: ${L.pesos(p.peso)} en ${L.plural(p.cantidad, 'venta', 'ventas')}`)))),
    vistos < n && h('p', {}, `Se muestran ${L.miles(vistos)} de ${L.miles(n)}. `, h('button', { type: 'button', class: 'texto no-imprimir', onclick: () => { productosVistos += POR_PAGINA; pintarPanel(); document.querySelectorAll('.productos-detenidos li a')[vistos].focus(); } }, 'Mostrar más')));
  return caja;
}

function filaBarra({ href, nombre, valor, parte, marca, nota, malo, etiqueta }) {
  return h('li', {}, h('a', { href, 'aria-label': etiqueta }, h('span', { class: 'arriba' }, h('b', {}, nombre), h('span', { class: 'valor' }, valor)),
    s('svg', { class: 'barrita', height: 14, 'aria-hidden': 'true' }, parte > 0 && s('rect', { x: -4, width: `${parte * 100}%`, style: `width:calc(${parte * 100}% + 4px)`, y: 2, height: 10, rx: 4 }), marca && s('line', { x1: `${marca * 100}%`, x2: `${marca * 100}%`, y1: 0, y2: 14 })),
    nota && h('span', { class: `nota ${malo ? 'malo' : ''}` }, malo && icono('alerta'), nota)));
}

function bloqueSucursales(d, f) {
  const lista = L.porSucursal(d, f), primeras = lista.slice(0, 10);
  const conMarca = (x) => x.meta && x.ventasConMeta === x.ventas;
  const tope = Math.max(1, ...primeras.map((x) => Math.max(x.ventas, conMarca(x) ? x.meta : 0))) * 1.02;
  const cambio = (v) => (v === null ? '' : Math.abs(v) < 0.0005 ? 'sin cambio' : `${v < 0 ? 'bajó' : 'subió'} ${L.porcentaje(Math.abs(v))}`);
  return h('section', { class: 'bloque sucursales', 'aria-labelledby': 'h-suc' }, h('h2', { id: 'h-suc' }, 'Ventas por sucursal'),
    h('p', { class: 'sub' }, primeras.some(conMarca) ? [h('i', { class: 'clave-meta' }), 'La marca vertical es la meta del período'] : 'Del período elegido'),
    conTabla('suc', h('ul', { class: 'barras' }, primeras.map((x) => {
      const nota = mayuscula([x.cumplimiento !== null && `${L.porcentaje(x.cumplimiento, L.META_MINIMA)} de la meta${x.ventasConMeta !== x.ventas ? ' en los meses completos' : ''}`, cambio(x.variacion)].filter(Boolean).join(', '));
      return filaBarra({ href: ruta('sucursal', x.nombre), nombre: x.nombre, valor: L.pesos(x.ventas), parte: x.ventas / tope, marca: conMarca(x) && x.meta / tope, nota, malo: x.cumplimiento !== null && x.cumplimiento * 100 < L.META_MINIMA, etiqueta: `${x.nombre}: ${L.pesos(x.ventas)}. ${nota}` });
    })), () => tabla('Ventas por sucursal', [{ titulo: 'Sucursal' }, { titulo: 'Ventas', num: 1 }, { titulo: 'Cantidad', num: 1 }, { titulo: 'Meta', num: 1 }, { titulo: 'Cumplimiento', num: 1 }, { titulo: 'Variación', num: 1 }],
      lista.map((x) => [x.nombre, L.pesos(x.ventas), L.miles(x.cantidad), x.meta ? L.pesos(x.meta) : 'Sin datos', L.porcentaje(x.cumplimiento, L.META_MINIMA), L.porcentaje(x.variacion)]), 'simple')),
    lista.length > 10 && h('p', { class: 'sub' }, `Se muestran 10 de ${L.miles(lista.length)}. La tabla las trae todas.`));
}

function bloqueProductos(d, f) {
  const lista = L.porProducto(d, f), diez = lista.slice(0, 10), tope = Math.max(1, diez[0]?.ventas ?? 1);
  return h('section', { class: 'bloque productos', 'aria-labelledby': 'h-prod' }, h('h2', { id: 'h-prod' }, 'Lo que más se vendió'),
    h('p', { class: 'sub' }, lista.length > 10 ? `10 productos principales de ${L.miles(lista.length)}, por monto` : 'Productos ordenados por monto'),
    diez.length ? conTabla('prod', h('ol', { class: 'barras' }, diez.map((x) => filaBarra({ href: ruta('producto', x.nombre), nombre: x.nombre, valor: L.pesos(x.ventas), parte: x.ventas / tope, etiqueta: `${x.nombre}: ${L.pesos(x.ventas)}, ${L.plural(x.unidades, 'unidad', 'unidades')}` }))),
      () => tabla('Diez productos principales', [{ titulo: 'Producto' }, { titulo: 'Ventas', num: 1 }, { titulo: 'Unidades', num: 1 }, { titulo: 'Cantidad de ventas', num: 1 }], diez.map((x) => [x.nombre, L.pesos(x.ventas), L.miles(x.unidades), L.miles(x.cantidad)]), 'simple')) : h('p', { class: 'calma' }, 'No hay ventas en este período.'));
}

/* ---------- Gráfico de meses ---------- */
const MAX_MESES = 24;
let mesesActuales = [];
function bloqueMeses(d, f) {
  const todos = L.porMes(d, f);
  let fin = todos.length;
  while (fin > MAX_MESES && !todos.slice(fin - MAX_MESES, fin).some((m) => m.elegido)) fin--;
  mesesActuales = todos.slice(Math.max(0, fin - MAX_MESES), fin);
  const hayMeta = mesesActuales.some((m) => m.meta), hayResto = mesesActuales.some((m) => m.ventas > m.dentro);
  return h('section', { class: 'bloque meses', 'aria-labelledby': 'h-mes' }, h('h2', { id: 'h-mes' }, 'Ventas por mes'),
    h('p', { class: 'leyenda' }, h('span', {}, h('i', { class: 'c-dentro' }), 'Período elegido'), hayResto && h('span', {}, h('i', { class: 'c-resto' }), 'Resto del archivo'), hayMeta && h('span', {}, h('i', { class: 'c-meta' }), 'Meta del mes'), h('span', {}, 'M = millones de pesos')),
    conTabla('mes', h('div', { class: 'grafico', id: 'grafico-meses' }), () => tabla('Ventas por mes', [{ titulo: 'Mes' }, { titulo: 'Ventas del mes', num: 1 }, { titulo: 'En el período', num: 1 }, { titulo: 'Cantidad', num: 1 }, { titulo: 'Meta', num: 1 }],
      todos.map((m) => [mayuscula(L.nombreMes(m.mes)), L.pesos(m.ventas), L.pesos(m.dentro), L.miles(m.cantidad), m.meta ? L.pesos(m.meta) : 'Sin datos']), 'simple')),
    todos.length > MAX_MESES && h('p', { class: 'sub' }, `Se muestran ${MAX_MESES} meses de ${todos.length}. La tabla los trae todos.`));
}
function marcasEje(max) {
  const base = 10 ** Math.floor(Math.log10(max / 3));
  const paso = Math.max(1, [1, 2, 2.5, 5, 10].map((k) => k * base).find((p) => max / p <= 4));
  return Array.from({ length: Math.ceil(max / paso) + 1 }, (_, k) => k * paso);
}
function dibujarMeses(anchoFijo) {
  const caja = $('#grafico-meses');
  if (!caja) return;
  const ancho = Math.floor(anchoFijo ?? caja.clientWidth), alto = !anchoFijo && innerWidth > 1040 ? 465 : 290, m = mesesActuales;
  if (!ancho || !m.length) return;
  const marcas = marcasEje(Math.max(1, ...m.map((x) => Math.max(x.ventas, x.meta ?? 0))));
  const izq = 52, arriba = 24, piso = alto - 40, tope = marcas.at(-1), y = (v) => piso - (v / tope) * (piso - arriba);
  const paso = (ancho - izq) / m.length, grosor = Math.min(24, Math.max(4, paso * 0.62)), rotulo = paso < 25 ? Math.ceil(27 / paso) : 1;
  const barra = (x, a, b, redonda, clase) => { // de a hacia b, con la punta de arriba redondeada
    const y0 = y(a), y1 = y(b), r = redonda ? Math.min(4, y0 - y1, grosor / 2) : 0;
    return s('path', { class: clase, d: `M${x} ${y0}V${y1 + r}q0 ${-r} ${r} ${-r}h${grosor - 2 * r}q${r} 0 ${r} ${r}V${y0}z` });
  };
  const pocos = m.filter((x) => x.elegido).length <= 3 && paso > 30;
  const svg = s('svg', { viewBox: `0 0 ${ancho} ${alto}`, width: ancho, height: alto, role: 'group', 'aria-label': 'Ventas por mes. Cada barra abre las ventas de ese mes.' },
    marcas.map((v) => [s('line', { class: 'guia', x1: izq, x2: ancho, y1: y(v), y2: y(v) }), s('text', { class: 'eje', x: izq - 8, y: y(v) + 4, 'text-anchor': 'end' }, v ? compacto(v) : '$0')]),
    m.map((q, k) => {
      const cx = izq + paso * (k + 0.5), x = cx - grosor / 2, nombre = mayuscula(L.nombreMes(q.mes));
      const partes = [];
      if (q.dentro > 0) partes.push(barra(x, 0, q.dentro, q.dentro >= q.ventas, 'dentro'));
      if (q.ventas > q.dentro) partes.push(barra(x, q.dentro, q.ventas, true, 'resto'));
      const lineas = [[L.pesos(q.ventas), nombre], q.dentro > 0 && q.dentro < q.ventas && [L.pesos(q.dentro), 'dentro del período'], q.meta && [L.pesos(q.meta), 'meta del mes'], [L.plural(q.cantidad, 'venta', 'ventas'), '']].filter(Boolean);
      const mostrar = () => globo(lineas, svg, cx, y(Math.max(q.ventas, q.meta ?? 0)), ancho);
      return s('a', { href: ruta('mes', q.mes), 'aria-label': `${nombre}: ${lineas.map((l) => l.join(' ')).join(', ')}`, class: 'mes', onpointerenter: mostrar, onfocus: mostrar, onpointerleave: ocultarGlobo, onblur: ocultarGlobo },
        s('rect', { class: 'zona', x: izq + paso * k, y: arriba - 20, width: paso, height: alto - arriba + 20, rx: 6 }), partes,
        q.meta && s('line', { class: 'meta', x1: x - 4, x2: x + grosor + 4, y1: y(q.meta), y2: y(q.meta) }),
        pocos && q.elegido && q.ventas > 0 && s('text', { class: 'cifra', x: Math.min(cx, ancho - 24), y: y(q.meta > q.ventas && y(q.ventas) - y(q.meta) < 26 ? q.meta : q.ventas) - 8, 'text-anchor': 'middle' }, compacto(q.ventas)),
        (m.length - 1 - k) % rotulo === 0 && s('text', { class: q.elegido ? 'eje fuerte' : 'eje', x: cx, y: piso + 17, 'text-anchor': 'middle' }, L.mesCorto(q.mes)),
        (k === 0 || q.mes.endsWith('-01')) && !(k === 0 && m.slice(1, 2).some((z) => z.mes.endsWith('-01')) && paso < 34) && s('text', { class: 'eje', x: Math.max(cx, izq + 14), y: piso + 33, 'text-anchor': 'middle' }, q.mes.slice(0, 4)));
    }));
  caja.replaceChildren(svg);
}
function globo(lineas, svg, x, y, ancho) {
  const g = $('#globo'), r = svg.getBoundingClientRect(), k = r.width / ancho;
  g.replaceChildren(...lineas.map(([a, b]) => h('p', {}, h('b', {}, a), b && ` ${b}`)));
  g.hidden = false;
  const medio = g.offsetWidth / 2, px = Math.min(document.documentElement.clientWidth - medio - 8, Math.max(medio + 8, r.left + x * k));
  g.style.left = `${px}px`; g.style.top = `${Math.max(g.offsetHeight + 72, r.top + y * k - 12)}px`;
}
const ocultarGlobo = () => { $('#globo').hidden = true; };
addEventListener('scroll', ocultarGlobo, { passive: true });
addEventListener('keydown', (e) => { if (e.key === 'Escape') ocultarGlobo(); });
let anchoAnterior = 0;
new ResizeObserver(() => { if (innerWidth !== anchoAnterior && !imprimiendo) { anchoAnterior = innerWidth; dibujarMeses(); } }).observe(document.body);

function comoSeCalcula() {
  const linea = (a, b) => [h('dt', {}, a), h('dd', {}, b)];
  return h('details', { class: 'bloque entero calculo no-imprimir' }, h('summary', {}, 'Cómo se calcula cada número'), h('dl', {},
    linea('Ventas', 'Suma de la columna "total".'), linea('Cantidad de ventas', 'Número de filas.'), linea('Venta promedio', 'Ventas ÷ número de filas.'),
    linea('Margen', '(Total − costo) ÷ total. Usa solo las filas que traen costo.'),
    linea('Cumplimiento', `Ventas ÷ meta, solo con meses completos y sucursales que tienen meta. Un mes está completo si el archivo llega a su último día, o si ya terminó y faltan ${L.DIAS_TOLERANCIA} días o menos.`),
    linea('Variación', `(Ventas del período − ventas de los días anteriores) ÷ ventas de los días anteriores. Compara la misma cantidad de días. Si al archivo le faltan más de ${L.DIAS_TOLERANCIA} días para comparar, dice "Sin datos".`),
    linea('Avisos', `Meta bajo ${L.META_MINIMA}% en un mes cerrado, baja de ${L.CAIDA_MAXIMA}% o más, o un producto que se vendía y lleva ${L.DIAS_PRODUCTO} días sin ventas. Este último se revisa solo si el período llega al final del archivo.`)));
}

/* ---------- Detalle ---------- */
const lista = { grupo: 0, pagina: 0, orden: 'fecha', ruta: '' };
function pintarDetalle(tipo, clave) {
  const vista = $('#v-detalle'), f = estado.filtros, d = L.detalle(estado.datos, f, tipo, clave);
  if (lista.ruta !== location.hash) Object.assign(lista, { grupo: 0, pagina: 0, orden: 'fecha', ruta: location.hash });
  const volver = h('a', { class: 'volver no-imprimir', href: '#panel' }, icono('volver'), 'Volver al panel');
  if (!d) {
    vista.replaceChildren(h('div', { class: 'hoja-detalle' }, volver, h('h1', { tabindex: -1 }, 'Este aviso no aparece con los filtros actuales'), h('p', { class: 'formula' }, 'Cambia los filtros o vuelve al panel.'), h('button', { type: 'button', class: 'boton', onclick: () => cambiarFiltros({ ...FILTROS_INICIALES }) }, 'Quitar filtros')));
    return;
  }
  lista.grupo = Math.min(lista.grupo, d.grupos.length - 1);
  const g = d.grupos[lista.grupo];
  const filas = [...g.filas].sort(lista.orden === 'fecha' ? (a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.n - a.n) : (a, b) => b.total - a.total || b.n - a.n);
  const paginas = Math.max(1, Math.ceil(filas.length / POR_PAGINA));
  lista.pagina = Math.min(lista.pagina, paginas - 1);
  const desde = lista.pagina * POR_PAGINA, trozo = filas.slice(desde, desde + POR_PAGINA);
  const repintar = (cambio, foco) => { Object.assign(lista, cambio); pintarDetalle(tipo, clave); $(foco)?.focus(); };

  vista.replaceChildren(h('div', { class: 'hoja-detalle' }, volver,
    h('p', { class: 'contexto' }, contexto()),
    h('h1', { tabindex: -1 }, d.titulo), d.valor && h('p', { class: `grande ${d.valor === 'Sin datos' ? 'sin' : ''}` }, d.valor),
    h('p', { class: 'formula' }, conFechas(d.formula)),
    d.mes && h('button', { type: 'button', class: 'boton segundo no-imprimir', onclick: () => { cambiarFiltros({ preset: 'fechas', desde: `${d.mes}-01`, hasta: L.finDeMes(d.mes) }); location.hash = '#panel'; } }, 'Ver este mes en todo el panel'),
    d.pares?.length > 0 && tabla('Meta por mes y sucursal', [{ titulo: 'Mes' }, { titulo: 'Sucursal' }, { titulo: 'Ventas', num: 1 }, { titulo: 'Meta', num: 1 }, { titulo: 'Cumplimiento', num: 1 }], d.pares.map((p) => [mayuscula(L.nombreMes(p.mes)), p.sucursal, L.pesos(p.ventas), L.pesos(p.meta), p.meta ? L.porcentaje(p.ventas / p.meta, L.META_MINIMA) : 'Sin datos']), 'simple corta'),
    d.grupos.length > 1 && h('div', { class: 'opciones grupos', role: 'group', 'aria-label': 'Qué ventas ver' }, d.grupos.map((x, k) => h('button', { type: 'button', id: `grupo-${k}`, 'aria-pressed': String(k === lista.grupo), onclick: () => repintar({ grupo: k, pagina: 0 }, `#grupo-${k}`) }, `${x.nombre} (${L.miles(x.filas.length)})`))),
    h('div', { class: 'cab-filas' }, h('h2', {}, `${L.plural(filas.length, 'fila', 'filas')}, ${L.pesos(g.total)}`),
      filas.length > 0 && h('div', { class: 'herramientas no-imprimir' }, h('label', {}, 'Ordenar por', h('select', { id: 'orden', onchange: (e) => repintar({ orden: e.target.value, pagina: 0 }, '#orden') }, h('option', { value: 'fecha', selected: lista.orden === 'fecha' }, 'Más reciente'), h('option', { value: 'total', selected: lista.orden === 'total' }, 'Mayor total'))),
        h('button', { type: 'button', class: 'boton segundo', onclick: () => { descargar(new Blob([L.filasACSV(filas)], { type: 'text/csv;charset=utf-8' }), `ventas-${L.normalizar(`${d.titulo} ${g.nombre}`).replace(/[^a-z0-9]+/g, '-').slice(0, 60)}.csv`); avisar(`Descargamos ${L.plural(filas.length, 'fila', 'filas')} en CSV`); } }, icono('bajar'), 'Descargar CSV'))),
    filas.length ? tabla('Ventas', [{ titulo: 'Fila', num: 1, clase: 'c-fila' }, { titulo: 'Fecha', clase: 'c-fecha' }, { titulo: 'Sucursal', clase: 'c-suc' }, { titulo: 'Vendedor', clase: 'c-ven' }, { titulo: 'Producto', clase: 'c-prod' }, { titulo: 'Cantidad', num: 1, clase: 'c-cant' }, { titulo: 'Total', num: 1, clase: 'c-total' }, { titulo: 'Costo', num: 1, clase: 'c-costo' }],
      trozo.map((r) => [L.miles(r.n), L.fechaCorta(r.fecha), r.sucursal, r.vendedor, r.producto, L.miles(r.cantidad), L.pesos(r.total), r.costo === null ? 'Sin costo' : L.pesos(r.costo)]), 'ventas-filas') : h('p', { class: 'vacio' }, 'No hay ventas en este grupo. Eso es justamente lo que muestra el número.'),
    filas.length > POR_PAGINA && h('nav', { class: 'paginas', 'aria-label': 'Páginas' }, h('button', { type: 'button', id: 'pag-antes', class: 'boton segundo no-imprimir', disabled: !lista.pagina, onclick: () => pasar(-1) }, 'Anterior'),
      h('span', {}, `Filas ${L.miles(desde + 1)} a ${L.miles(desde + trozo.length)} de ${L.miles(filas.length)}`),
      h('button', { type: 'button', id: 'pag-despues', class: 'boton segundo no-imprimir', disabled: lista.pagina >= paginas - 1, onclick: () => pasar(1) }, 'Siguiente'))));
  function pasar(n) {
    repintar({ pagina: lista.pagina + n }, n > 0 ? '#pag-despues' : '#pag-antes');
    if (document.activeElement === document.body) $(n > 0 ? '#pag-antes' : '#pag-despues').focus();
    $('.cab-filas').scrollIntoView();
  }
}
function descargar(blob, nombre) {
  const a = h('a', { href: URL.createObjectURL(blob), download: nombre });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/* ---------- Cargar archivo ---------- */
const ESPERA_MAXIMA = 60000;
let tarea = null;
// Cada lectura usa su propio trabajador en segundo plano: se puede cancelar y no congela la pantalla.
function trabajar(mensaje) {
  tarea?.cancelar();
  let cancelar;
  const promesa = new Promise((bien, mal) => {
    const w = new Worker('./lector.js', { type: 'module' });
    const fin = (fn, v) => { clearTimeout(reloj); w.terminate(); if (tarea?.cancelar === cancelar) tarea = null; fn(v); };
    const reloj = setTimeout(() => fin(mal, { titulo: 'El archivo tardó demasiado', texto: 'Prueba con menos filas, o guárdalo como .csv.' }), ESPERA_MAXIMA);
    cancelar = () => fin(mal, null);
    w.onmessage = ({ data }) => (data.error ? fin(mal, data.error) : fin(bien, data.resultado));
    w.onerror = (e) => { e.preventDefault(); fin(mal, { titulo: 'No pudimos preparar la lectura', texto: 'Revisa tu conexión, recarga la página y vuelve a intentarlo.' }); };
    w.postMessage(mensaje);
  });
  tarea = { cancelar };
  return promesa;
}

async function cargar(archivo) {
  estado.revision = { nombre: archivo.name, leyendo: true }; pintarRevision(); avisar('Leyendo el archivo');
  let error = null, r = null;
  if (archivo.size > L.LIMITE_BYTES) error = { titulo: 'El archivo pesa demasiado', texto: `Pesa ${(archivo.size / 1048576).toFixed(1).replace('.', ',')} MB y esta demostración acepta hasta 5 MB. Prueba con menos meses.` };
  else if (!/\.(xlsx|csv)$/i.test(archivo.name)) error = { titulo: 'Ese tipo de archivo no sirve aquí', texto: /\.xls[mb]?$/i.test(archivo.name) ? 'Ábrelo en Excel y guárdalo como .xlsx.' : 'Usa un archivo .xlsx o .csv.' };
  else try { r = await trabajar({ orden: 'leer', archivo, hoy: HOY }); }
  catch (e) { if (e === null) { estado.revision = null; pintarRevision(); $('#elegir')?.focus(); avisar('Lectura cancelada'); return; } error = e; }
  $('#aviso').classList.remove('ver');
  estado.revision = { nombre: archivo.name, error, r, pagina: 0 };
  pintarRevision();
  $('#h-revision')?.focus({ preventScroll: true });
  $('#revision')?.scrollIntoView({ block: 'start' });
  if (r?.rechazadas.length) recorrido.hecho('cargar');
}

async function archivoDeEjemplo(conErrores, boton) {
  boton?.setAttribute('aria-busy', 'true');
  try {
    const bytes = await trabajar({ orden: 'crear', tablas: conErrores ? tablasConErrores(HOY) : tablasEjemplo(HOY) });
    return new File([bytes], conErrores ? 'ventas-con-errores.xlsx' : 'ventas-de-ejemplo.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  } catch (e) { if (e) avisar(e.texto); return null; } finally { boton?.removeAttribute('aria-busy'); }
}
async function probarErrores() {
  if (rutaActual().vista !== 'archivo') return;
  const a = await archivoDeEjemplo(true, $('#probar-errores'));
  if (a) await cargar(a);
}

function pintarArchivo() {
  const vista = $('#v-archivo');
  if (vista.childElementCount) { pintarRevision(); return; }
  const entrada = h('input', { type: 'file', id: 'elegir', accept: '.xlsx,.csv', 'aria-describedby': 'privado', onchange: (e) => { const [a] = e.target.files; if (a) cargar(a); e.target.value = ''; } });
  const zona = h('div', { class: 'zona-carga',
    ondragover: (e) => { e.preventDefault(); zona.classList.add('encima'); }, ondragleave: () => zona.classList.remove('encima'),
    ondrop: (e) => { e.preventDefault(); zona.classList.remove('encima'); const [a] = e.dataTransfer.files; if (a) cargar(a); } },
  icono('archivo'), h('label', { for: 'elegir', class: 'boton' }, 'Elegir archivo'), entrada,
  h('p', {}, h('span', { class: 'solo-ancho' }, 'O arrástralo hasta aquí. '), 'Excel (.xlsx) o CSV, hasta 5 MB y 20.000 filas.'));
  const COL = [['fecha', 'Fecha de Excel, dd-mm-aaaa o aaaa-mm-dd'], ['sucursal', 'Texto'], ['vendedor', 'Texto'], ['producto', 'Texto'], ['cantidad', 'Entero mayor que cero'], ['total', 'Pesos, sin decimales'], ['costo', 'Opcional. Pesos, sin decimales']];
  vista.replaceChildren(h('div', { class: 'carga' },
    h('div', { class: 'carga-izq' }, h('h1', { tabindex: -1 }, 'Prueba con tus propias ventas'),
      h('p', { class: 'entrada' }, 'Elige el Excel que ya usas. Revisamos cada fila antes de mostrarla en el panel.'), zona,
      h('p', { class: 'privado', id: 'privado' }, icono('bien'), h('span', {}, h('b', {}, 'Tu archivo no se sube a ningún lado.'), ' Se lee en este navegador, no lo guardamos y desaparece al cerrar o recargar la página.'))),
    h('div', { class: 'carga-der' }, h('h2', {}, '¿No tienes uno a mano?'),
      h('div', { class: 'ejemplos' },
        h('button', { type: 'button', class: 'boton segundo', id: 'probar-errores', onclick: probarErrores }, 'Probar un archivo con errores'),
        h('button', { type: 'button', class: 'boton segundo', id: 'bajar-ejemplo', onclick: async (e) => { const a = await archivoDeEjemplo(false, e.currentTarget); if (a) { descargar(a, a.name); avisar('Descargamos ventas-de-ejemplo.xlsx'); } } }, icono('bajar'), 'Descargar el Excel de ejemplo')),
      h('h2', {}, 'Qué columnas necesita'), h('p', {}, 'En la primera hoja, en cualquier orden.'),
      h('dl', { class: 'columnas' }, COL.map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b)))),
      h('p', {}, 'Para medir el cumplimiento, agrega una hoja llamada ', h('b', {}, 'metas'), ' con las columnas mes (aaaa-mm), sucursal y meta.')),
    h('div', { id: 'revision', class: 'revision' })));
  pintarRevision();
}

function pintarRevision() {
  const caja = $('#revision'), v = estado.revision;
  if (!caja) return;
  if (!v) { caja.replaceChildren(); return; }
  if (v.leyendo) {
    caja.replaceChildren(h('h2', { id: 'h-revision', tabindex: -1 }, `Leyendo ${v.nombre}`), h('div', { class: 'avance', role: 'progressbar', 'aria-label': 'Leyendo el archivo' }, h('i')), h('button', { type: 'button', class: 'boton segundo', onclick: () => tarea?.cancelar() }, 'Cancelar'));
    return;
  }
  if (v.error) {
    const c = v.error.columnas;
    caja.replaceChildren(h('div', { class: 'fallo' }, icono('alerta'), h('div', {}, h('h2', { id: 'h-revision', tabindex: -1 }, v.error.titulo), h('p', {}, v.error.texto),
      c && h('p', {}, h('b', {}, 'Faltan: '), c.faltan.join(', '), '.'), c && h('p', {}, h('b', {}, 'Encontramos: '), c.encontradas.join(', '), '.'),
      h('p', { class: 'nota' }, `Archivo: ${v.nombre}. El panel sigue como estaba.`))));
    return;
  }
  const { r } = v, malasVentas = r.rechazadas.filter((x) => x.hoja === 'ventas').length, malasMetas = r.rechazadas.length - malasVentas;
  const problemas = r.rechazadas.flatMap((x) => x.problemas.map((p) => [x.hoja, x.n, p]));
  const paginas = Math.ceil(problemas.length / POR_PAGINA), desde = v.pagina * POR_PAGINA;
  const ir = (n, foco) => { v.pagina += n; pintarRevision(); ($(`${foco}:not(:disabled)`) ?? $('#h-rechazos')).focus(); };
  const listo = r.filas.length > 0;
  caja.replaceChildren(...[
    h('h2', { id: 'h-revision', tabindex: -1 }, malasVentas ? `${L.miles(r.filas.length)} de ${L.plural(r.leidas, 'fila sirve', 'filas sirven')}` : `${r.leidas === 1 ? 'La fila está bien' : `Las ${L.miles(r.leidas)} filas están bien`}`),
    h('p', { class: 'nota' }, `Archivo: ${v.nombre}`),
    h('dl', { class: 'conteo' }, [['Filas leídas', r.leidas], ['Aceptadas', r.filas.length], ['Rechazadas', malasVentas], ['Metas aceptadas', r.metas.length]].map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, L.miles(b))))),
    r.avisos.length > 0 && h('ul', { class: 'avisos' }, r.avisos.map((a) => h('li', {}, a))),
    h('div', { class: 'ejemplos' }, listo ? h('button', { type: 'button', class: 'boton', id: 'usar', onclick: usarArchivo }, malasVentas ? `Ver el panel con ${L.plural(r.filas.length, 'fila', 'filas')}` : 'Ver el panel') : h('p', {}, 'Ninguna fila sirve todavía. Corrige el archivo y vuelve a cargarlo.'),
      problemas.length > 0 && h('button', { type: 'button', class: 'boton segundo', onclick: () => { descargar(new Blob([L.aCSV([['hoja', 'fila', 'columna', 'valor', 'motivo'], ...problemas.map(([hj, n, p]) => [hj, n, p.columna, p.valor, p.motivo])])], { type: 'text/csv;charset=utf-8' }), 'filas-por-corregir.csv'); avisar('Descargamos la lista en CSV'); } }, icono('bajar'), 'Descargar lista por corregir')),
    ...(problemas.length ? [h('section', { id: 'rechazos', 'aria-labelledby': 'h-rechazos' }, h('h3', { id: 'h-rechazos', tabindex: -1 }, 'Qué hay que corregir'),
      h('p', { class: 'nota' }, `El número de fila es el mismo que ves en Excel.${malasMetas ? ` ${malasMetas === 1 ? 'Una está' : `${malasMetas} están`} en la hoja metas.` : ''}`),
      tabla('Filas rechazadas', [{ titulo: 'Fila', clase: 'r-fila' }, { titulo: 'Columna', clase: 'r-col' }, { titulo: 'Dice', clase: 'r-valor' }, { titulo: 'Motivo', clase: 'r-motivo' }],
        problemas.slice(desde, desde + POR_PAGINA).map(([hj, n, p]) => [`${L.miles(n)}${hj === 'metas' ? ' (metas)' : ''}`, p.columna, p.valor || 'Vacío', p.motivo]), 'rechazos'),
      paginas > 1 && h('nav', { class: 'paginas', 'aria-label': 'Páginas de errores' }, h('button', { type: 'button', id: 'r-antes', class: 'boton segundo', disabled: !v.pagina, onclick: () => ir(-1, '#r-antes') }, 'Anterior'), h('span', {}, `${L.miles(desde + 1)} a ${L.miles(Math.min(problemas.length, desde + POR_PAGINA))} de ${L.miles(problemas.length)}`), h('button', { type: 'button', id: 'r-despues', class: 'boton segundo', disabled: v.pagina >= paginas - 1, onclick: () => ir(1, '#r-despues') }, 'Siguiente')))] : [])].filter(Boolean));
}
function usarArchivo() {
  const { r, nombre } = estado.revision;
  estado.datos = L.preparar(r.filas, r.metas, HOY); estado.archivo = nombre; estado.revision = null;
  verTodasAlertas = productosAbiertos = false; productosVistos = POR_PAGINA; llenarOpciones();
  estado.filtros = filtrosValidos({}); mostrarFiltros();
  location.hash = '#panel';
}
function volverAlEjemplo() {
  usarEjemplo(); llenarOpciones(); estado.filtros = filtrosValidos(recuperar()); verTodasAlertas = productosAbiertos = false; productosVistos = POR_PAGINA;
  mostrarFiltros(); pintar(); enfocarTitulo(); avisar('Volvimos a los datos de ejemplo');
}
function reiniciar() {
  recorrido.salir(false); tarea?.cancelar();
  try { localStorage.removeItem(CLAVE); } catch { /* nada que borrar */ }
  usarEjemplo(); llenarOpciones(); abiertas.clear(); verTodasAlertas = productosAbiertos = false; productosVistos = POR_PAGINA; estado.revision = null;
  estado.filtros = filtrosValidos({}); mostrarFiltros();
  if (location.hash && location.hash !== '#panel') location.hash = '#panel'; else { pintar(); enfocarTitulo(); }
  scrollTo({ top: 0 }); avisar('Demo reiniciada');
}

/* ---------- Navegación ---------- */
function rutaActual() {
  const [vista, tipo, ...resto] = location.hash.slice(1).split('/');
  let clave = '';
  try { clave = decodeURIComponent(resto.join('/')); } catch { /* dirección mal escrita */ }
  return { vista: ['detalle', 'archivo'].includes(vista) ? vista : 'panel', tipo, clave };
}
const enfocarTitulo = () => $('main .vista:not([hidden]) h1')?.focus({ preventScroll: true });
function pintar() {
  const { vista, tipo, clave } = rutaActual();
  for (const v of ['panel', 'detalle', 'archivo']) $(`#v-${v}`).hidden = v !== vista;
  $('#franja').hidden = vista === 'archivo';
  $('#abrir-filtros').disabled = vista === 'archivo';
  for (const a of document.querySelectorAll('[data-ir]')) a.dataset.ir === vista ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  $('#pie-texto').textContent = estado.archivo ? 'Estás viendo tu archivo. Los datos propios de esta demostración son ficticios.' : 'Demostración con datos ficticios. Las personas, sucursales y ventas son inventadas.';
  ocultarGlobo();
  if (vista === 'panel') pintarPanel(); else if (vista === 'archivo') pintarArchivo(); else pintarDetalle(tipo, clave);
}
let alturaPanel = 0, ultimaRuta = rutaActual(), ultimoHash = location.hash;
addEventListener('scroll', () => { if (ultimaRuta.vista === 'panel' && rutaActual().vista === 'panel') alturaPanel = scrollY; }, { passive: true });
addEventListener('hashchange', () => {
  const antes = ultimaRuta, hashAntes = ultimoHash;
  ultimaRuta = rutaActual(); ultimoHash = location.hash;
  if (hoja.open) hoja.close();
  pintar();
  document.title = `${{ panel: 'Panel de indicadores', detalle: 'Detalle', archivo: 'Cargar archivo' }[ultimaRuta.vista]} · Demo de BrainCore`;
  const origen = ultimaRuta.vista === 'panel' && antes.vista === 'detalle' && [...document.querySelectorAll('#v-panel a')].find((a) => a.getAttribute('href') === hashAntes);
  if (origen) { scrollTo({ top: alturaPanel, behavior: 'instant' }); origen.focus({ preventScroll: true }); }
  else { scrollTo({ top: 0, behavior: 'instant' }); enfocarTitulo(); }
  if (ultimaRuta.vista === 'detalle' && ultimaRuta.tipo === 'alerta') recorrido.hecho('detalle');
});
$('#saltar').addEventListener('click', (e) => { e.preventDefault(); enfocarTitulo(); $('#contenido').scrollIntoView(); });
$('#ir-alertas').addEventListener('click', () => {
  const ir = () => { $('#alertas')?.scrollIntoView(); $('#h-alertas')?.focus({ preventScroll: true }); };
  if (rutaActual().vista === 'panel') ir(); else { location.hash = '#panel'; addEventListener('hashchange', () => setTimeout(ir), { once: true }); }
});
const menu = $('.menu');
document.addEventListener('click', (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { menu.open = false; $('summary', menu).focus(); } });
for (const b of document.querySelectorAll('[data-accion]')) b.addEventListener('click', () => { menu.open = false; ({ reiniciar, imprimir: () => print(), recorrido: () => recorrido.empezar() })[b.dataset.accion](); });

/* ---------- Impresión ---------- */
let imprimiendo = false;
addEventListener('beforeprint', () => { imprimiendo = true; $('.productos-detenidos')?.setAttribute('open', ''); ocultarGlobo(); dibujarMeses(700); });
addEventListener('afterprint', () => { $('.productos-detenidos')?.toggleAttribute('open', productosAbiertos); imprimiendo = false; dibujarMeses(); });

/* ---------- Recorrido guiado ---------- */
const recorrido = (() => {
  let paso = -1, previo = null, tarjeta = null;
  // Cambia de pantalla y sigue cuando ya está dibujada.
  const irA = (hash, fn = () => {}) => { if (location.hash === hash) return fn(); addEventListener('hashchange', () => setTimeout(fn), { once: true }); location.hash = hash; };
  const alertaPrincipal = () => L.agruparAlertas(L.alertas(estado.datos, filtrosValidos({})))[0];
  const pasos = [
    { id: 'alerta', titulo: 'Lo que hay que mirar, primero', texto: () => 'El panel compara las ventas con la meta y con los días anteriores. Este aviso apareció solo, y dice con cifras por qué.', blanco: '.lista-avisos > li', boton: 'Abrir el detalle', hacer: () => irA(ruta('alerta', alertaPrincipal().id)) },
    { id: 'detalle', hecho: 'detalle', titulo: 'Las ventas detrás del número', texto: () => 'Aquí están las filas exactas. Suman lo mismo que dice el aviso. También puedes ver las del período anterior y descargarlas.', blanco: '.cab-filas', boton: 'Filtrar por sucursal', hacer: () => { irA('#panel', () => { cambiarFiltros({ sucursal: alertaPrincipal().sucursal }); mostrar(2); }); } },
    { id: 'filtrar', hecho: 'filtrar', titulo: () => `Ahora ves solo ${estado.filtros.sucursal}`, texto: () => 'Un filtro cambia todo a la vez: los números, los avisos y los gráficos.', blanco: () => (celular.matches ? '.resumen .principal' : '#filtros label:has(#f-sucursal)'), boton: 'Cargar un archivo', hacer: () => { irA('#archivo', () => mostrar(3)); } },
    { id: 'archivo', titulo: 'Los Excel reales traen errores', texto: () => 'Vamos a cargar uno con fechas que no existen, montos escritos con letras y celdas vacías.', blanco: '#probar-errores', boton: 'Cargar el archivo con errores', hacer: probarErrores },
    { id: 'rechazos', hecho: 'cargar', titulo: 'Nada se pierde en silencio', texto: () => 'Las filas buenas se usan. Las malas quedan en esta lista, con su número de fila y el motivo.', blanco: '#rechazos', boton: 'Terminar', hacer: () => salir() },
  ];
  const valor = (v) => (typeof v === 'function' ? v() : v);
  function limpiar() { document.querySelectorAll('.senalado').forEach((e) => e.classList.remove('senalado')); }
  function mostrar(n) {
    paso = n; limpiar();
    if (hoja.open) hoja.close();
    const p = pasos[n];
    tarjeta ??= document.body.appendChild(h('section', { class: 'recorrido no-imprimir', 'aria-label': 'Recorrido guiado' }));
    document.body.classList.add('en-recorrido');
    const accion = h('button', { type: 'button', class: 'boton', onclick: async () => { accion.disabled = true; await p.hacer(); accion.disabled = false; } }, p.boton);
    tarjeta.replaceChildren(h('p', { class: 'cuenta' }, `Paso ${n + 1} de ${pasos.length}`), h('h2', { tabindex: -1 }, valor(p.titulo)), h('p', {}, valor(p.texto)), h('div', { class: 'pie-tarjeta' }, accion, n < pasos.length - 1 && h('button', { type: 'button', class: 'texto', onclick: () => salir() }, 'Salir')));
    const e = $(valor(p.blanco));
    e?.classList.add('senalado'); e?.scrollIntoView({ block: celular.matches || e.offsetHeight > innerHeight * 0.6 ? 'start' : 'center', behavior: 'instant' });
    $('h2', tarjeta).focus({ preventScroll: true });
  }
  function empezar() {
    if (paso >= 0) return mostrar(paso);
    previo = { datos: estado.datos, archivo: estado.archivo, filtros: { ...estado.filtros } };
    usarEjemplo(); llenarOpciones(); verTodasAlertas = productosAbiertos = false; productosVistos = POR_PAGINA; estado.revision = null;
    estado.filtros = filtrosValidos({}); mostrarFiltros();
    const listo = () => { pintar(); mostrar(0); };
    if (rutaActual().vista === 'panel') listo(); else irA('#panel', listo);
  }
  // Al salir, vuelve a los datos y filtros que tenías antes.
  function salir(volver = true) {
    if (paso < 0) return;
    const terminado = paso === pasos.length - 1;
    paso = -1; limpiar(); tarjeta?.remove(); tarjeta = null; document.body.classList.remove('en-recorrido');
    if (!volver) return;
    tarea?.cancelar(); estado.revision = null;
    Object.assign(estado, previo); llenarOpciones(); guardar(); mostrarFiltros();
    if (rutaActual().vista === 'panel') { pintar(); scrollTo({ top: 0 }); enfocarTitulo(); } else irA('#panel');
    avisar(terminado ? 'Recorrido completo. Ahora prueba con tu propio archivo' : 'Saliste del recorrido');
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && paso >= 0 && !hoja.open) salir(); });
  // Si la persona hace el paso por su cuenta, el recorrido avanza igual.
  function hecho(que) { const n = pasos.findIndex((p) => p.hecho === que); if (paso >= 0 && n === paso + 1) setTimeout(() => { if (paso === n - 1) mostrar(n); }); }
  return { empezar, salir, hecho, activo: () => paso >= 0 };
})();

/* ---------- Inicio ---------- */
usarEjemplo(); llenarOpciones();
estado.filtros = filtrosValidos(recuperar());
mostrarFiltros(); pintar();
