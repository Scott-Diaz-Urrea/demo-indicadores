// Lee y crea archivos en segundo plano, para que la pantalla no se congele.
// El archivo nunca sale del navegador.
import { decodificar, parsearCSV, revisar, ErrorDeArchivo } from './logica.js';

async function excel() {
  if (!self.ExcelJS) await import('./lib/exceljs-4.4.0.min.js');
  return self.ExcelJS;
}

// Partes del Excel que no necesitamos: gráficos, tablas, formatos y otros adornos.
const IGNORAR = ['sheetPr', 'dimension', 'sheetViews', 'sheetFormatPr', 'cols', 'autoFilter', 'mergeCells', 'rowBreaks', 'pageMargins',
  'dataValidations', 'pageSetup', 'headerFooter', 'printOptions', 'picture', 'drawing', 'sheetProtection', 'tableParts', 'conditionalFormatting', 'extLst'];

function hojaATabla(hoja) {
  const tabla = [];
  hoja.eachRow({ includeEmpty: false }, (fila, n) => tabla.push({ n, celdas: Array.from(fila.values).slice(1) }));
  return tabla;
}

async function leerExcel(bytes) {
  const ExcelJS = await excel();
  const libro = new ExcelJS.Workbook();
  try { await libro.xlsx.load(bytes, { ignoreNodes: IGNORAR }); }
  catch { throw new ErrorDeArchivo('No pudimos abrir este Excel', 'El archivo parece estar dañado. Ábrelo en Excel, guárdalo de nuevo como .xlsx y vuelve a intentarlo.'); }
  const hojas = libro.worksheets;
  if (!hojas.length) throw new ErrorDeArchivo('El Excel no tiene hojas con datos', 'Revisa que las ventas estén en la primera hoja.');
  const metas = hojas.slice(1).find((h) => h.name.trim().toLowerCase() === 'metas');
  return { ventas: hojaATabla(hojas[0]), metas: metas ? hojaATabla(metas) : null };
}

async function leer(archivo, hoy) {
  const bytes = await archivo.arrayBuffer();
  const b = new Uint8Array(bytes);
  if (!b.length) throw new ErrorDeArchivo('El archivo está vacío', 'No trae ninguna fila. Revisa que sea el archivo correcto.');
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new ErrorDeArchivo('Este Excel es antiguo o tiene clave', 'Ábrelo en Excel, quita la clave si tiene, y guárdalo como .xlsx.');
  const esZip = b[0] === 0x50 && b[1] === 0x4b;
  if (!esZip && /\.xlsx$/i.test(archivo.name)) throw new ErrorDeArchivo('No pudimos abrir este Excel', 'El archivo parece estar dañado. Ábrelo en Excel, guárdalo de nuevo como .xlsx y vuelve a intentarlo.');
  const partes = esZip ? await leerExcel(bytes) : { ventas: parsearCSV(decodificar(b)), metas: null };
  return revisar(partes.ventas, partes.metas, hoy);
}

async function crear({ ventas, metas }) {
  const ExcelJS = await excel();
  const libro = new ExcelJS.Workbook();
  const hoja = (nombre, tabla, anchos) => {
    const h = libro.addWorksheet(nombre);
    h.addRows(tabla);
    anchos.forEach((a, i) => { h.getColumn(i + 1).width = a; });
    h.eachRow((f) => f.eachCell((c) => {
      if (c.value instanceof Date) c.numFmt = 'dd-mm-yyyy';
      else if (typeof c.value === 'number') c.numFmt = '#,##0';
    }));
    h.getRow(1).font = { bold: true };
    h.views = [{ state: 'frozen', ySplit: 1 }];
  };
  hoja('ventas', ventas, [13, 14, 20, 32, 11, 13, 13]);
  if (metas) hoja('metas', metas, [12, 14, 14]);
  return libro.xlsx.writeBuffer();
}

self.onmessage = async ({ data }) => {
  try {
    const resultado = data.orden === 'leer' ? await leer(data.archivo, data.hoy) : await crear(data.tablas);
    self.postMessage({ resultado });
  } catch (e) {
    self.postMessage({ error: e instanceof ErrorDeArchivo ? { titulo: e.titulo, texto: e.message, columnas: e.columnas } : { titulo: 'No pudimos leer el archivo', texto: 'Ocurrió un problema al abrirlo. Prueba guardándolo de nuevo como .xlsx o .csv.' } });
  }
};
