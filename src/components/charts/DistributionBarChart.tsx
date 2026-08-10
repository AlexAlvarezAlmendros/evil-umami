'use client';
import { Box, useTheme } from '@umami/react-zen';
import { memo, useMemo } from 'react';
import { EvilBarChart } from '@/components/evilcharts/charts/recharts-bar-chart';
import type { ChartConfig } from '@/components/evilcharts/ui/recharts-chart';
import { ChartTooltip, ChartTooltipContent } from '@/components/evilcharts/ui/recharts-tooltip';
import { renderNumberLabels } from '@/lib/charts';
import { getThemeColors } from '@/lib/colors';
import { formatLongNumber } from '@/lib/format';

interface DistributionDatum {
  label: string;
  count: number;
}

interface DistributionDataset {
  label: string;
  values: number[];
  backgroundColor: string;
  borderColor?: string;
}

export interface DistributionBarChartProps {
  data?: DistributionDatum[];
  labels?: string[];
  datasets?: DistributionDataset[];
  height?: string;
  backgroundColor?: string;
  borderColor?: string;
  stacked?: boolean;
  horizontal?: boolean;
}

function DistributionBarChartComponent({
  data,
  labels,
  datasets,
  height = '320px',
  backgroundColor,
  borderColor,
  stacked = false,
  horizontal = true,
}: DistributionBarChartProps) {
  const { theme } = useTheme();
  const { colors } = useMemo(() => getThemeColors(theme), [theme]);
  const accent = backgroundColor || colors.theme.primary;

  const { rows, series } = useMemo<{
    rows: Record<string, any>[];
    series: { key: string; label: string; color: string }[];
  }>(() => {
    if (datasets?.length && labels?.length) {
      return {
        rows: labels.map((label, index) => ({
          __x: label,
          ...Object.fromEntries(datasets.map((d, i) => [`s${i}`, d.values[index] ?? null])),
        })),
        series: datasets.map((d, i) => ({
          key: `s${i}`,
          label: d.label,
          color: d.backgroundColor || d.borderColor || accent,
        })),
      };
    }

    return {
      rows: (data ?? []).map(item => ({ __x: item.label, s0: item.count })),
      series: [{ key: 's0', label: '', color: borderColor || accent }],
    };
  }, [data, labels, datasets, accent, borderColor]);

  const config: ChartConfig = useMemo(
    () =>
      Object.fromEntries(
        series.map(s => [s.key, { label: s.label, colors: { light: [s.color], dark: [s.color] } }]),
      ),
    [series],
  );

  const formatCount = (value: any) => renderNumberLabels(String(value));

  return (
    <Box height={height}>
      <EvilBarChart
        data={rows}
        config={config}
        className="aspect-auto! h-full"
        layout={horizontal ? 'horizontal' : 'vertical'}
        stackType={stacked ? 'stacked' : 'default'}
        barRadius={0}
        barGap={2}
      >
        <EvilBarChart.Grid stroke={colors.chart.line} strokeDasharray="0" />
        {horizontal ? (
          <>
            <EvilBarChart.XAxis tick={{ fill: colors.chart.text }} tickFormatter={formatCount} />
            <EvilBarChart.YAxis dataKey="__x" tick={{ fill: colors.chart.text }} width={140} />
          </>
        ) : (
          <>
            <EvilBarChart.XAxis dataKey="__x" tick={{ fill: colors.chart.text }} />
            <EvilBarChart.YAxis tick={{ fill: colors.chart.text }} tickFormatter={formatCount} />
          </>
        )}
        {series.map((s, index) => (
          <EvilBarChart.Bar
            key={s.key}
            dataKey={s.key}
            variant={index % 2 === 1 ? 'hatched' : 'default'}
            radius={0}
          />
        ))}
        <ChartTooltip
          cursor={{ fill: colors.chart.line, fillOpacity: 0.4 }}
          content={
            <ChartTooltipContent
              indicator="dot"
              roundness="sm"
              formatter={
                ((value: any, name: any, item: any) => (
                  <>
                    <div
                      className="mt-[3px] h-2.5 w-2.5 shrink-0"
                      style={{ background: item?.color || `var(--color-${name}-0)` }}
                    />
                    <div className="flex flex-1 items-center justify-between gap-4 leading-none">
                      <span className="text-muted-foreground">{config[name]?.label ?? ''}</span>
                      <span className="text-foreground font-mono font-medium tabular-nums">
                        {formatLongNumber(Number(value))}
                      </span>
                    </div>
                  </>
                )) as any
              }
            />
          }
        />
      </EvilBarChart>
    </Box>
  );
}

export const DistributionBarChart = memo(DistributionBarChartComponent);

DistributionBarChart.displayName = 'DistributionBarChart';
