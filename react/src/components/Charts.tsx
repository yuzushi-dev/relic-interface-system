'use client';

import React, { forwardRef, useEffect, useRef } from 'react';
import * as engine from '../core/charts.js';
import type { Band, Chart, IntradayPoint, Sample, ScrubPoint } from '../core/charts.js';

export type { Band, IntradayPoint, Sample, ScrubPoint };

/** Without `children`: the chart fills its element, and React would remove the drawing to write them. */
type DivProps = Omit<React.HTMLAttributes<HTMLDivElement>, 'onScrub' | 'children'>;

/** Options that change what is written, not what is drawn. */
const TEXT_ONLY = ['format', 'onScrub'] as const;

/**
 * Keeps one chart alive for the life of the component and updates it in place. New callbacks on
 * every render (`format={(v) => …}`) are picked up without redrawing.
 */
function useChart<D, O extends object>(
  create: (el: Element, data: D, options: O) => SVGSVGElement,
  data: D,
  options: O,
) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<Chart<D, O> | undefined>(undefined);
  const drawn = useRef<unknown[] | undefined>(undefined);
  const latest = useRef({ create, data, options });
  latest.current = { create, data, options };

  const entries = Object.entries(options).filter(([name]) => !(TEXT_ONLY as readonly string[]).includes(name));
  const inputs = [data, ...entries.map(([, value]) => value)];

  useEffect(() => {
    const now = latest.current;
    chart.current = engine.chartOf(now.create(host.current!, now.data, now.options)) as Chart<D, O>;
    return () => {
      chart.current?.destroy();
      chart.current = undefined;
      drawn.current = undefined;
    };
  }, []);

  useEffect(() => {
    const before = drawn.current;
    drawn.current = inputs;
    if (!before) return; // Just created with these inputs
    if (inputs.some((value, i) => !Object.is(value, before[i]))) chart.current?.update(data, options);
    else chart.current?.configure(options);
  });

  return host;
}

function mergeRefs<T>(own: React.RefObject<T>, outer: React.ForwardedRef<T>) {
  return (node: T | null) => {
    (own as React.MutableRefObject<T | null>).current = node;
    if (typeof outer === 'function') outer(node);
    else if (outer) outer.current = node;
  };
}

/* ============================================================================
   1. LINE CHART
   ========================================================================== */

export interface LineChartProps extends DivProps {
  /** Readings in order. `null`, `undefined` and `NaN` are drawn as gaps, never as zero. */
  points: readonly Sample[];
  /** Optional X-axis category labels corresponding to points */
  categories?: string[];
  /** Primary line color (CSS token or hex) */
  color?: string;
  /** Telemetry measurement unit (e.g. ' bpm', ' ms', ' %') */
  unit?: string;
  /** Bottom of the scale (default: lowest reading) */
  min?: number;
  /** Top of the scale (default: highest reading) */
  max?: number;
  /** Whether to render the soft neon area under the curve (default: true) */
  area?: boolean;
  /** Number of vertical grid subdivisions (default: 6) */
  gridX?: number;
  /** Number of horizontal grid subdivisions (default: 4) */
  gridY?: number;
  /** Whether mouse/touch/keyboard inspection is enabled (default: true) */
  interactive?: boolean;
  /** Whether continuous ambient phosphor micro-sweep is active (default: true) */
  ambientSweep?: boolean;
  /** Whether to play the 750ms entry stroke animation (default: true) */
  animate?: boolean;
  /** Accessible name of the chart */
  label?: string;
  /** Replaces the generated data summary read by screen readers */
  summary?: string;
  /** Written where there is no reading (default: "NO DATA") */
  noDataLabel?: string;
  /** Chart height in pixels (default: 140) */
  height?: number;
  /** Fixed width in pixels (if omitted, the chart follows its container) */
  width?: number;
  /** Custom formatter function for HUD value display */
  format?: (val: number) => string;
  /** Called when the inspected point changes (or null on leave) */
  onScrub?: (point: ScrubPoint | null) => void;
}

