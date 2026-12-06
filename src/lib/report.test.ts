import { describe, expect, test } from 'vitest';
import {
  buildTimeSeries,
  chunk,
  formatDateRange,
  getAverageDuration,
  getBounceRate,
  getNiceScale,
  getPercentChange,
  getReportFilename,
  getSeriesColumns,
  getTickInterval,
  isWholeDays,
} from './report';

describe('buildTimeSeries', () => {
  test('fills every day of the range and leaves gaps at zero', () => {
    const rows = buildTimeSeries(
      [
        { x: '2026-11-01 00:00:00', y: 10 },
        { x: '2026-11-03 00:00:00', y: 4 },
      ],
      [{ x: '2026-11-01 00:00:00', y: 6 }],
      new Date(2026, 10, 1),
      new Date(2026, 10, 3, 23, 59, 59),
      'day',
    );

    expect(rows.map(({ views, visitors }) => [views, visitors])).toEqual([
      [10, 6],
      [0, 0],
      [4, 0],
    ]);
    expect(rows[1].date).toEqual(new Date(2026, 10, 2));
  });

  test('builds one point per hour for a single day', () => {
    const rows = buildTimeSeries(
      [{ x: '2026-11-09 14:00:00', y: 3 }],
      [],
      new Date(2026, 10, 9),
      new Date(2026, 10, 9, 23, 59, 59),
      'hour',
    );

    expect(rows).toHaveLength(24);
    expect(rows[14].views).toBe(3);
  });

  test('returns nothing for an unknown unit', () => {
    expect(buildTimeSeries([], [], new Date(), new Date(), 'decade')).toEqual([]);
  });
});

describe('getPercentChange', () => {
  test.each([
    [120, 100, 20],
    [50, 100, -50],
    [10, 0, 100],
    [0, 0, 0],
  ])('%s vs %s → %s %', (value, previous, expected) => {
    expect(getPercentChange(value, previous)).toBe(expected);
  });
});

describe('rates', () => {
  test('bounce rate caps bounces at visits and avoids NaN', () => {
    expect(getBounceRate(200, 50)).toBe(25);
    expect(getBounceRate(10, 30)).toBe(100);
    expect(getBounceRate(0, 0)).toBe(0);
  });

  test('average duration avoids NaN', () => {
    expect(getAverageDuration(600, 4)).toBe(150);
    expect(getAverageDuration(0, 0)).toBe(0);
  });
});

describe('getNiceScale', () => {
  test.each([
    [0, 4, 1],
    [3, 3, 1],
    [9, 10, 2],
    [87, 100, 25],
    [1234, 1500, 500],
  ])('max %s → axis up to %s in steps of %s', (value, max, step) => {
    expect(getNiceScale(value)).toEqual({ max, step });
  });
});

describe('date range header', () => {
  const today = [new Date(2026, 11, 6), new Date(2026, 11, 6, 23, 59, 59, 999)] as const;

  test('detects ranges that run from midnight to midnight', () => {
    expect(isWholeDays(...today)).toBe(true);
    expect(isWholeDays(new Date(2026, 11, 5, 17), new Date(2026, 11, 6, 17, 59, 59, 999))).toBe(
      false,
    );
  });

  test('shows a single day without a time', () => {
    expect(formatDateRange(...today, 'es-ES', true)).toBe('6 dic 2026');
  });

  test('hides the minute that getCompareDate leaves over', () => {
    // El periodo anterior a "hoy" según getCompareDate('prev', ...).
    expect(
      formatDateRange(
        new Date(2026, 11, 5, 0, 1),
        new Date(2026, 11, 6, 0, 0, 59, 999),
        'es-ES',
        true,
      ),
    ).toBe('5 dic 2026');
    // Y el de "últimos 30 días".
    expect(
      formatDateRange(
        new Date(2026, 9, 6, 0, 1),
        new Date(2026, 10, 6, 0, 0, 59, 999),
        'es-ES',
        true,
      ),
    ).toBe('6 oct 2026 — 5 nov 2026');
  });

  test('keeps the time for ranges that are not whole days', () => {
    expect(
      formatDateRange(
        new Date(2026, 11, 5, 17),
        new Date(2026, 11, 6, 17, 59, 59, 999),
        'es-ES',
        false,
      ),
    ).toBe('5 dic 2026, 17:00 — 6 dic 2026, 17:59');
    expect(
      formatDateRange(new Date(2026, 11, 6, 10), new Date(2026, 11, 6, 12), 'es-ES', false),
    ).toBe('6 dic 2026, 10:00 — 12:00');
  });
});

describe('layout helpers', () => {
  test('labels at most 12 ticks', () => {
    expect(getTickInterval(7)).toBe(1);
    expect(getTickInterval(31)).toBe(3);
    expect(getTickInterval(365)).toBe(31);
  });

  test('spreads long series across columns', () => {
    expect(getSeriesColumns(7)).toBe(1);
    expect(getSeriesColumns(14)).toBe(2);
    expect(getSeriesColumns(31)).toBe(3);
    expect(getSeriesColumns(91)).toBe(3);
  });

  test('chunks consecutively', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([
      [1, 2, 3],
      [4, 5],
    ]);
    expect(chunk([], 3)).toEqual([]);
  });
});

describe('getReportFilename', () => {
  test('joins parts and strips characters a filesystem rejects', () => {
    expect(getReportFilename(['Informe de tráfico', 'Mi web: blog/es', null, '2026-11-01'])).toBe(
      'Informe de tráfico - Mi web- blog-es - 2026-11-01',
    );
  });
});
