// Reglas y cálculos del panel. Este archivo no toca la pantalla.
// Las fechas se manejan como texto "aaaa-mm-dd", así ninguna zona horaria las corre de día.

export const LIMITE_BYTES = 5 * 1024 * 1024;
export const LIMITE_FILAS = 20000;
export const META_MINIMA = 80;      // % de la meta bajo el cual se avisa
export const CAIDA_MAXIMA = 20;     // % de baja desde el cual se avisa
export const DIAS_PRODUCTO = 30;    // días sin ventas para avisar
export const DIAS_TOLERANCIA = 3;   // días sin datos que se aceptan en un borde de mes
export const OBLIGATORIAS = ['fecha', 'sucursal', 'vendedor', 'producto', 'cantidad', 'total'];
export const COLUMNAS = [...OBLIGATORIAS, 'costo'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export class ErrorDeArchivo extends Error {
  constructor(titulo, texto, columnas) { super(texto); this.titulo = titulo; this.columnas = columnas; }
}

/* ---------- Fechas ---------- */
const DIA = 86400000;
const dos = (n) => String(n).padStart(2, '0');
const aMs = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const deMs = (ms) => new Date(ms).toISOString().slice(0, 10);
export const sumarDias = (iso, n) => deMs(aMs(iso) + n * DIA);
export const diasEntre = (a, b) => Math.round((aMs(b) - aMs(a)) / DIA) + 1; // incluye ambos extremos
export const mesDe = (iso) => iso.slice(0, 7);
export const finDeMes = (mes) => deMs(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0));
export function sumarMeses(mes, n) {
  const t = +mes.slice(0, 4) * 12 + +mes.slice(5, 7) - 1 + n;
  return `${Math.floor(t / 12)}-${dos((t % 12) + 1)}`;
}
export const hoyLocal = (d = new Date()) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const fechaCorta = (iso) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;
export const nombreMes = (mes) => `${MESES[+mes.slice(5, 7) - 1]} de ${mes.slice(0, 4)}`;
export const mesCorto = (mes) => MESES[+mes.slice(5, 7) - 1].slice(0, 3);

export function nombrePeriodo(desde, hasta) {
  if (mesDe(desde) === mesDe(hasta) && desde.endsWith('-01') && hasta === finDeMes(mesDe(hasta))) return nombreMes(mesDe(desde));
  return desde === hasta ? fechaCorta(desde) : `${fechaCorta(desde)} al ${fechaCorta(hasta)}`;
}

/* ---------- Números para mostrar ---------- */
export const miles = (n) => (n < 0 ? '-' : '') + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const pesos = (n) => (n < 0 ? '-' : '') + '$' + miles(Math.abs(n));
export function porcentaje(x, limite) {
  if (x === null || x === undefined || !Number.isFinite(x)) return 'Sin datos';
  const v = x * 100;
  let dec = 1;
  // Si redondear haría parecer que alcanzó el límite, muestra más decimales.
  while (limite !== undefined && v !== limite && Number(v.toFixed(dec)) === limite && dec < 6) dec++;
  return v.toFixed(dec).replace(/\.0$/, '').replace(/^-0$/, '0').replace('.', ',') + '%';
}
const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const plural = (n, uno, varios) => `${miles(n)} ${n === 1 ? uno : varios}`;

/* ---------- Lectura de celdas ---------- */
export const normalizar = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s\u00a0\ufeff]+/g, ' ').trim().toLowerCase();

// Deja cada celda de Excel como texto, número, Date, null o { error }.
export function valorSimple(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'object' || v instanceof Date) return v;
  if (v.error) return { error: String(v.error) };
  if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('');
  if ('formula' in v || 'sharedFormula' in v) return v.result === undefined ? { error: 'fórmula sin calcular' } : valorSimple(v.result);
  if ('text' in v) return valorSimple(v.text);
  return String(v);
}
export function comoTexto(v) {
  const s = valorSimple(v);
  if (s === null) return '';
  if (s instanceof Date) return Number.isNaN(+s) ? '' : fechaCorta(deMs(+s));
  if (typeof s === 'object') return s.error;
  if (typeof s === 'number') return String(s).replace('.', ',');
  return String(s).replace(/[\s\u00a0]+/g, ' ').trim();
}

const bien = (valor) => ({ valor });
const mal = (motivo) => ({ motivo });
const errorDeCelda = (s) => s !== null && typeof s === 'object' && !(s instanceof Date) && 'error' in s;

