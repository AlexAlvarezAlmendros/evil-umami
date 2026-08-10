'use client';
import { Box, type BoxProps, Column, useTheme } from '@umami/react-zen';
import { parse } from 'date-fns';
import { memo, useCallback, useMemo } from 'react';
import { EvilBarChart } from '@/components/evilcharts/charts/recharts-bar-chart';
import { EvilComposedChart } from '@/components/evilcharts/charts/recharts-composed-chart';
import type { ChartConfig } from '@/components/evilcharts/ui/recharts-chart';
import { ChartTooltip, ChartTooltipContent } from '@/components/evilcharts/ui/recharts-tooltip';
import { useLocale } from '@/components/hooks';
import { Legend } from '@/components/metrics/Legend';
import { type ChartData, toCartesian } from '@/lib/chart-data';
import { renderNumberLabels } from '@/lib/charts';
import { getThemeColors } from '@/lib/colors';
import { DATE_FORMATS, formatDate } from '@/lib/date';
import { formatLongCurrency, formatLongNumber } from '@/lib/format';

/**
 * Recupera la fecha real de un punto del eje.
 *
 * Chart.js parseaba el eje temporal por su cuenta; Recharts trata el eje como
 * categorías de texto, así que la fecha hay que reconstruirla. `d` trae la fecha
 * cruda de la API cuando ese tramo tiene datos, pero en los huecos que rellena
 * `generateTimeSeries` viene vacía y solo queda la etiqueta ya formateada — que
 * sigue un patrón fijo de `DATE_FORMATS` y por eso se puede volver a parsear.
 */
function parseAxisDate(raw: any, label: any, unit?: string): Date | null {
  if (raw) {
    const date = new Date(raw);
    if (!Number.isNaN(date.getTime())) return date;
  }

  const pattern = unit && DATE_FORMATS[unit];
  if (pattern) {
    const date = parse(String(label), pattern, new Date());
    if (!Number.isNaN(date.getTime())) return date;
  }

  return null;
}

const dateFormats = {
  millisecond: 'T',
  second: 'pp',
  minute: 'p',
  hour: 'p - PP',
  day: 'PPPP',
  week: 'PPPP',
  month: 'LLLL yyyy',
  quarter: 'qqq',
  year: 'yyyy',
};

export interface BarChartProps extends BoxProps {
  chartData?: ChartData;
  unit?: string;
  stacked?: boolean;
  currency?: string;
  renderXLabel?: (label: string, index: number, values: any[]) => string;
  renderYLabel?: (label: string, index: number, values: any[]) => string;
  XAxisType?: string;
  YAxisType?: string;
  minDate?: Date;
  maxDate?: Date;
  hiddenLabels?: Set<string>;
  onLegendClick?: (label: string, willBeHidden: boolean) => void;
  animationDuration?: number;
}

