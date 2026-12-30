// TODOS los datos ficticios de la demo. Las fechas se calculan desde el día de hoy:
// siempre son los 12 meses completos anteriores al mes actual.
import { finDeMes, fechaCorta, hoyLocal, mesDe, sumarDias, sumarMeses } from './logica.js';

const SEMILLA = 20261;
export const SUCURSALES = {
  Centro: ['Antonia Leiva', 'Joaquín Mella'],
  Norte: ['Rocío Tapia', 'Matías Ferrada'],
  Sur: ['Javiera Olate', 'Tomás Barrientos'],
};
// nombre, precio, costo, frecuencia con que se vende
const PRODUCTOS = [
  ['Silla de escritorio', 64990, 41000, 9], ['Escritorio de pino', 119990, 78500, 6], ['Lámpara de pie', 45990, 27200, 7],
  ['Estante de cinco repisas', 58990, 37900, 6], ['Sofá de dos cuerpos', 249990, 171000, 3], ['Mesa de centro', 74990, 47800, 5],
  ['Alfombra de lana', 89990, 55300, 4], ['Juego de sábanas', 27990, 15400, 10], ['Cobertor de plumas', 49990, 30800, 6],
  ['Espejo redondo', 34990, 19600, 6], ['Velador con cajón', 52990, 33900, 5], ['Cortina de lino', 31990, 18200, 7],
  ['Set de ollas', 69990, 43700, 6], ['Vajilla para seis', 42990, 25100, 6], ['Batería de cuchillos', 29990, 16900, 6],
  ['Cafetera italiana', 22990, 12600, 8], ['Hervidor eléctrico', 24990, 14900, 8], ['Organizador de ropa', 18990, 10300, 8],
  ['Canasto de mimbre', 15990, 8200, 8], ['Cojín bordado', 12990, 6100, 10], ['Reloj de pared', 19990, 10900, 6],
  ['Perchero de madera', 36990, 22800, 5], ['Macetero de cerámica', 14990, 7300, 9], ['Toallas de algodón', 21990, 12200, 9],
  ['Ventilador de torre', 39990, 26100, 6],
];
export const PRODUCTO_DETENIDO = 'Ventilador de torre';

// Ventas por mes y sucursal. Suman 1.800. Norte cae a propósito en el último mes.
const CANTIDADES = {
  Centro: [55, 57, 59, 57, 60, 58, 61, 63, 62, 64, 65, 64],
  Norte: [46, 47, 46, 48, 49, 48, 50, 49, 51, 52, 54, 30],
  Sur: [39, 38, 40, 36, 41, 42, 41, 43, 45, 45, 47, 48],
};
// Parte de la meta que se cumple cada mes. Norte queda bajo 80% en el último y Sur en el cuarto.
const CUMPLE = {
  Centro: [0.97, 1.02, 0.95, 1.01, 1.04, 0.98, 1.03, 0.96, 1.05, 1.0, 0.99, 1.04],
  Norte: [0.99, 0.94, 1.01, 0.97, 1.03, 0.98, 0.95, 1.02, 0.96, 1.0, 0.97, 0.64],
  Sur: [0.93, 0.98, 1.02, 0.74, 0.96, 1.01, 0.97, 1.03, 0.98, 1.02, 0.95, 1.06],
};