function fechaValida(a, m, d) {
  if (a < 1900 || a > 2100 || m < 1 || m > 12 || d < 1 || d > +finDeMes(`${a}-${dos(m)}`).slice(8)) return null;
  return `${a}-${dos(m)}-${dos(d)}`;
}
export function leerFecha(v) {
  const s = valorSimple(v);
  if (s === null || (typeof s === 'string' && !s.trim())) return mal('Falta la fecha');
  if (errorDeCelda(s)) return mal('La celda de fecha tiene un error de Excel');
  if (s instanceof Date) {
    if (Number.isNaN(+s)) return mal('La fecha no existe');
    const f = fechaValida(s.getUTCFullYear(), s.getUTCMonth() + 1, s.getUTCDate());
    return f ? bien(f) : mal('La fecha no existe');
  }
  if (typeof s === 'number') return mal('Hay un número en vez de una fecha. Dale formato de fecha en Excel');
  const t = String(s).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ]\d{1,2}:\d{2}.*)?$/.exec(t);
  let partes = m && [+m[1], +m[2], +m[3]];
  if (!m && (m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?: \d{1,2}:\d{2}.*)?$/.exec(t))) partes = [+m[3], +m[2], +m[1]];
  if (!partes) return mal('La fecha no se entiende. Usa dd-mm-aaaa');
  const f = fechaValida(...partes);
  return f ? bien(f) : mal('Esa fecha no existe en el calendario');
}

// En Chile el punto separa miles y la coma separa decimales.
export function leerEntero(v, nombre, minimo) {
  const s = valorSimple(v);
  if (s === null || (typeof s === 'string' && !s.trim())) return mal(`Falta ${nombre}`);
  if (errorDeCelda(s)) return mal(`La celda de ${nombre} tiene un error de Excel`);
  let n;
  if (typeof s === 'number') n = s;
  else if (typeof s === 'string') {
    const t = s.replace(/[\s\u00a0$]/g, '');
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) n = Number(t.replace(/\./g, '').replace(',', '.'));
    else if (/^-?\d+(,\d+)?$/.test(t)) n = Number(t.replace(',', '.'));
    else if (/^-?\d+\.\d{1,2}$/.test(t)) n = Number(t);
    else return mal('No es un número');
  } else return mal('No es un número');
  if (Math.abs(n - Math.round(n)) < 1e-6) n = Math.round(n);
  if (!Number.isInteger(n)) return mal('Tiene decimales. Debe ser un número entero');
  if (!Number.isSafeInteger(n) || Math.abs(n) > 1e12) return mal('Es un número demasiado grande');
  if (n < minimo) return mal(minimo === 1 ? 'Debe ser mayor que cero' : 'No puede ser negativo');
  return bien(n + 0);
}
function leerMes(v) {
  const s = valorSimple(v);
  if (s instanceof Date) { const f = leerFecha(s); return f.valor ? bien(mesDe(f.valor)) : f; }
  const m = /^(\d{4})-(\d{1,2})$/.exec(comoTexto(s));
  return m && fechaValida(+m[1], +m[2], 1) ? bien(`${m[1]}-${dos(+m[2])}`) : mal('El mes no se entiende. Usa aaaa-mm');
}

/* ---------- CSV ---------- */
export function decodificar(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); } // Excel en español suele guardar así
}
function detectarSeparador(texto) {
  const cuenta = { ';': 0, ',': 0, '\t': 0 };
  let comillas = false, hayAlgo = false;
  for (const c of texto) {
    if (c === '"') comillas = !comillas;
    else if (!comillas && (c === '\n' || c === '\r')) { if (hayAlgo) break; }
    else { if (!comillas && c in cuenta) cuenta[c]++; if (c.trim()) hayAlgo = true; }
  }
  return Object.entries(cuenta).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}
// Devuelve [{ n: número de fila, celdas }], igual que la lectura de Excel.
export function parsearCSV(texto) {
  let t = texto.replace(/^\ufeff/, '');
  let sep = null, base = 0;
  const pista = /^"?sep=(.)"?\r?\n/i.exec(t); // primera línea que agregan algunos programas
  if (pista) { sep = pista[1]; t = t.slice(pista[0].length); base = 1; }
  sep ??= detectarSeparador(t);
  const filas = [];
  let celdas = [], actual = '', comillas = false, n = base;
  const cerrar = () => {
    celdas.push(actual); actual = ''; n++;
    if (celdas.some((c) => c.trim())) filas.push({ n, celdas });
    celdas = [];
  };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c !== '"') actual += c;
      else if (t[i + 1] === '"') { actual += '"'; i++; }
      else comillas = false;
    } else if (c === '"' && !actual.trim()) { comillas = true; actual = ''; }
    else if (c === sep) { celdas.push(actual); actual = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; cerrar(); }
    else actual += c;
  }
  if (comillas) throw new ErrorDeArchivo('El CSV tiene unas comillas sin cerrar', 'Ábrelo en Excel, guárdalo de nuevo y vuelve a intentarlo.');
  if (actual || celdas.length) cerrar();
  return filas;
}

