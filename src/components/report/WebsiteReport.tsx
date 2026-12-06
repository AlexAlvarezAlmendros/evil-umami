/*
 * Informe imprimible de la vista general de una web.
 *
 * No hace consultas propias: usa los mismos hooks que la pantalla, que leen la
 * fecha, la zona horaria, los filtros, el segmento y la cohorte de la URL. Así
 * el informe sale siempre con lo mismo que se ve, y las consultas que ya están
 * en caché (la pestaña visible de cada panel, las métricas, el gráfico) no se
 * repiten.
 *
 * Se monta oculto en un portal y solo se muestra al imprimir (ver
 * report-print.css). Cuando todas sus partes han cargado avisa con `onReady`.
 */
import { addHours, format, isSameDay, startOfDay } from 'date-fns';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useDateRange,
  useFilters,
  useFormat,
  useLocale,
  useMessages,
  useNavigation,
  useRegionNames,
  useTimezone,
  useWebsite,
  useWebsiteMetricsQuery,
  useWebsiteSegmentQuery,
  useWeeklyTrafficQuery,
} from '@/components/hooks';
import { useWebsitePageviewsQuery } from '@/components/hooks/queries/useWebsitePageviewsQuery';
import { useWebsiteStatsQuery } from '@/components/hooks/queries/useWebsiteStatsQuery';
import { useFallbackMessage } from '@/components/hooks/useFallbackMessage';
import { formatDate, getDayOfWeekAsDate, parseDateValue } from '@/lib/date';
import { percentFilter } from '@/lib/filters';
import { formatShortTime } from '@/lib/format';
import { getPageUrl } from '@/lib/page-url';
import { isSearchOperator } from '@/lib/params';
import {
  buildTimeSeries,
  chunk,
  formatDateRange,
  getAverageDuration,
  getBounceRate,
  getNiceScale,
  getNumberFormat,
  getPercentChange,
  getReportFilename,
  getSeriesColumns,
  getTickInterval,
  isWholeDays,
  type SeriesPoint,
} from '@/lib/report';
import styles from './WebsiteReport.module.css';
import './report-print.css';

// Igual que en pantalla (WebsitePanels): diez filas por tabla.
const TABLE_LIMIT = 10;

// Filas por columna hasta las que la tabla de la serie no se parte entre
// páginas: un mes son 31 días en tres columnas de 11.
const SERIES_KEEP_TOGETHER_ROWS = 12;

// El orden y los nombres son los de las pestañas de WebsitePanels.
const METRIC_GROUPS = [
  {
    title: 'pages',
    tables: [
      { type: 'path', title: 'path' },
      { type: 'fullPath', title: 'url' },
      { type: 'entry', title: 'entry' },
      { type: 'exit', title: 'exit' },
    ],
  },
  {
    title: 'sources',
    tables: [
      { type: 'referrer', title: 'referrers' },
      { type: 'channel', title: 'channels' },
    ],
  },
  {
    title: 'environment',
    tables: [
      { type: 'browser', title: 'browsers' },
      { type: 'os', title: 'os' },
      { type: 'device', title: 'devices' },
    ],
  },
  {
    title: 'location',
    tables: [
      { type: 'country', title: 'countries' },
      { type: 'region', title: 'regions' },
      { type: 'city', title: 'cities' },
    ],
  },
];

const PARTS = [
  'stats',
  'series',
  'weekly',
  'segment',
  ...METRIC_GROUPS.flatMap(({ tables }) => tables.map(({ type }) => type)),
];

// Paleta "papel" del tema claro (THEME_COLORS.light): el SVG no resuelve
// custom properties en sus atributos, así que van como literales.
const COLORS = {
  ink: '#070706',
  muted: '#55554f',
  grid: '#e8e6de',
  views: '#4a5e00',
  visitors: '#759401',
};

type OnPartReady = (part: string) => void;

// Una parte está lista cuando su consulta ha terminado, haya ido bien o mal:
// un panel con error sale como "sin datos" en lugar de bloquear el informe.
function usePartReady(part: string, isDone: boolean, onPartReady: OnPartReady) {
  useEffect(() => {
    if (isDone) {
      onPartReady(part);
    }
  }, [part, isDone, onPartReady]);
}

