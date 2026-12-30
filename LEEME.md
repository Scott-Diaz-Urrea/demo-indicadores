# Panel de indicadores

Demostración de BrainCore. Reemplaza el informe mensual que alguien arma a mano en Excel: muestra cómo van las ventas, qué hay que revisar y por qué. Todos los datos son ficticios.

## Cómo abrirla

En esta carpeta: `python -m http.server 8782`, y luego abrir http://localhost:8782. No funciona con doble clic en `index.html`, porque usa módulos.

Pruebas de las reglas: `node pruebas.js`.

## Qué es real y qué es simulado

| Real | Simulado |
|---|---|
| La lectura de archivos .xlsx y .csv en el navegador | Las ventas, personas, sucursales y metas de ejemplo |
| Los cálculos, avisos, filtros y descargas | El negocio: no representa a ninguna empresa |
| La revisión de cada fila, con número y motivo | |

- El archivo del visitante no se sube, no se guarda y desaparece al recargar. En `localStorage` (clave `demo-indicadores`) solo quedan los filtros usados con los datos de ejemplo.
- No hay conexión a bases de datos, actualización automática, usuarios ni proyecciones.

## Archivos

| Archivo | Qué hace |
|---|---|
| `datos.js` | Datos ficticios, el Excel de ejemplo y el archivo con errores |
| `logica.js` | Validación, fórmulas y avisos. No toca la pantalla |
| `lector.js` | Lee y crea archivos en segundo plano, para no congelar la pantalla |
| `app.js` | Pantallas y eventos |
| `pruebas.js` | Pruebas de `logica.js` |
| `img/panel.webp`, `img/m-panel.webp` | Capturas para el portafolio (1200 x 750 y 520 x 1066) |

## Librería

`exceljs` 4.4.0, licencia MIT (`lib/exceljs-LICENSE.txt`). Pesa cerca de 950 KB y solo se carga al leer o crear un Excel.

Se probó con archivos guardados por **Microsoft Excel 16** en Windows: con tabla, gráfico, formato condicional, comentario y fórmulas; con el calendario de 1904; y con CSV en el formato antiguo y en UTF-8. También se abrieron en Excel el archivo de ejemplo y los CSV que descarga la demo.

## Decisiones que el plan no definía

1. **Datos de ejemplo:** son los 12 meses completos anteriores al mes actual. Abre en el último mes.
2. **Mes cerrado:** el archivo llega al último día del mes, o el mes ya terminó y faltan 3 días o menos (por ejemplo, un domingo sin ventas).
3. **Cumplimiento:** solo usa meses completos. Con filtro de vendedor o producto dice "Sin datos", porque la meta es por sucursal.
4. **Variación:** si al archivo le faltan más de 3 días para cubrir el período anterior, dice "Sin datos". Con 3 o menos, calcula y lo avisa.
5. **Aviso de caída:** se revisa en el total y en cada sucursal. Si la misma sucursal también quedó bajo su meta, los dos avisos se muestran como uno, con ambas cifras.
6. **Aviso de producto sin ventas:** se revisa solo si el período llega al final del archivo, sin mínimo de ventas. Si son dos o más productos, van en un solo aviso desplegable, ordenados por lo que vendían antes.
7. **Ventas por mes:** muestra siempre los meses del archivo y destaca el período elegido, para no perder el contexto. Los otros filtros sí cambian todas las barras.
8. **Nombres:** "Centro", "CENTRO" y "centro" se tratan como la misma sucursal, y se avisa.
9. **Costo mal escrito:** rechaza la fila. Costo vacío la acepta.
10. **Números:** el punto separa miles y la coma decimales. "1,234,567" se rechaza en vez de adivinar.
11. **Archivo cargado:** primero muestra la revisión; el panel cambia solo cuando la persona lo confirma.