// Un texto que empieza con estos signos podría ejecutarse como fórmula al abrirlo en Excel.
export const neutralizar = (t) => (/^\s*[=+\-@]/.test(t) || /^[\t\r\n]/.test(t) ? `'${t}` : t);
export function aCSV(tabla) {
  const celda = (v) => {
    if (typeof v === 'number') return String(v);
    const t = neutralizar(v === null || v === undefined ? '' : String(v));
    return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return '\ufeff' + tabla.map((f) => f.map(celda).join(';')).join('\r\n') + '\r\n';
}
export const filasACSV = (filas) => aCSV([COLUMNAS, ...filas.map((f) => [fechaCorta(f.fecha), f.sucursal, f.vendedor, f.producto, f.cantidad, f.total, f.costo])]);

/* ---------- Validación ---------- */
const conContenido = (tabla) => tabla.filter((f) => f.celdas.some((c) => comoTexto(c) !== ''));

function encabezado(fila, necesarias, todas) {
  const nombres = fila.celdas.map((c) => normalizar(comoTexto(c)));
  const faltan = necesarias.filter((c) => !nombres.includes(c));
  if (faltan.length) {
    const encontradas = fila.celdas.map(comoTexto).filter(Boolean).slice(0, 12);
    throw new ErrorDeArchivo(faltan.length === 1 ? `Falta la columna "${faltan[0]}"` : `Faltan ${faltan.length} columnas`,
      'La primera fila debe traer los nombres de las columnas. Puedes tenerlas en cualquier orden.', { faltan, encontradas });
  }
  const repetida = todas.find((c) => nombres.indexOf(c) !== nombres.lastIndexOf(c));
  if (repetida) throw new ErrorDeArchivo(`La columna "${repetida}" está repetida`, 'Deja solo una, para saber cuál usar.');
  return Object.fromEntries(todas.map((c) => [c, nombres.indexOf(c)]));
}

export function revisar(tablaVentas, tablaMetas, hoy) {
  const llenas = conContenido(tablaVentas);
  if (!llenas.length) throw new ErrorDeArchivo('El archivo está vacío', 'No trae ninguna fila. Revisa que las ventas estén en la primera hoja.');
  const pos = encabezado(llenas[0], OBLIGATORIAS, COLUMNAS);
  const cuerpo = llenas.slice(1);
  if (!cuerpo.length) throw new ErrorDeArchivo('El archivo solo trae los títulos', 'Agrega al menos una venta debajo de los nombres de las columnas.');
  if (cuerpo.length > LIMITE_FILAS) throw new ErrorDeArchivo('El archivo trae demasiadas filas', `Tiene ${miles(cuerpo.length)} filas y esta demostración acepta hasta ${miles(LIMITE_FILAS)}. Prueba con menos meses.`);

  // "centro", "CENTRO" y "Centro" son la misma sucursal: se usa la primera forma escrita.
  const nombres = { sucursal: new Map(), vendedor: new Map(), producto: new Map() };
  const variantes = new Set();
  const canonico = (col, texto) => {
    const clave = normalizar(texto), mapa = nombres[col];
    if (!mapa.has(clave)) mapa.set(clave, texto);
    else if (mapa.get(clave) !== texto) variantes.add(`${col}|${texto}`);
    return mapa.get(clave);
  };

  const filas = [], rechazadas = [];
  let futuras = 0;
  for (const { n, celdas } of cuerpo) {
    const de = (c) => (pos[c] < 0 ? null : celdas[pos[c]]);
    const leido = { fecha: leerFecha(de('fecha')) };
    for (const c of ['sucursal', 'vendedor', 'producto']) {
      const s = valorSimple(de(c)), t = comoTexto(s);
      const nombre = c === 'sucursal' ? 'la sucursal' : `el ${c}`;
      leido[c] = !t ? mal(`Falta ${nombre}`) : errorDeCelda(s) ? mal(`La celda de ${c} tiene un error de Excel`) : bien(t);
    }
    leido.cantidad = leerEntero(de('cantidad'), 'la cantidad', 1);
    leido.total = leerEntero(de('total'), 'el total', 0);
    leido.costo = comoTexto(de('costo')) === '' ? bien(null) : leerEntero(de('costo'), 'el costo', 0);
    const problemas = COLUMNAS.filter((c) => leido[c].motivo).map((c) => ({ columna: c, valor: comoTexto(de(c)).slice(0, 60), motivo: leido[c].motivo }));
    if (problemas.length) { rechazadas.push({ hoja: 'ventas', n, problemas }); continue; }
    const f = { n };
    for (const c of COLUMNAS) f[c] = c in nombres ? canonico(c, leido[c].valor) : leido[c].valor;
    if (f.fecha > hoy) futuras++;
    filas.push(f);
  }

  const metas = [];
  let metasLeidas = 0, avisoMetas = null;
  const llenasMetas = tablaMetas ? conContenido(tablaMetas) : [];
  if (llenasMetas.length) {
    try {
      const p = encabezado(llenasMetas[0], ['mes', 'sucursal', 'meta'], ['mes', 'sucursal', 'meta']);
      const vistas = new Set();
      for (const { n, celdas } of llenasMetas.slice(1)) {
        metasLeidas++;
        const mes = leerMes(celdas[p.mes]), meta = leerEntero(celdas[p.meta], 'la meta', 0), texto = comoTexto(celdas[p.sucursal]);
        const sucursal = nombres.sucursal.get(normalizar(texto));
        const clave = `${mes.valor}|${sucursal}`;
        const problemas = [];
        if (mes.motivo) problemas.push({ columna: 'mes', valor: comoTexto(celdas[p.mes]), motivo: mes.motivo });
        if (!sucursal) problemas.push({ columna: 'sucursal', valor: texto, motivo: texto ? 'Esa sucursal no tiene ventas en el archivo' : 'Falta la sucursal' });
        if (meta.motivo) problemas.push({ columna: 'meta', valor: comoTexto(celdas[p.meta]), motivo: meta.motivo });
        if (!problemas.length && vistas.has(clave)) problemas.push({ columna: 'mes', valor: mes.valor, motivo: 'Ya había una meta para ese mes y sucursal' });
        if (problemas.length) { rechazadas.push({ hoja: 'metas', n, problemas }); continue; }
        vistas.add(clave);
        metas.push({ mes: mes.valor, sucursal, meta: meta.valor });
      }
    } catch (e) {
      if (!(e instanceof ErrorDeArchivo)) throw e;
      avisoMetas = `No usamos la hoja de metas: ${e.titulo.charAt(0).toLowerCase()}${e.titulo.slice(1)}.`;
    }
  }

  const avisos = [];
  if (variantes.size) avisos.push(`Unimos ${plural(variantes.size, 'nombre escrito', 'nombres escritos')} de otra forma, como mayúsculas o tildes distintas.`);
  if (futuras) avisos.push(`${plural(futuras, 'fila tiene', 'filas tienen')} fecha posterior a hoy. Las incluimos, pero conviene revisarlas.`);
  if (pos.costo < 0) avisos.push('No trae la columna "costo", así que el margen aparecerá como "Sin datos".');
  if (avisoMetas) avisos.push(avisoMetas);
  else if (!metas.length) avisos.push('No trae metas, así que el cumplimiento aparecerá como "Sin datos".');
  return { leidas: cuerpo.length, filas, metasLeidas, metas, rechazadas, avisos };
}

/* ---------- Datos listos para consultar ---------- */
const sumar = (filas, campo) => filas.reduce((s, f) => s + f[campo], 0);

export function preparar(filas, metas, hoy) {
  let min = filas[0].fecha, max = min;
  for (const { fecha } of filas) { if (fecha < min) min = fecha; if (fecha > max) max = fecha; }
  const unicos = (c) => [...new Set(filas.map((f) => f[c]))].sort((a, b) => a.localeCompare(b, 'es'));
  // El último mes se considera cerrado si el archivo llega a su último día, o si ya
  // terminó en el calendario y faltan como máximo 3 días de datos (por ejemplo, un domingo).
  const cierre = finDeMes(mesDe(max));
  const cerrado = max === cierre || (cierre < hoy && diasEntre(max, cierre) - 1 <= DIAS_TOLERANCIA);
  const inicio = `${mesDe(min)}-01`, fin = cerrado ? cierre : max;
  let ultimoCerrado = cerrado ? mesDe(max) : sumarMeses(mesDe(max), -1);
  if (ultimoCerrado < mesDe(min)) ultimoCerrado = null;
  return { filas, metas, min, max, inicio, fin, ultimoCerrado, sucursales: unicos('sucursal'), vendedores: unicos('vendedor'), productos: unicos('producto') };
}

export function periodoDe(datos, preset) {
  const u = datos.ultimoCerrado;
  if (preset === 'mes' && u) return { desde: `${u}-01`, hasta: finDeMes(u) };
  if (preset === 'trimestre' && u) {
    const m = sumarMeses(u, -2);
    return { desde: m < mesDe(datos.min) ? datos.inicio : `${m}-01`, hasta: finDeMes(u) };
  }
  return { desde: datos.inicio, hasta: datos.fin };
}
export function periodoAnterior({ desde, hasta }) {
  const n = diasEntre(desde, hasta);
  return { desde: sumarDias(desde, -n), hasta: sumarDias(desde, -1) };
}

// Índice por sucursal, para no recorrer todo el archivo una vez por cada sucursal.
const indices = new WeakMap();
function deSucursal(lista, sucursal) {
  if (!sucursal) return lista;
  let m = indices.get(lista);
  if (!m) { m = new Map(); for (const x of lista) m.has(x.sucursal) ? m.get(x.sucursal).push(x) : m.set(x.sucursal, [x]); indices.set(lista, m); }
  return m.get(sucursal) ?? [];
}
const porDimension = (f) => (r) => (!f.vendedor || r.vendedor === f.vendedor) && (!f.producto || r.producto === f.producto);
const enFechas = (p) => (r) => r.fecha >= p.desde && r.fecha <= p.hasta;
export const filtrar = (datos, f, periodo = f) => deSucursal(datos.filas, f.sucursal).filter(porDimension(f)).filter(enFechas(periodo));

const dividir = (a, b) => (b > 0 ? a / b : null);

// Meses completos dentro del período que tienen meta, por sucursal.
function paresConMeta(datos, f) {
  if (f.vendedor || f.producto) return [];
  const pares = deSucursal(datos.metas, f.sucursal)
    .filter((m) => `${m.mes}-01` >= f.desde && finDeMes(m.mes) <= f.hasta && finDeMes(m.mes) <= datos.fin && `${m.mes}-01` >= datos.inicio)
    .map((m) => ({ ...m, ventas: 0, cantidad: 0 }));
  const indice = new Map(pares.map((p) => [`${p.mes}|${p.sucursal}`, p]));
  if (pares.length) for (const r of deSucursal(datos.filas, f.sucursal)) {
    const p = indice.get(`${mesDe(r.fecha)}|${r.sucursal}`);
    if (p) { p.ventas += r.total; p.cantidad++; }
  }
  return pares;
}

function compararAnterior(datos, f, ventas) {
  const anterior = periodoAnterior(f);
  const faltan = anterior.desde < datos.min ? diasEntre(anterior.desde, datos.min) - 1 : 0;
  const ventasAnterior = sumar(filtrar(datos, f, anterior), 'total');
  let variacion = null, motivo = null;
  if (faltan > DIAS_TOLERANCIA) motivo = 'El archivo no trae el período anterior completo';
  else if (ventasAnterior <= 0) motivo = 'No hubo ventas en el período anterior';
  else {
    variacion = (ventas - ventasAnterior) / ventasAnterior;
    if (faltan) motivo = `Al período anterior le ${faltan === 1 ? 'falta 1 día' : `faltan ${faltan} días`} de datos`;
  }
  return { anterior, ventasAnterior, variacion, motivoVariacion: motivo };
}

export function indicadores(datos, f) {
  const filas = filtrar(datos, f);
  const ventas = sumar(filas, 'total');
  const conCosto = filas.filter((r) => r.costo !== null);
  const totalConCosto = sumar(conCosto, 'total'), costo = sumar(conCosto, 'costo');
  const pares = paresConMeta(datos, f);
  const metaTotal = sumar(pares, 'meta'), ventasConMeta = sumar(pares, 'ventas');
  let motivoCumplimiento = null;
  if (f.vendedor || f.producto) motivoCumplimiento = 'La meta es por sucursal. Quita el filtro de vendedor o producto para verla';
  else if (!datos.metas.length) motivoCumplimiento = 'El archivo no trae metas';
  else if (!(metaTotal > 0)) motivoCumplimiento = 'No hay una meta para un mes completo de este período';
  return {
    filas, ventas, cantidad: filas.length, promedio: dividir(ventas, filas.length),
    margen: totalConCosto > 0 ? (totalConCosto - costo) / totalConCosto : null, conCosto: conCosto.length, totalConCosto, costo,
    cumplimiento: dividir(ventasConMeta, metaTotal), metaTotal, ventasConMeta, pares, motivoCumplimiento,
    ...compararAnterior(datos, f, ventas),
  };
}

function agrupar(filas, campo) {
  const g = new Map();
  for (const r of filas) {
    const k = campo === 'mes' ? mesDe(r.fecha) : r[campo];
    const a = g.get(k) ?? { nombre: k, ventas: 0, cantidad: 0, unidades: 0 };
    a.ventas += r.total; a.cantidad++; a.unidades += r.cantidad;
    g.set(k, a);
  }
  return g;
}
const mayorPrimero = (a, b) => b.ventas - a.ventas || a.nombre.localeCompare(b.nombre, 'es');

export function porSucursal(datos, f) {
  return datos.sucursales.filter((s) => !f.sucursal || s === f.sucursal).map((s) => {
    const i = indicadores(datos, { ...f, sucursal: s });
    return { nombre: s, ventas: i.ventas, cantidad: i.cantidad, meta: i.metaTotal || null, ventasConMeta: i.ventasConMeta, cumplimiento: i.cumplimiento, variacion: i.variacion, ventasAnterior: i.ventasAnterior };
  }).filter((s) => s.cantidad || s.ventasAnterior || s.meta).sort(mayorPrimero);
}
export const porProducto = (datos, f) => [...agrupar(filtrar(datos, f), 'producto').values()].sort(mayorPrimero);

// Todos los meses del archivo. "dentro" es la parte que cae en el período elegido.
export function porMes(datos, f) {
  const filas = deSucursal(datos.filas, f.sucursal).filter(porDimension(f));
  const todo = agrupar(filas, 'mes'), dentro = agrupar(filas.filter(enFechas(f)), 'mes');
  const metas = new Map();
  if (!f.vendedor && !f.producto) for (const m of datos.metas) if (!f.sucursal || m.sucursal === f.sucursal) metas.set(m.mes, (metas.get(m.mes) ?? 0) + m.meta);
  const salida = [];
  for (let m = mesDe(datos.min); m <= mesDe(datos.max); m = sumarMeses(m, 1)) {
    salida.push({ mes: m, ventas: todo.get(m)?.ventas ?? 0, cantidad: todo.get(m)?.cantidad ?? 0, dentro: dentro.get(m)?.ventas ?? 0, elegido: `${m}-01` <= f.hasta && finDeMes(m) >= f.desde, meta: metas.get(m) || null });
  }
  return salida;
}

/* ---------- Alertas ---------- */
const VENTANA = (datos) => {
  const reciente = { desde: sumarDias(datos.max, 1 - DIAS_PRODUCTO), hasta: datos.max };
  return { reciente, previa: periodoAnterior(reciente) };
};
export function alertas(datos, f) {
  const lista = [];
  const conFiltro = f.vendedor || f.producto ? ' con estos filtros' : '';

  // Caída de 20% o más, en el total y en cada sucursal
  const cayo = (i) => i.variacion !== null && (i.ventasAnterior - i.ventas) * 100 >= i.ventasAnterior * CAIDA_MAXIMA;
  const caida = (i, nombre) => {
    const dias = diasEntre(i.anterior.desde, i.anterior.hasta);
    lista.push({
      id: `caida|${nombre ?? ''}`, tipo: 'caida', peso: i.ventasAnterior - i.ventas, sucursal: nombre, ventas: i.ventas, antes: i.ventasAnterior, baja: porcentaje(-i.variacion), dias, desde: f.desde, hasta: f.hasta,
      titulo: `${nombre ? `${nombre} bajó` : 'Las ventas bajaron'} ${porcentaje(-i.variacion)}${conFiltro}`,
      texto: `${nombre ? 'Vendió' : 'Se vendieron'} ${pesos(i.ventas)}. En los ${dias} días anteriores ${nombre ? 'había' : 'se habían'} vendido ${pesos(i.ventasAnterior)}: son ${pesos(i.ventasAnterior - i.ventas)} menos.`,
      regla: `Avisamos cuando la baja es de ${CAIDA_MAXIMA}% o más.`,
    });
  };
  const general = indicadores(datos, f);
  if (cayo(general)) caida(general, f.sucursal || (datos.sucursales.length === 1 ? datos.sucursales[0] : null));
  if (!f.sucursal && datos.sucursales.length > 1) for (const s of datos.sucursales) {
    const i = indicadores(datos, { ...f, sucursal: s });
    if (cayo(i)) caida(i, s);
  }

  // Meta bajo 80% en un mes cerrado
  for (const p of general.pares) if (p.meta > 0 && p.ventas * 100 < p.meta * META_MINIMA) lista.push({
    id: `meta|${p.mes}|${p.sucursal}`, tipo: 'meta', peso: p.meta - p.ventas, sucursal: p.sucursal, mes: p.mes, ventas: p.ventas, meta: p.meta,
    titulo: `${p.sucursal} llegó al ${porcentaje(p.ventas / p.meta, META_MINIMA)} de su meta en ${MESES[+p.mes.slice(5) - 1]}`,
    texto: `Vendió ${pesos(p.ventas)} de una meta de ${pesos(p.meta)}. Le faltaron ${pesos(p.meta - p.ventas)}.`,
    regla: `Avisamos cuando un mes cerrado queda bajo ${META_MINIMA}%.`,
  });

  // Productos que dejaron de venderse. Solo si el período llega al final del archivo.
  if (f.hasta >= datos.max && f.desde <= datos.max) {
    const { reciente, previa } = VENTANA(datos);
    const ahora = agrupar(filtrar(datos, f, reciente), 'producto');
    for (const [producto, a] of agrupar(filtrar(datos, f, previa), 'producto')) if (!ahora.has(producto)) lista.push({
      id: `producto|${producto}`, tipo: 'producto', peso: a.ventas, producto, cantidad: a.cantidad, desde: previa.desde, hasta: previa.hasta,
      titulo: `${producto}: ${DIAS_PRODUCTO} días sin ventas`,
      texto: `Entre el ${fechaCorta(previa.desde)} y el ${fechaCorta(previa.hasta)} tuvo ${plural(a.cantidad, 'venta', 'ventas')} por ${pesos(a.ventas)}. Desde entonces, ninguna.`,
      regla: `Avisamos si no se vende en los últimos ${DIAS_PRODUCTO} días del archivo y sí se vendió en los ${DIAS_PRODUCTO} anteriores.`,
    });
  }
  const orden = { meta: 0, caida: 1, producto: 2 };
  return lista.sort((a, b) => (b.id === 'caida|') - (a.id === 'caida|') || orden[a.tipo] - orden[b.tipo] || (b.mes ?? '').localeCompare(a.mes ?? '') || b.peso - a.peso);
}

// Junta avisos que hablan de lo mismo, sin cambiar las reglas de arriba:
// - meta y caída de una misma sucursal quedan en uno, con ambas cifras;
// - dos o más productos sin ventas quedan en uno, ordenados por lo que vendían antes.
export function agruparAlertas(lista) {
  const salida = [], usadas = new Set();
  const productos = lista.filter((a) => a.tipo === 'producto');
  for (const a of lista) {
    if (usadas.has(a.id) || (a.tipo === 'producto' && productos.length > 1)) continue;
    // Si hay varios meses bajo la meta, la caída se une al más reciente, que viene primero.
    const c = a.tipo === 'meta' && lista.find((x) => x.tipo === 'caida' && x.sucursal === a.sucursal && !usadas.has(x.id));
    if (!c) { salida.push(a); continue; }
    usadas.add(c.id);
    const mismo = c.desde === `${a.mes}-01` && c.hasta === finDeMes(a.mes);
    const logro = `llegó al ${porcentaje(a.ventas / a.meta, META_MINIMA)} de su meta en ${MESES[+a.mes.slice(5) - 1]}`;
    salida.push({
      id: `junta|${a.mes}|${a.sucursal}`, tipo: 'junta', sucursal: a.sucursal, mes: a.mes, meta: a, caida: c, mismo,
      titulo: mismo ? `${a.sucursal} ${logro} y bajó ${c.baja}` : `${a.sucursal} ${logro} y bajó ${c.baja} en el período`,
      texto: `${mismo ? 'Vendió' : `En ${MESES[+a.mes.slice(5) - 1]} vendió`} ${pesos(a.ventas)} de una meta de ${pesos(a.meta)}: le faltaron ${pesos(a.meta - a.ventas)}. ${mismo ? '' : `En todo el período vendió ${pesos(c.ventas)}. `}En los ${c.dias} días anteriores había vendido ${pesos(c.antes)}: son ${pesos(c.antes - c.ventas)} menos.`,
      regla: `Avisamos bajo ${META_MINIMA}% de la meta o con una baja de ${CAIDA_MAXIMA}% o más.`,
    });
  }
  if (productos.length > 1) {
    const [p] = productos, nombres = productos.slice(0, 3).map((x) => x.producto);
    salida.push({
      id: 'productos', tipo: 'productos', productos,
      titulo: `${miles(productos.length)} productos sin ventas en ${DIAS_PRODUCTO} días`,
      texto: `Entre el ${fechaCorta(p.desde)} y el ${fechaCorta(p.hasta)} sumaron ${plural(productos.reduce((s, x) => s + x.cantidad, 0), 'venta', 'ventas')} por ${pesos(productos.reduce((s, x) => s + x.peso, 0))}. Desde entonces, ninguna. ${productos.length > 3 ? `Los que más vendían: ${nombres[0]}, ${nombres[1]} y ${nombres[2]}.` : ''}`.trim(),
      regla: p.regla,
    });
  }
  return salida;
}

/* ---------- Frase de resumen ---------- */
export function resumen(datos, f, i = indicadores(datos, f)) {
  if (!i.cantidad) return { tono: 'neutro', titulo: 'No hay ventas con estos filtros', causa: 'Prueba con otras fechas o quita algún filtro.' };
  if (i.variacion === null) return { tono: 'neutro', titulo: `Vendiste ${pesos(i.ventas)}`, causa: `${i.motivoVariacion}, así que no hay con qué comparar.` };
  const v = i.variacion;
  const tono = v <= -0.01 ? 'baja' : v >= 0.01 ? 'alza' : 'neutro';
  const dias = diasEntre(i.anterior.desde, i.anterior.hasta);
  const contra = dias === 1 ? 'que el día anterior' : `que en los ${miles(dias)} días anteriores`;
  const titulo = tono === 'neutro' ? `Vendiste casi lo mismo ${contra}` : `Vendiste ${porcentaje(Math.abs(v))} ${v < 0 ? 'menos' : 'más'} ${contra}`;
  const campo = f.sucursal || datos.sucursales.length < 2 ? 'producto' : 'sucursal';
  if (campo === 'producto' && f.producto) return { tono, titulo, causa: '' };
  const antes = agrupar(filtrar(datos, f, i.anterior), campo), ahora = agrupar(i.filas, campo);
  const cambios = [...new Set([...antes.keys(), ...ahora.keys()])].map((nombre) => ({ nombre, cambio: (ahora.get(nombre)?.ventas ?? 0) - (antes.get(nombre)?.ventas ?? 0) })).sort((a, b) => a.cambio - b.cambio);
  const peor = cambios[0], mejor = cambios.at(-1);
  const baja = peor?.cambio < 0 ? `${peor.nombre} vendió ${pesos(-peor.cambio)} menos` : '';
  const alza = mejor?.cambio > 0 ? `${mejor.nombre}, ${pesos(mejor.cambio)} más` : '';
  const alzaSola = mejor?.cambio > 0 ? `${mejor.nombre} vendió ${pesos(mejor.cambio)} más` : '';
  const bajaCorta = peor?.cambio < 0 ? `${peor.nombre}, ${pesos(-peor.cambio)} menos` : '';
  let causa = '';
  if (tono === 'alza') causa = alzaSola && `El mayor aumento: ${alzaSola}.${bajaCorta ? ` La mayor baja: ${bajaCorta}.` : ''}`;
  else causa = baja && `La mayor baja: ${baja}.${alza ? ` El mayor aumento: ${alza}.` : ''}`;
  return { tono, titulo, causa };
}

/* ---------- Detalle: las filas detrás de cada número ---------- */
export function detalle(datos, f, tipo, clave = '') {
  const i = indicadores(datos, f);
  const cuando = nombrePeriodo(f.desde, f.hasta);
  const grupo = (nombre, filas) => ({ nombre, filas, total: sumar(filas, 'total') });
  const comparado = (filtro) => [grupo('Este período', filtrar(datos, filtro)), grupo('Período anterior', filtrar(datos, filtro, periodoAnterior(f)))];
  const sin = 'Sin datos';
  switch (tipo) {
    case 'ventas': return { titulo: 'Ventas', valor: pesos(i.ventas), formula: `Suma del total de ${plural(i.cantidad, 'fila', 'filas')}, ${cuando}.`, grupos: [grupo('', i.filas)] };
    case 'cantidad': return { titulo: 'Cantidad de ventas', valor: miles(i.cantidad), formula: `Cada fila del archivo cuenta como una venta, ${cuando}.`, grupos: [grupo('', i.filas)] };
    case 'promedio': return { titulo: 'Venta promedio', valor: i.promedio === null ? sin : pesos(i.promedio), formula: i.promedio === null ? 'No hay ventas para promediar.' : `${pesos(i.ventas)} ÷ ${plural(i.cantidad, 'venta', 'ventas')} = ${pesos(i.promedio)}`, grupos: [grupo('', i.filas)] };
    case 'margen': return { titulo: 'Margen', valor: porcentaje(i.margen), formula: i.margen === null ? 'No hay filas con costo en este período.' : `(${pesos(i.totalConCosto)} de ventas − ${pesos(i.costo)} de costo) ÷ ${pesos(i.totalConCosto)} = ${porcentaje(i.margen)}. Usa las ${miles(i.conCosto)} filas que traen costo, de ${miles(i.cantidad)}.`, grupos: [grupo('', i.filas.filter((r) => r.costo !== null))] };
    case 'cumplimiento': {
      const claves = new Set(i.pares.map((p) => `${p.mes}|${p.sucursal}`));
      return { titulo: 'Cumplimiento de la meta', valor: porcentaje(i.cumplimiento), formula: i.cumplimiento === null ? `${i.motivoCumplimiento}.` : `${pesos(i.ventasConMeta)} vendidos ÷ ${pesos(i.metaTotal)} de meta = ${porcentaje(i.cumplimiento)}. Solo cuenta meses completos.`, pares: i.pares, grupos: [grupo('', i.filas.filter((r) => claves.has(`${mesDe(r.fecha)}|${r.sucursal}`)))] };
    }
    case 'variacion': return { titulo: 'Variación', valor: porcentaje(i.variacion), formula: `${i.variacion === null ? '' : `(${pesos(i.ventas)} − ${pesos(i.ventasAnterior)}) ÷ ${pesos(i.ventasAnterior)} = ${porcentaje(i.variacion)}. `}${i.motivoVariacion ? `${i.motivoVariacion}. ` : ''}Compara ${cuando} con ${nombrePeriodo(i.anterior.desde, i.anterior.hasta)}.`, grupos: comparado(f) };
    case 'mes': {
      const filas = filtrar(datos, f, { desde: `${clave}-01`, hasta: finDeMes(clave) });
      return { titulo: `Ventas de ${nombreMes(clave)}`, valor: pesos(sumar(filas, 'total')), formula: `Suma del total de ${plural(filas.length, 'fila', 'filas')} del mes completo.`, mes: clave, grupos: [grupo('', filas)] };
    }
    case 'sucursal': case 'producto': {
      const filas = i.filas.filter((r) => r[tipo] === clave);
      return { titulo: tipo === 'sucursal' ? `Ventas de ${clave}` : clave, valor: pesos(sumar(filas, 'total')), formula: `Suma del total de ${plural(filas.length, 'fila', 'filas')}, ${cuando}.`, grupos: [grupo('', filas)] };
    }
    case 'alerta': {
      const todas = alertas(datos, f);
      const a = todas.find((x) => x.id === clave) ?? agruparAlertas(todas).find((x) => x.id === clave && x.tipo === 'junta');
      if (!a) return null;
      const base = { titulo: a.titulo, valor: null, formula: `${a.texto} ${a.regla}`, alerta: a };
      if (a.tipo === 'junta') {
        const fs = { ...f, sucursal: a.sucursal }, mes = { desde: `${a.mes}-01`, hasta: finDeMes(a.mes) };
        return { ...base, grupos: [...(a.mismo ? [] : [grupo(mayuscula(nombreMes(a.mes)), filtrar(datos, fs, mes))]), ...comparado(fs)] };
      }
      if (a.tipo === 'caida') return { ...base, grupos: comparado({ ...f, sucursal: a.sucursal || f.sucursal }) };
      if (a.tipo === 'meta') return { ...base, grupos: [grupo('', filtrar(datos, { ...f, sucursal: a.sucursal }, { desde: `${a.mes}-01`, hasta: finDeMes(a.mes) }))] };
      const { reciente, previa } = VENTANA(datos), fp = { ...f, producto: a.producto };
      return { ...base, grupos: [grupo('30 días anteriores', filtrar(datos, fp, previa)), grupo('Últimos 30 días', filtrar(datos, fp, reciente))] };
    }
    default: return null;
  }
}