function azar(semilla) { // generador fijo: la misma semilla da siempre los mismos números
  let a = semilla;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function ejemplo(hoy = hoyLocal()) {
  const r = azar(SEMILLA);
  const primero = sumarMeses(mesDe(hoy), -12);
  const ultimoDia = finDeMes(sumarMeses(mesDe(hoy), -1));
  const corte = sumarDias(ultimoDia, -30); // último día en que se vendió el producto detenido
  const peso = PRODUCTOS.reduce((s, p) => s + p[3], 0);
  const sortear = () => { let x = r() * peso; return PRODUCTOS.find((p) => (x -= p[3]) < 0) ?? PRODUCTOS[0]; };
  const filas = [], metas = [];

  for (let m = 0; m < 12; m++) {
    const mes = sumarMeses(primero, m), dias = +finDeMes(mes).slice(8);
    Object.entries(SUCURSALES).forEach(([sucursal, vendedores], s) => {
      const n = CANTIDADES[sucursal][m];
      let suma = 0;
      for (let k = 0; k < n; k++) {
        const dia = Math.min(dias, 1 + Math.floor(((k + r()) / n) * dias)); // repartidas en todo el mes
        const fecha = `${mes}-${String(dia).padStart(2, '0')}`;
        let p = sortear();
        // En Centro se asegura al menos una venta de cada producto en los dos últimos meses.
        if (s === 0 && m >= 10 && k < 50) p = PRODUCTOS[(k * 7) % 25];
        if (p[0] === PRODUCTO_DETENIDO && fecha > corte) p = PRODUCTOS[k % 24];
        const cantidad = p[1] > 60000 ? 1 + Math.floor(r() * 2) : 1 + Math.floor(r() * 4);
        const total = p[1] * cantidad;
        const costo = r() < 0.06 ? null : p[2] * cantidad;
        suma += total;
        filas.push({ fecha, sucursal, vendedor: vendedores[r() < 0.55 ? 0 : 1], producto: p[0], cantidad, total, costo });
      }
      metas.push({ mes, sucursal, meta: Math.round(suma / CUMPLE[sucursal][m] / 50000) * 50000 });
    });
  }
  filas.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  filas.forEach((f, i) => { f.n = i + 2; });
  return { filas, metas };
}

const aDate = (iso) => new Date(`${iso}T00:00:00Z`);

export function tablasEjemplo(hoy) {
  const { filas, metas } = ejemplo(hoy);
  return {
    ventas: [['fecha', 'sucursal', 'vendedor', 'producto', 'cantidad', 'total', 'costo'], ...filas.map((f) => [aDate(f.fecha), f.sucursal, f.vendedor, f.producto, f.cantidad, f.total, f.costo])],
    metas: [['mes', 'sucursal', 'meta'], ...metas.map((m) => [m.mes, m.sucursal, m.meta])],
  };
}

// Archivo con errores a propósito: 40 ventas, de las que 8 no sirven, y una meta mal escrita.
// Trae las columnas en otro orden y con mayúsculas.
export function tablasConErrores(hoy = hoyLocal()) {
  const { filas, metas } = ejemplo(hoy);
  const mes = filas.filter((f) => mesDe(f.fecha) === mesDe(filas.at(-1).fecha));
  const paso = Math.floor(mes.length / 40);
  const t = Array.from({ length: 40 }, (_, i) => { const f = mes[i * paso]; return [f.sucursal, f.vendedor, aDate(f.fecha), f.producto, f.cantidad, f.total, f.costo]; });
  const anio = mes[0].fecha.slice(0, 4);
  t[3][2] = `31-02-${anio}`;
  t[7][5] = 'pendiente';
  t[12][0] = null;
  t[16][4] = 0;
  t[21][5] = -45990;
  t[25][4] = 1.5;
  t[30][2] = 'ayer';
  t[34][3] = ''; t[34][5] = null;
  t[10][2] = fechaCorta(mes[10 * paso].fecha); // fecha como texto: sí sirve
  t[11][5] = `$${String(t[11][5]).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`; // número con punto de miles: sí sirve
  return {
    ventas: [['Sucursal', 'VENDEDOR', 'Fecha', 'Producto', 'Cantidad', 'TOTAL', 'Costo'], ...t],
    metas: [['Mes', 'Sucursal', 'Meta'], ...metas.slice(-3).map((m, i) => [m.mes, m.sucursal, i === 1 ? 'por definir' : Math.round(m.meta * 0.3 / 50000) * 50000])],
  };
}