export const LineChart = forwardRef<HTMLDivElement, LineChartProps>(function LineChart(
  {
    points,
    categories,
    color = 'var(--ris-cyan, #6fb3c9)',
    unit,
    min,
    max,
    area = true,
    gridX = 6,
    gridY = 4,
    interactive = true,
    ambientSweep = true,
    animate = true,
    label,
    summary,
    noDataLabel,
    height = 140,
    width,
    format,
    onScrub,
    className = '',
    style,
    ...rest
  },
  ref,
) {
  const host = useChart(engine.line, points, {
    width,
    autosize: true,
    height,
    color,
    unit,
    categories,
    min,
    max,
    area,
    gridX,
    gridY,
    interactive,
    ambientSweep,
    animate,
    label,
    summary,
    noDataLabel,
    format,
    onScrub,
  });
  return (
    <div
      ref={mergeRefs(host, ref)}
      className={`ris-chart-container ris-chart-line ${className}`.trim()}
      style={{ position: 'relative', width: width ? `${width}px` : '100%', minHeight: `${height}px`, ...style }}
      {...rest}
      children={undefined}
    />
  );
});

LineChart.displayName = 'LineChart';

/* ============================================================================
   2. BAR CHART
   ========================================================================== */

export interface BarChartProps extends DivProps {
  /** Value of each column. A missing one is drawn as a gap; a negative one grows downwards. */
  values: readonly Sample[];
  /** Category titles for each column */
  categories?: string[];
  /** Primary bar color */
  color?: string;
  /** Telemetry measurement unit */
  unit?: string;
  /** Inter-column gap in pixels (default: 3) */
  gap?: number;
  /** Index of bar to highlight with full brightness */
  highlight?: number;
  /** Interactive hover and keyboard navigation (default: true) */
  interactive?: boolean;
  /** Continuous ambient phosphor micro-sweep (default: false) */
  ambientSweep?: boolean;
  /** Staggered bar entry animation (default: true) */
  animate?: boolean;
  /** Accessible name of the chart */
  label?: string;
  /** Replaces the generated data summary read by screen readers */
  summary?: string;
  /** Written where there is no reading (default: "NO DATA") */
  noDataLabel?: string;
  /** Height in pixels (default: 140) */
  height?: number;
  /** Optional fixed width (otherwise follows the container) */
  width?: number;
  /** Custom formatter function for values */
  format?: (val: number) => string;
  /** Called when the inspected bar changes (or null on leave) */
  onScrub?: (point: ScrubPoint | null) => void;
}

export const BarChart = forwardRef<HTMLDivElement, BarChartProps>(function BarChart(
  {
    values,
    categories,
    color,
    unit,
    gap = 3,
    highlight,
    interactive = true,
    ambientSweep = false,
    animate = true,
    label,
    summary,
    noDataLabel,
    height = 140,
    width,
    format,
    onScrub,
    className = '',
    style,
    ...rest
  },
  ref,
) {
  const host = useChart(engine.bars, values, {
    width,
    autosize: true,
    height,
    color,
    unit,
    categories,
    gap,
    highlight,
    interactive,
    ambientSweep,
    animate,
    label,
    summary,
    noDataLabel,
    format,
    onScrub,
  });
  return (
    <div
      ref={mergeRefs(host, ref)}
      className={`ris-chart-container ris-chart-bars ${className}`.trim()}
      style={{ position: 'relative', width: width ? `${width}px` : '100%', minHeight: `${height}px`, ...style }}
      {...rest}
      children={undefined}
    />
  );
});

BarChart.displayName = 'BarChart';

/* ============================================================================
   3. INTRADAY CHART
   ========================================================================== */

export interface IntradayChartProps extends DivProps {
  /** Readings with their time in ms. A missing `v` is drawn as a gap. */
  points: readonly IntradayPoint[];
  /** Usual range, drawn as a band behind the trace */
  baseline?: { median: number; lo: number; hi: number };
  /** Readings from this value up are marked as peaks (default: top of the baseline) */
  peakThreshold?: number;
  /** A silence longer than this many ms is drawn as a gap */
  maxGap?: number;
  /** Visible window in ms, the same as in EventLanes (default: from the first to the last reading) */
  start?: number;
  end?: number;
  /** Hours between two labels (default: 3) */
  hourStep?: number;
  /** Bottom of the scale */
  min?: number;
  /** Top of the scale */
  max?: number;
  color?: string;
  unit?: string;
  interactive?: boolean;
  ambientSweep?: boolean;
  animate?: boolean;
  /** Accessible name of the chart */
  label?: string;
  /** Replaces the generated data summary read by screen readers */
  summary?: string;
  /** Written where there is no reading (default: "NO DATA") */
  noDataLabel?: string;
  /** Height in pixels (default: 140) */
  height?: number;
  /** Optional fixed width (otherwise follows the container) */
  width?: number;
  format?: (val: number) => string;
  /** Called when the inspected point changes (or null on leave) */
  onScrub?: (point: ScrubPoint | null) => void;
}

