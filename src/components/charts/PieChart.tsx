'use client';
import { Box, type BoxProps, useTheme } from '@umami/react-zen';
import { useMemo } from 'react';
import { EvilPieChart } from '@/components/evilcharts/charts/recharts-pie-chart';
import type { ChartConfig } from '@/components/evilcharts/ui/recharts-chart';
import { type ChartData, toSlices } from '@/lib/chart-data';
import { CHART_COLORS_BY_THEME } from '@/lib/constants';

export interface PieChartProps extends BoxProps {
  chartData?: ChartData;
  type?: 'doughnut' | 'pie';
}

export function PieChart({ type = 'pie', height = '300px', chartData, ...props }: PieChartProps) {
  const { theme } = useTheme();

  const slices = useMemo(
    () => toSlices(chartData, CHART_COLORS_BY_THEME[theme] ?? CHART_COLORS_BY_THEME.dark),
    [chartData, theme],
  );

  const config: ChartConfig = useMemo(
    () =>
      Object.fromEntries(
        slices.map(s => [s.key, { label: s.name, colors: { light: [s.color], dark: [s.color] } }]),
      ),
    [slices],
  );

  return (
    <Box height={height} {...props}>
      <EvilPieChart
        data={slices}
        config={config}
        dataKey="value"
        nameKey="key"
        className="aspect-auto! h-full"
      >
        <EvilPieChart.Pie
          // El donut deja hueco al centro; la tarta maciza se queda a 0.
          innerRadius={type === 'doughnut' ? '55%' : 0}
          outerRadius="85%"
          cornerRadius={0}
          // Dos grados de separación entre porciones: el hueco de fondo hace de
          // borde sin necesidad de pintar uno.
          paddingAngle={2}
        />
        <EvilPieChart.Tooltip roundness="sm" />
        <EvilPieChart.Legend />
      </EvilPieChart>
    </Box>
  );
}