export interface WebsiteReportProps {
  websiteId: string;
  onReady?: (title: string) => void;
}

export function WebsiteReport({ websiteId, onReady }: WebsiteReportProps) {
  const { t, labels } = useMessages();
  const tr = useFallbackMessage();
  const website = useWebsite();
  const { locale } = useLocale();
  const { timezone } = useTimezone();
  const { query } = useNavigation();
  const { filters, operatorLabels } = useFilters();
  const { formatValue } = useFormat();
  // Con la zona horaria, igual que WebsiteChart: el eje del gráfico y las
  // fechas de la cabecera tienen que coincidir con las de pantalla.
  const { dateRange, dateCompare, isAllTime, offset } = useDateRange({ timezone });
  const { startDate, endDate, unit, value } = dateRange;

  const [pending, setPending] = useState(() => new Set(PARTS));
  const notified = useRef(false);
  const generatedAt = useMemo(() => new Date(), []);

  const handlePartReady = useCallback((part: string) => {
    setPending(prev => {
      if (!prev.has(part)) return prev;
      const next = new Set(prev);
      next.delete(part);
      return next;
    });
  }, []);

  const segmentId = query.segment || query.cohort;
  const segmentQuery = useWebsiteSegmentQuery(websiteId, segmentId);
  usePartReady('segment', !segmentQuery.isLoading && !segmentQuery.isFetching, handlePartReady);

  const reportTitle = tr(labels.trafficReport);
  const wholeDays = isWholeDays(startDate, endDate);
  const formatRange = (start: Date, end: Date) => formatDateRange(start, end, locale, wholeDays);

  const presetLabel = getPresetLabel(value, +offset);
  const periodText = [presetLabel, formatRange(startDate, endDate)].filter(Boolean).join(' · ');

  const filterLines = [
    ...(query.segment && segmentQuery.data
      ? [`${t(labels.segment)} ${operatorLabels.eq} ${segmentQuery.data.name || query.segment}`]
      : []),
    ...(query.cohort && segmentQuery.data
      ? [`${t(labels.cohort)} ${operatorLabels.eq} ${segmentQuery.data.name || query.cohort}`]
      : []),
    ...filters.map(({ type, name, label, operator, value }) => {
      const display = isSearchOperator(operator)
        ? value
        : String(value)
            .split(',')
            .map(v => formatValue(v, type || name))
            .join(', ');

      return `${label ?? name} ${operatorLabels[operator] ?? operator} ${display}`;
    }),
    ...(query.match === 'any' && filters.length > 1
      ? [`${t(labels.match)}: ${t(labels.matchAny)}`]
      : []),
    ...(query.excludeBounce ? [t(labels.excludeBounce)] : []),
  ];

  useEffect(() => {
    if (pending.size === 0 && !notified.current) {
      notified.current = true;
      onReady?.(
        getReportFilename([
          reportTitle,
          website?.name,
          format(startDate, 'yyyy-MM-dd'),
          isSameDay(startDate, endDate) ? null : format(endDate, 'yyyy-MM-dd'),
        ]),
      );
    }
  }, [pending.size]);

  function getPresetLabel(dateValue: string, dateOffset: number) {
    if (!dateValue) return null;
    if (dateValue.endsWith(':all')) return t(labels.allTime);
    if (dateValue.startsWith('range:')) return t(labels.customRange);
    if (dateOffset) return null;

    const { num, unit: presetUnit } = parseDateValue(dateValue) || {};

    if (num === 0) {
      const current = {
        day: labels.today,
        week: labels.thisWeek,
        month: labels.thisMonth,
        year: labels.thisYear,
      }[presetUnit];

      return current ? t(current) : null;
    }

    const last = { hour: labels.lastHours, day: labels.lastDays, month: labels.lastMonths }[
      presetUnit
    ];

    return last ? t(last, { x: String(num) }) : null;
  }

  const meta = [
    { label: t(labels.dateRange), value: periodText },
    ...(!isAllTime && dateCompare?.startDate
      ? [
          {
            label: t(labels.previousPeriod),
            value: formatRange(dateCompare.startDate, dateCompare.endDate),
          },
        ]
      : []),
    { label: t(labels.timezone), value: timezone },
    {
      label: t(labels.filters),
      value: filterLines.length ? (
        <ul className={styles.filterList}>
          {filterLines.map(line => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : (
        t(labels.none)
      ),
    },
    { label: tr(labels.generated), value: formatDate(generatedAt, 'PPpp', locale) },
  ];

  let sectionNumber = 0;
  const nextSection = () => String(++sectionNumber).padStart(2, '0');

  return (
    <div className={styles.report} data-umami-report="">
      <header className={styles.masthead}>
        <div className={styles.eyebrow}>{reportTitle}</div>
        <h1 className={styles.title}>{website?.name}</h1>
        {website?.domain && <div className={styles.domain}>{website.domain}</div>}
      </header>

      <dl className={styles.meta}>
        {meta.map(({ label, value }) => (
          <div key={label} className={styles.metaRow}>
            <dt className={styles.metaLabel}>{label}</dt>
            <dd className={styles.metaValue}>{value}</dd>
          </div>
        ))}
      </dl>

      <Section number={nextSection()} title={t(labels.overview)}>
        <ReportSummary
          websiteId={websiteId}
          showChange={!isAllTime}
          onPartReady={handlePartReady}
        />
      </Section>

      <Section number={nextSection()} title={`${t(labels.visitors)} / ${t(labels.views)}`}>
        <ReportSeries
          websiteId={websiteId}
          startDate={startDate}
          endDate={endDate}
          unit={unit}
          onPartReady={handlePartReady}
        />
      </Section>

      {METRIC_GROUPS.map(({ title, tables }) => (
        <Section key={title} number={nextSection()} title={t(labels[title])}>
          <div className={styles.tableGrid}>
            {tables.map(({ type, title: tableTitle }) => (
              <ReportMetricTable
                key={type}
                websiteId={websiteId}
                type={type}
                title={t(labels[tableTitle])}
                onPartReady={handlePartReady}
              />
            ))}
          </div>
        </Section>
      ))}

      <Section number={nextSection()} title={t(labels.traffic)}>
        <ReportWeeklyTraffic websiteId={websiteId} onPartReady={handlePartReady} />
      </Section>

      <footer className={styles.footer}>
        <span>{website?.domain || website?.name}</span>
        <span>
          {reportTitle} · {formatDate(generatedAt, 'PPpp', locale)}
        </span>
      </footer>
    </div>
  );
}

function Section({ number, title, children }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>
        <span>{title}</span>
        <span className={styles.sectionNumber}>{number}</span>
      </h2>
      {children}
    </section>
  );
}

function Empty() {
  const { t, messages } = useMessages();

  return <div className={styles.empty}>{t(messages.noDataAvailable)}</div>;
}

function ReportSummary({
  websiteId,
  showChange,
  onPartReady,
}: {
  websiteId: string;
  showChange: boolean;
  onPartReady: OnPartReady;
}) {
  const { t, labels } = useMessages();
  const { locale } = useLocale();
  // Mismos parámetros que WebsiteMetricsBar, así que sale de caché.
  const { data, isLoading, isFetching } = useWebsiteStatsQuery({ websiteId });
  usePartReady('stats', !isLoading && !isFetching, onPartReady);

  const number = getNumberFormat(locale);
  const formatDuration = (n: number) =>
    `${n < 0 ? '-' : ''}${formatShortTime(Math.abs(~~n), ['h', 'm', 's'], ' ')}`;

  if (!data) {
    return <Empty />;
  }

  const { pageviews, visitors, visits, bounces, totaltime, comparison } = data;
  const prev = comparison || { pageviews: 0, visitors: 0, visits: 0, bounces: 0, totaltime: 0 };

  const metrics = [
    { label: t(labels.visitors), value: visitors, previous: prev.visitors, format: number.format },
    { label: t(labels.visits), value: visits, previous: prev.visits, format: number.format },
    { label: t(labels.views), value: pageviews, previous: prev.pageviews, format: number.format },
    {
      label: t(labels.bounceRate),
      value: getBounceRate(visits, bounces),
      previous: getBounceRate(prev.visits, prev.bounces),
      format: (n: number) => `${Math.round(n)}%`,
      reverseColors: true,
    },
    {
      label: t(labels.visitDuration),
      value: getAverageDuration(totaltime, visits),
      previous: getAverageDuration(prev.totaltime, prev.visits),
      format: formatDuration,
    },
  ];

  return (
    <div className={styles.metrics}>
      {metrics.map(({ label, value, previous, format, reverseColors }) => {
        const change = getPercentChange(value, previous);
        const rounded = Math.round(change);
        const isGood = reverseColors ? rounded < 0 : rounded > 0;
        const tone = rounded === 0 ? styles.flat : isGood ? styles.up : styles.down;

        return (
          <div key={label} className={styles.metric}>
            <div className={styles.metricLabel}>{label}</div>
            <div className={styles.metricValue}>{format(value)}</div>
            {showChange && (
              <>
                <div className={`${styles.metricChange} ${tone}`}>
                  {rounded > 0 ? '▲' : rounded < 0 ? '▼' : '='} {Math.abs(rounded)}%
                </div>
                <div className={styles.metricPrevious}>
                  {t(labels.previous)}: {format(previous)}
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ReportSeries({
  websiteId,
  startDate,
  endDate,
  unit,
  onPartReady,
}: {
  websiteId: string;
  startDate: Date;
  endDate: Date;
  unit: string;
  onPartReady: OnPartReady;
}) {
  const { t, labels } = useMessages();
  const { locale, dateLocale } = useLocale();
  const { data, isLoading, isFetching } = useWebsitePageviewsQuery({ websiteId });
  usePartReady('series', !isLoading && !isFetching, onPartReady);

  const rows = useMemo(
    () => buildTimeSeries(data?.pageviews, data?.sessions, startDate, endDate, unit),
    [data, startDate?.getTime(), endDate?.getTime(), unit],
  );

  if (!data || !rows.length) {
    return <Empty />;
  }

  const number = getNumberFormat(locale);
  // El año ya está en la cabecera: solo se repite si el rango cruza de año,
  // para que la fecha quepa en una línea con tres columnas.
  const sameYear = startDate?.getFullYear() === endDate?.getFullYear();
  const rowFormat =
    {
      minute: 'HH:mm',
      hour: 'd MMM HH:mm',
      day: sameYear ? 'EEE d MMM' : 'd MMM yyyy',
      week: sameYear ? 'd MMM' : 'd MMM yyyy',
      month: sameYear ? 'MMMM' : 'MMM yyyy',
      year: 'yyyy',
    }[unit] || 'PP';
  const columns = chunk(rows, getSeriesColumns(rows.length));
  // Una tabla corta (hasta un mes) no se parte: si no cabe bajo el gráfico,
  // pasa entera a la página siguiente en lugar de dejar una fila suelta.
  const keepTogether = columns[0].length <= SERIES_KEEP_TOGETHER_ROWS;

  return (
    <>
      <div className={styles.keepTogether}>
        <div className={styles.legend}>
          <span>
            <i className={styles.swatch} style={{ background: COLORS.visitors }} />
            {t(labels.visitors)}
          </span>
          <span>
            <i className={styles.swatch} style={{ background: COLORS.views }} />
            {t(labels.views)}
          </span>
        </div>
        <SeriesChart rows={rows} unit={unit} dateLocale={dateLocale} number={number} />
      </div>
      <div
        className={keepTogether ? `${styles.seriesGrid} ${styles.keepTogether}` : styles.seriesGrid}
        style={{ gridTemplateColumns: `repeat(${columns.length}, 1fr)` }}
      >
        {columns.map(column => (
          <table key={column[0].date.getTime()} className={styles.table}>
            <colgroup>
              <col />
              <col className={styles.colSeries} />
              <col className={styles.colSeries} />
            </colgroup>
            <thead>
              <tr>
                <th>{t(labels.date)}</th>
                <th className={styles.num}>{t(labels.visitors)}</th>
                <th className={styles.num}>{t(labels.views)}</th>
              </tr>
            </thead>
            <tbody>
              {column.map(({ date, visitors, views }) => (
                <tr key={date.getTime()}>
                  <td>{format(date, rowFormat, { locale: dateLocale })}</td>
                  <td className={styles.num}>{number.format(visitors)}</td>
                  <td className={styles.num}>{number.format(views)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    </>
  );
}

function SeriesChart({
  rows,
  unit,
  dateLocale,
  number,
}: {
  rows: SeriesPoint[];
  unit: string;
  dateLocale: any;
  number: Intl.NumberFormat;
}) {
  const width = 700;
  const height = 210;
  const margin = { top: 8, right: 4, bottom: 22, left: 46 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const baseline = margin.top + plotHeight;

  const { max, step } = getNiceScale(Math.max(...rows.map(r => Math.max(r.views, r.visitors))));
  const band = plotWidth / rows.length;
  const barWidth = Math.max(1, band * 0.72);
  const every = getTickInterval(rows.length);
  const y = (n: number) => baseline - (n / max) * plotHeight;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const tickFormat =
    { minute: 'HH:mm', hour: 'HH:mm', month: 'MMM yy', year: 'yyyy' }[unit] || 'd MMM';

  return (
    <svg className={styles.chart} viewBox={`0 0 ${width} ${height}`} role="img">
      {ticks.map(n => (
        <g key={n}>
          <line
            x1={margin.left}
            x2={width - margin.right}
            y1={y(n)}
            y2={y(n)}
            stroke={COLORS.grid}
          />
          <text
            x={margin.left - 6}
            y={y(n)}
            dy="0.32em"
            textAnchor="end"
            fontSize="8"
            fill={COLORS.muted}
          >
            {number.format(n)}
          </text>
        </g>
      ))}
      {rows.map(({ date, views, visitors }, i) => {
        const x = margin.left + i * band + (band - barWidth) / 2;

        return (
          <g key={date.getTime()}>
            {views > 0 && (
              <rect
                x={x}
                y={y(views)}
                width={barWidth}
                height={baseline - y(views)}
                fill={COLORS.views}
              />
            )}
            {visitors > 0 && (
              <rect
                x={x}
                y={y(visitors)}
                width={barWidth}
                height={baseline - y(visitors)}
                fill={COLORS.visitors}
              />
            )}
          </g>
        );
      })}
      <line
        x1={margin.left}
        x2={width - margin.right}
        y1={baseline}
        y2={baseline}
        stroke={COLORS.ink}
      />
      {rows.map(({ date }, i) =>
        i % every === 0 ? (
          <text
            key={date.getTime()}
            x={margin.left + i * band + band / 2}
            y={height - 6}
            textAnchor="middle"
            fontSize="8"
            fill={COLORS.muted}
          >
            {format(date, tickFormat, { locale: dateLocale })}
          </text>
        ) : null,
      )}
    </svg>
  );
}

function ReportMetricTable({
  websiteId,
  type,
  title,
  onPartReady,
}: {
  websiteId: string;
  type: string;
  title: string;
  onPartReady: OnPartReady;
}) {
  const { t, labels } = useMessages();
  const { locale } = useLocale();
  const { formatValue, formatCity } = useFormat();
  const { getRegionName } = useRegionNames(locale);
  const website = useWebsite();
  // Mismos parámetros que MetricsTable en WebsitePanels: la pestaña que está
  // abierta en pantalla ya está en caché.
  const { data, isLoading, isFetching } = useWebsiteMetricsQuery(websiteId, {
    type,
    limit: TABLE_LIMIT,
  });
  usePartReady(type, !isLoading && !isFetching, onPartReady);

  const number = getNumberFormat(locale);
  const percent = getNumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const rows = percentFilter(data as any[]);

  // La versión en texto plano de MetricLabel. Las rutas son enlaces a su
  // página: Chrome y Firefox los conservan al guardar como PDF.
  const renderLabel = ({ x: label, country }: { x: string; country?: string }) => {
    switch (type) {
      case 'path':
      case 'fullPath':
      case 'entry':
      case 'exit': {
        const url = getPageUrl(website?.domain, label);

        return url ? (
          <a className={styles.link} href={url}>
            {label}
          </a>
        ) : (
          label || `(${t(labels.none)})`
        );
      }
      case 'browser':
      case 'os':
      case 'device':
      case 'country':
        return formatValue(label, type);
      case 'city':
        return formatCity(label, country);
      case 'region':
        return getRegionName(label, country) || label;
      case 'channel':
        return labels[label] ? t(labels[label]) : label;
      default:
        return label || `(${t(labels.none)})`;
    }
  };

  return (
    <div className={styles.card}>
      <div className={styles.cardTitle}>{title}</div>
      {rows.length ? (
        <table className={styles.table}>
          <colgroup>
            <col className={styles.colRank} />
            <col />
            <col className={styles.colCount} />
            <col className={styles.colPercent} />
          </colgroup>
          <thead>
            <tr>
              <th>#</th>
              <th />
              <th className={styles.num}>{t(labels.visitors)}</th>
              <th className={styles.num}>%</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`${row.x}-${index}`}>
                <td className={styles.rank}>{String(index + 1).padStart(2, '0')}</td>
                <td className={styles.label}>
                  {renderLabel(row)}
                  <div className={styles.bar} style={{ width: `${row.z}%` }} />
                </td>
                <td className={styles.num}>{number.format(row.y)}</td>
                <td className={styles.num}>{percent.format(row.z)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Empty />
      )}
    </div>
  );
}

function ReportWeeklyTraffic({
  websiteId,
  onPartReady,
}: {
  websiteId: string;
  onPartReady: OnPartReady;
}) {
  const { t, labels } = useMessages();
  const { dateLocale } = useLocale();
  const { timezone } = useTimezone();
  const { data, isLoading, isFetching } = useWeeklyTrafficQuery(websiteId);
  usePartReady('weekly', !isLoading && !isFetching, onPartReady);

  if (!Array.isArray(data) || !data.length) {
    return <Empty />;
  }

  const { weekStartsOn = 0 } = dateLocale?.options || {};
  const days = Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7);
  const max = Math.max(1, ...data.flat().map(Number));
  const hours = Array.from({ length: 24 }, (_, i) => i);

  return (
    // Leyenda y mapa juntos: si no, la leyenda (y el título de la sección, que
    // no se separa de lo que le sigue) se quedan al pie de una página.
    <div className={styles.keepTogether}>
      <div className={styles.legend}>
        <span>
          <i className={styles.swatch} style={{ background: COLORS.visitors }} />
          {t(labels.visitors)} · {timezone}
        </span>
      </div>
      <ReportHeatmap data={data} days={days} hours={hours} max={max} dateLocale={dateLocale} />
    </div>
  );
}

function ReportHeatmap({
  data,
  days,
  hours,
  max,
  dateLocale,
}: {
  data: number[][];
  days: number[];
  hours: number[];
  max: number;
  dateLocale: any;
}) {
  return (
    <table className={styles.heatmap}>
      <thead>
        <tr>
          <th />
          {hours.map(hour => (
            <th key={hour}>{format(addHours(startOfDay(new Date()), hour), 'HH')}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {days.map(day => (
          <tr key={day}>
            <th className={styles.heatmapDay}>
              {format(getDayOfWeekAsDate(day), 'EEE', { locale: dateLocale })}
            </th>
            {hours.map(hour => {
              const count = Number(data[day]?.[hour]) || 0;
              const share = count / max;

              return (
                <td
                  key={hour}
                  style={
                    count > 0
                      ? {
                          background: `rgba(117, 148, 1, ${0.15 + share * 0.85})`,
                          color: share > 0.55 ? '#ffffff' : COLORS.ink,
                        }
                      : undefined
                  }
                >
                  {count > 0 ? count : ''}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