export const IntradayChart = forwardRef<HTMLDivElement, IntradayChartProps>(function IntradayChart(
  {
    points,
    baseline,
    peakThreshold,
    maxGap,
    start,
    end,
    hourStep,
    min,
    max,
    color,
    unit,
    interactive = true,
    ambientSweep = true,
    animate = true,
    label,
    summary,
    noDataLabel,
    height = 140,
    width,
    format,
    onScrub,
    className = '',
    style,
    ...rest
  },
  ref,
) {
  const host = useChart(engine.intraday, points, {
    width,
    autosize: true,
    height,
    color,
    unit,
    baseline,
    peakThreshold,
    maxGap,
    start,
    end,
    hourStep,
    min,
    max,
    interactive,
    ambientSweep,
    animate,
    label,
    summary,
    noDataLabel,
    format,
    onScrub,
  });
  return (
    <div
      ref={mergeRefs(host, ref)}
      className={`ris-chart-container ris-chart-intraday ${className}`.trim()}
      style={{ position: 'relative', width: width ? `${width}px` : '100%', minHeight: `${height}px`, ...style }}
      {...rest}
      children={undefined}
    />
  );
});

IntradayChart.displayName = 'IntradayChart';

/* ============================================================================
   4. GAUGE CHART
   ========================================================================== */

export interface GaugeChartProps extends DivProps {
  /** Value from 0.0 to 1.0. A missing value is written, not drawn as zero. */
  value: Sample;
  /** Descriptive caption label (e.g. 'THROTTLE', 'BUFFER') */
  caption?: string;
  /** Unit suffix (default: '%') */
  unit?: string;
  /** Number of tactical segmented bars (default: 16) */
  segments?: number;
  /** Active segment fill color */
  color?: string;
  /** Exposed as a meter (default) or as an image */
  interactive?: boolean;
  /** Segments light up in sequence on entry (default: true) */
  animate?: boolean;
  /** Accessible label */
  label?: string;
  /** Written when there is no reading (default: "NO DATA") */
  noDataLabel?: string;
  /** Chart height (default: 64) */
  height?: number;
  /** Chart width (default: 120) */
  width?: number;
  /** Text of the value (from 0.0 to 1.0) */
  format?: (val: number) => string;
  /** @deprecated A gauge has a single value: this was never called. */
  onScrub?: (value: number | null) => void;
}

export const GaugeChart = forwardRef<HTMLDivElement, GaugeChartProps>(function GaugeChart(
  {
    value,
    caption = 'GAUGE',
    unit = '%',
    segments = 16,
    color,
    interactive = true,
    animate = true,
    label,
    noDataLabel,
    height = 64,
    width = 120,
    format,
    onScrub: _unused,
    className = '',
    style,
    ...rest
  },
  ref,
) {
  const host = useChart(engine.gauge, value, {
    width,
    height,
    segments,
    caption,
    unit,
    color,
    interactive,
    animate,
    label,
    noDataLabel,
    format,
  });
  return (
    <div
      ref={mergeRefs(host, ref)}
      className={`ris-chart-container ris-chart-gauge ${className}`.trim()}
      style={{ position: 'relative', width: `${width}px`, height: `${height}px`, display: 'inline-block', ...style }}
      {...rest}
      children={undefined}
    />
  );
});

GaugeChart.displayName = 'GaugeChart';

/* ============================================================================
   5. SPARKLINE
   ========================================================================== */