function BarChartComponent({
  chartData,
  renderXLabel,
  renderYLabel,
  unit,
  stacked = false,
  currency,
  hiddenLabels,
  onLegendClick,
  height = '400px',
  // Aceptados por compatibilidad con la firma de Chart.js. Recharts deduce el
  // tipo de escala de los datos y el rango de fechas ya viene resuelto desde
  // `generateTimeSeries`, así que aquí no hacen nada.
  XAxisType: _XAxisType,
  YAxisType: _YAxisType,
  minDate: _minDate,
  maxDate: _maxDate,
  animationDuration: _animationDuration,
  ...props
}: BarChartProps) {
  const { theme } = useTheme();
  const { locale } = useLocale();
  const { colors } = useMemo(() => getThemeColors(theme), [theme]);

  const { rows, series } = useMemo(
    () => toCartesian(chartData, { hiddenLabels }),
    [chartData, hiddenLabels],
  );

  const visible = series.filter(s => !s.hidden);
  const hasLines = visible.some(s => s.type === 'line');

  const config: ChartConfig = useMemo(
    () =>
      Object.fromEntries(
        series.map(s => [s.key, { label: s.label, colors: { light: [s.color], dark: [s.color] } }]),
      ),
    [series],
  );

  // La leyenda es la de Umami, no la de Evil Charts: es la que permite ocultar
  // varias series a la vez, que es de lo que vive el informe de eventos.
  const legendItems = useMemo(
    () =>
      series.map((s, index) => ({
        text: s.label,
        fillStyle: s.color,
        hidden: s.hidden,
        datasetIndex: index,
        index,
      })),
    [series],
  );

  const handleLegendClick = useCallback(
    (item: any) => {
      onLegendClick?.(item.text, !hiddenLabels?.has(item.text));
    },
    [onLegendClick, hiddenLabels],
  );

  // Recharts descarta marcas del eje cuando no caben, así que el índice que
  // pasa al formateador no es el de la fila. La fecha se busca por el propio
  // valor del eje, que sí es estable.
  const rawDates = useMemo(() => new Map(rows.map(row => [row.__x, row.__d])), [rows]);

  const formatXLabel = useCallback(
    (value: any) => {
      if (!renderXLabel) return value;

      const date = parseAxisDate(rawDates.get(value), value, unit);
      if (!date) return value;

      // `renderDateLabels` lee `values[index].value` para recuperar la fecha sin
      // formatear; se la damos con esa forma y un índice fijo.
      return renderXLabel(value, 0, [{ value: date }]);
    },
    [renderXLabel, rawDates, unit],
  );

  const formatYLabel = useCallback(
    (value: any, index: number) =>
      renderYLabel ? renderYLabel(String(value), index, rows) : renderNumberLabels(String(value)),
    [renderYLabel, rows],
  );

  const formatTooltipTitle = useCallback(
    (label: any, payload: readonly any[]) => {
      const row = payload?.[0]?.payload;
      const date = parseAxisDate(row?.__d, row?.__x ?? label, unit);

      return date ? formatDate(date, dateFormats[unit] ?? 'PPPP', locale) : label;
    },
    [unit, locale],
  );

  // Reemplaza la fila entera del tooltip, no solo el número: `formatter` sustituye
  // todo el contenido, así que hay que repintar también el punto de color y el
  // nombre de la serie para no perderlos.
  const formatTooltipRow = useCallback(
    (value: any, name: any, item: any) => (
      <>
        <div
          className="mt-[3px] h-2.5 w-2.5 shrink-0"
          style={{ background: item?.color || `var(--color-${name}-0)` }}
        />
        <div className="flex flex-1 items-center justify-between gap-4 leading-none">
          <span className="text-muted-foreground">{config[name]?.label ?? name}</span>
          <span className="text-foreground font-mono font-medium tabular-nums">
            {currency
              ? formatLongCurrency(Number(value), currency)
              : formatLongNumber(Number(value))}
          </span>
        </div>
      </>
    ),
    [config, currency],
  );

  const tooltip = (
    <ChartTooltip
      cursor={{ fill: colors.chart.line, fillOpacity: 0.4 }}
      content={
        <ChartTooltipContent
          indicator="dot"
          roundness="sm"
          labelFormatter={formatTooltipTitle}
          formatter={formatTooltipRow as any}
        />
      }
    />
  );

  const axes = (Parts: any) => (
    <>
      <Parts.Grid stroke={colors.chart.line} strokeDasharray="0" />
      <Parts.XAxis dataKey="__x" tick={{ fill: colors.chart.text }} tickFormatter={formatXLabel} />
      <Parts.YAxis tick={{ fill: colors.chart.text }} tickFormatter={formatYLabel} />
    </>
  );

  const bars = (Parts: any) =>
    visible
      .filter(s => s.type === 'bar')
      .map((s, index) => (
        <Parts.Bar
          key={s.key}
          dataKey={s.key}
          // La trama diagonal en la segunda serie diferencia por textura y no
          // solo por color, que es lo que salva el gráfico en impresión y con
          // daltonismo.
          variant={index === 1 ? 'hatched' : 'default'}
          radius={0}
        />
      ));

  return (
    <Column gap="6">
      <Box height={height} {...props}>
        {hasLines ? (
          <EvilComposedChart data={rows} config={config} className="aspect-auto! h-full" barGap={2}>
            {axes(EvilComposedChart)}
            {bars(EvilComposedChart)}
            {visible
              .filter(s => s.type === 'line')
              .map(s => (
                // El periodo anterior va discontinuo para que no compita con
                // las barras del periodo actual.
                <EvilComposedChart.Line
                  key={s.key}
                  dataKey={s.key}
                  strokeVariant="dashed"
                  connectNulls
                  lineProps={{ strokeWidth: 2 }}
                />
              ))}
            {tooltip}
          </EvilComposedChart>
        ) : (
          <EvilBarChart
            data={rows}
            config={config}
            className="aspect-auto! h-full"
            stackType={stacked ? 'stacked' : 'default'}
            barRadius={0}
            barGap={2}
          >
            {axes(EvilBarChart)}
            {bars(EvilBarChart)}
            {tooltip}
          </EvilBarChart>
        )}
      </Box>
      <Legend items={legendItems} onClick={handleLegendClick} />
    </Column>
  );
}

export const BarChart = memo(BarChartComponent);

BarChart.displayName = 'BarChart';
