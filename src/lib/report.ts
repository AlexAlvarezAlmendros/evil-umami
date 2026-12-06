/*
 * Lógica pura del informe imprimible de la vista general de una web.
 *
 * El componente (components/report/WebsiteReport.tsx) solo pinta: todo lo que
 * se puede calcular sin React vive aquí para poder probarlo sin navegador.
 */
import { endOfDay, isSameDay, startOfDay, subMinutes } from 'date-fns';
import { DATE_FORMATS, DATE_FUNCTIONS, formatDate } from '@/lib/date';

export interface SeriesPoint {
  date: Date;
  views: number;
  visitors: number;
}

// Salvaguarda contra un rango mal formado: ningún informe legítimo tiene más
// puntos que esto (un año entero por horas son 8784).
const MAX_SERIES_POINTS = 10000;

/**
 * Reconstruye la serie temporal del gráfico de la vista general, con huecos a
 * cero, a partir de las respuestas de `/pageviews`.
 *
 * Usa la misma clave que `generateTimeSeries` (la fecha formateada según la
 * unidad) para que cada barra del informe caiga exactamente donde cae en
 * pantalla, pero conserva el `Date` de cada punto para poder rotularlo.
 */
export function buildTimeSeries(
  pageviews: { x: string; y: number }[] = [],
  sessions: { x: string; y: number }[] = [],
  startDate: Date,
  endDate: Date,
  unit: string,
): SeriesPoint[] {
  const fns = DATE_FUNCTIONS[unit];
  const fmt = DATE_FORMATS[unit];

  if (!fns || !fmt || !startDate || !endDate) {
    return [];
  }

  const index = (points: { x: string; y: number }[]) =>
    new Map(points.map(({ x, y }) => [formatDate(x, fmt), Number(y) || 0]));

  const views = index(pageviews);
  const visitors = index(sessions);
  const end = fns.start(endDate);
  const rows: SeriesPoint[] = [];

  let current: Date = fns.start(startDate);

  while (current <= end && rows.length < MAX_SERIES_POINTS) {
    const key = formatDate(current, fmt);

    rows.push({ date: current, views: views.get(key) ?? 0, visitors: visitors.get(key) ?? 0 });
    current = fns.add(current, 1);
  }

  return rows;
}

/**
 * Variación porcentual respecto al periodo anterior, con la misma regla que
 * `MetricCard`: si antes no había nada y ahora sí, cuenta como +100 %.
 */
export function getPercentChange(value: number, previous: number) {
  const current = Number(value) || 0;
  const before = Number(previous) || 0;

  if (before !== 0) {
    return ((current - before) / before) * 100;
  }

  return current !== 0 ? 100 : 0;
}

/** Tasa de rebote en %, sin el NaN que da una web sin visitas. */
export function getBounceRate(visits: number, bounces: number) {
  return visits ? (Math.min(visits, bounces) / visits) * 100 : 0;
}

/** Duración media de la visita en segundos. */
export function getAverageDuration(totaltime: number, visits: number) {
  return visits ? totaltime / visits : 0;
}

/**
 * Escala del eje Y con un tope "redondo" (1, 2, 2,5 o 5 por potencia de diez)
 * y pasos enteros, que es lo que tiene sentido para conteos.
 */
export function getNiceScale(maxValue: number, ticks = 4) {
  const max = Math.max(0, Number(maxValue) || 0);

  if (max === 0) {
    return { max: ticks, step: 1 };
  }

  const rough = max / ticks;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / magnitude;
  const factor =
    normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  // Por debajo de 25 el factor 2,5 daría pasos de 2,5 visitantes: se baja a 2.
  const step = Math.max(1, Math.floor(factor * magnitude));

  return { max: Math.ceil(max / step) * step, step };
}

/**
 * Si el intervalo va de medianoche a medianoche (hoy, últimos 30 días, un
 * rango de días), la cabecera solo muestra fechas. Si no (últimas 24 horas),
 * también la hora.
 */
export function isWholeDays(start: Date, end: Date) {
  return (
    start.getTime() === startOfDay(start).getTime() &&
    endOfDay(end).getTime() - end.getTime() < 1000
  );
}

/**
 * Texto de un intervalo para la cabecera del informe.
 *
 * `getCompareDate` desplaza el periodo anterior la duración en minutos
 * enteros, un minuto menos de la real: el anterior a "hoy" va de ayer a las
 * 00:01 a hoy a las 00:00. Con `wholeDays` (el del periodo actual) se
 * descuenta ese minuto al elegir la fecha final, para no mostrar un día de más.
 */
export function formatDateRange(start: Date, end: Date, locale: string, wholeDays: boolean) {
  const last = wholeDays ? subMinutes(end, 1) : end;
  const dateFormat = wholeDays ? 'PP' : 'PPp';
  const from = formatDate(start, dateFormat, locale);

  if (!isSameDay(start, last)) {
    return `${from} — ${formatDate(last, dateFormat, locale)}`;
  }

  return wholeDays ? from : `${from} — ${formatDate(last, 'p', locale)}`;
}

/** Cada cuántas barras se rotula el eje X para no pasar de `maxLabels`. */
export function getTickInterval(count: number, maxLabels = 12) {
  return Math.max(1, Math.ceil(count / maxLabels));
}

/**
 * Columnas en las que se reparte la tabla de la serie según su longitud. Con
 * tres columnas un mes entero (31 filas) cabe en la primera página junto al
 * gráfico.
 */
export function getSeriesColumns(count: number) {
  if (count <= 8) return 1;
  if (count <= 16) return 2;
  return 3;
}

/** Reparte `items` en `columns` trozos consecutivos de tamaño parecido. */
export function chunk<T>(items: T[], columns: number): T[][] {
  const size = Math.ceil(items.length / Math.max(1, columns)) || 1;
  const chunks: T[][] = [];

  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }

  return chunks;
}

/**
 * Nombre del PDF. Chrome y Firefox lo toman de `document.title` al guardar
 * como PDF, así que basta con quitar lo que un sistema de archivos no admite.
 */
export function getReportFilename(parts: (string | undefined | null)[]) {
  return parts
    .filter(Boolean)
    .join(' - ')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/** `Intl.NumberFormat` del idioma activo, o el inglés si el código no es válido. */
export function getNumberFormat(locale: string, options?: Intl.NumberFormatOptions) {
  try {
    return new Intl.NumberFormat(locale, options);
  } catch {
    return new Intl.NumberFormat('en-US', options);
  }
}