export interface SparklineProps extends DivProps {
  /** Readings in order; missing ones leave a gap */
  points: readonly Sample[];
  /** Color of sparkline stroke */
  color?: string;
  /** Bottom of the scale (default: lowest reading) */
  min?: number;
  /** Top of the scale (default: highest reading) */
  max?: number;
  /** Sparkline width in pixels (default: 96) */
  width?: number;
  /** Fill the width of the container instead */
  autosize?: boolean;
  /** Tint the area under the trace */
  area?: boolean;
  /** Sparkline height in pixels (default: 28) */
  height?: number;
  /** Accessible label */
  label?: string;
  /** Replaces the generated data summary read by screen readers */
  summary?: string;
}

export const Sparkline = forwardRef<HTMLDivElement, SparklineProps>(function Sparkline(
  {
    points,
    color = 'var(--ris-cyan, #6fb3c9)',
    min,
    max,
    width = 96,
    autosize = false,
    area,
    height = 28,
    label = 'sparkline',
    summary,
    className = '',
    style,
    ...rest
  },
  ref,
) {
  const host = useChart(engine.spark, points, { width: autosize ? undefined : width, autosize, area, height, color, min, max, label, summary });
  return (
    <div
      ref={mergeRefs(host, ref)}
      className={`ris-chart-container ris-chart-spark ${className}`.trim()}
      style={{
        position: 'relative',
        width: autosize ? '100%' : `${width}px`,
        height: `${height}px`,
        display: autosize ? 'block' : 'inline-block',
        verticalAlign: 'middle',
        ...style,
      }}
      {...rest}
      children={undefined}
    />
  );
});

Sparkline.displayName = 'Sparkline';

/* ============================================================================
   6. EEG WAVEFORM
   ========================================================================== */

export interface EegWaveformProps extends DivProps {
  /** Multi-channel biometric signal matrices: [channel_1_samples[], channel_2_samples[], ...] */
  channels: readonly (readonly Sample[])[];
  /** Color array for channels */
  colors?: string[];
  /** Fixed width in pixels (otherwise follows the container) */
  width?: number;
  /** Height in pixels (default: 160) */
  height?: number;
  /** Accessible label */
  label?: string;
  /** Replaces the generated data summary read by screen readers */
  summary?: string;
  /** Written where there is no reading (default: "NO DATA") */
  noDataLabel?: string;
}

export const EegWaveform = forwardRef<HTMLDivElement, EegWaveformProps>(function EegWaveform(
  {
    channels,
    colors,
    width,
    height = 160,
    label = 'eeg multi-channel waveform',
    summary,
    noDataLabel,
    className = '',
    style,
    ...rest
  },
  ref,
) {
  const host = useChart(engine.eegWaveform, channels, {
    width,
    autosize: true,
    height,
    colors,
    label,
    summary,
    noDataLabel,
  });
  return (
    <div
      ref={mergeRefs(host, ref)}
      className={`ris-chart-container ris-chart-eeg ${className}`.trim()}
      style={{ position: 'relative', width: width ? `${width}px` : '100%', minHeight: `${height}px`, ...style }}
      {...rest}
      children={undefined}
    />
  );
});

EegWaveform.displayName = 'EegWaveform';

/* ============================================================================
   7. BANDS
   ========================================================================== */

export interface BandsChartProps extends DivProps {
  /** One row per band, `value` from 0 to 1 */
  bands: readonly Band[];
  color?: string;
  /** Rows grow in sequence on entry (default: true) */
  animate?: boolean;
  /** Accessible label */
  label?: string;
  /** Written where there is no reading (default: "NO DATA") */
  noDataLabel?: string;
  /** Text of a value (default: percentage) */
  format?: (val: number) => string;
  /** Optional fixed width (otherwise follows the container) */
  width?: number;
}

export const BandsChart = forwardRef<HTMLDivElement, BandsChartProps>(function BandsChart(
  { bands, color, animate = true, label, noDataLabel, format, width, className = '', style, ...rest },
  ref,
) {
  const host = useChart(engine.bands, bands, { width, autosize: true, color, animate, label, noDataLabel, format });
  return (
    <div
      ref={mergeRefs(host, ref)}
      className={`ris-chart-container ris-chart-bands ${className}`.trim()}
      style={{ position: 'relative', width: width ? `${width}px` : '100%', ...style }}
      {...rest}
      children={undefined}
    />
  );
});

BandsChart.displayName = 'BandsChart';
