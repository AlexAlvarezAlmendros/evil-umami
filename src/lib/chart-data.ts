/*
 * Puente entre el formato de datos de Chart.js y el de Recharts.
 *
 * Umami construye los gráficos con la forma de Chart.js: una lista de datasets,
 * cada uno con su propio array de puntos. Recharts trabaja al revés, con una
 * fila por posición del eje X y una columna por serie. Los trece componentes que
 * pintan gráficos siguen hablando el formato de siempre; la conversión ocurre
 * aquí y en ningún otro sitio.
 */

export interface ChartDataset {
  label?: string;
  data: any[];
  type?: 'bar' | 'line';
  backgroundColor?: string | string[];
  borderColor?: string | string[];
  hidden?: boolean;
}

export interface ChartData {
  labels?: string[];
  datasets: ChartDataset[];
  focusLabel?: string;
}

export interface Series {
  key: string;
  label: string;
  color: string;
  type: 'bar' | 'line';
  hidden: boolean;
}

export interface CartesianChart {
  rows: Record<string, any>[];
  series: Series[];
}

const firstColor = (color?: string | string[]) => (Array.isArray(color) ? color[0] : color);

// Los puntos llegan como {x, y, d} en las series temporales y como número suelto
// en las categóricas, donde la etiqueta vive en `labels`.
const pointValue = (point: any) => (point !== null && typeof point === 'object' ? point?.y : point);

/**
 * Convierte datasets de Chart.js en filas de Recharts.
 *
 * Las series se alinean por índice, no por etiqueta: `generateTimeSeries` ya
 * rellena todos los datasets con el mismo eje temporal (huecos incluidos, como
 * `null`), así que la posición es una clave fiable y evita reordenar fechas ya
 * formateadas según el idioma.
 */
export function toCartesian(
  chartData: ChartData | undefined,
  { hiddenLabels }: { hiddenLabels?: Set<string> } = {},
): CartesianChart {
  const datasets = chartData?.datasets ?? [];
  const { focusLabel } = chartData ?? {};

  const series: Series[] = datasets.map((dataset, index) => ({
    // La clave tiene que ser un identificador estable y válido como propiedad:
    // las etiquetas son texto libre traducido y no sirven.
    key: `s${index}`,
    label: dataset.label ?? '',
    color: firstColor(dataset.backgroundColor) || firstColor(dataset.borderColor) || 'currentColor',
    type: dataset.type === 'line' ? 'line' : 'bar',
    hidden:
      dataset.hidden === true ||
      (focusLabel ? dataset.label !== focusLabel : false) ||
      (hiddenLabels?.has(dataset.label ?? '') ?? false),
  }));

  const length = datasets.reduce((max, dataset) => Math.max(max, dataset.data?.length ?? 0), 0);

  const rows = Array.from({ length }, (_, i) => {
    const sample = datasets.find(d => d.data?.[i] !== undefined)?.data?.[i];
    const isPoint = sample !== null && typeof sample === 'object';

    const row: Record<string, any> = {
      // Lo que se dibuja en el eje.
      __x: isPoint ? sample?.x : (chartData?.labels?.[i] ?? String(i)),
      // La fecha original sin formatear, que el tooltip necesita para
      // reescribirla con el formato largo del idioma activo.
      __d: isPoint ? (sample?.d ?? sample?.x) : (chartData?.labels?.[i] ?? null),
    };

    datasets.forEach((dataset, index) => {
      row[`s${index}`] = pointValue(dataset.data?.[i]) ?? null;
    });

    return row;
  });

  return { rows, series };
}

export interface Slice {
  key: string;
  name: string;
  value: number;
  color: string;
  // Evil Charts tipa sus filas como Record<string, unknown>.
  [field: string]: unknown;
}

/**
 * Misma conversión para tarta y donut: una porción por etiqueta.
 *
 * `key` es un identificador sintético y `name` el texto que ve el usuario. Van
 * separados porque Evil Charts mete la clave dentro de nombres de propiedades
 * CSS e identificadores SVG, y las etiquetas reales son URLs y valores UTM con
 * espacios y barras que no sobrevivirían ahí.
 */
export function toSlices(chartData: ChartData | undefined, palette: readonly string[]): Slice[] {
  const dataset = chartData?.datasets?.[0];
  const labels = chartData?.labels ?? [];
  const colors = dataset?.backgroundColor;

  return (dataset?.data ?? []).map((point, index) => ({
    key: `c${index}`,
    name: labels[index] ?? String(index),
    value: Number(pointValue(point) ?? 0),
    color: (Array.isArray(colors) ? colors[index] : colors) || palette[index % palette.length],
  }));
}
