import { useEffect, useRef } from 'react';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ChartDataset,
  type ChartType,
} from 'chart.js';

Chart.register(
  LineController,
  BarController,
  LineElement,
  BarElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Filler,
  Legend,
  Tooltip
);

function cssVar(name: string, fallback = ''): string {
  if (typeof window === 'undefined') return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

export interface ChartSeriesInput {
  label: string;
  data: number[];
  colorVar: string;
  fill?: boolean;
  dashed?: boolean;
  borderWidth?: number;
  yAxisID?: string;
}

interface TelemetryChartProps {
  type?: 'line' | 'bar';
  labels: string[];
  datasets: ChartSeriesInput[];
  yTitle?: string;
  yMin?: number;
  yMax?: number;
  y1Title?: string;
  y1Min?: number;
  y1Max?: number;
  heightClass?: string;
  themeKey: 'dark' | 'light';
}

export function TelemetryChart({
  type = 'line',
  labels,
  datasets,
  yTitle,
  yMin,
  yMax,
  y1Title,
  y1Min,
  y1Max,
  heightClass = 'h-[270px]',
  themeKey,
}: TelemetryChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<ChartType, number[], string> | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const gridColor = cssVar('--chart-grid', 'rgba(100,120,130,0.2)');
    const textMuted = cssVar('--text-secondary', '#9cb0b8');
    const textPrimary = cssVar('--text-primary', '#edf3f5');
    const tooltipBg = cssVar('--chart-tooltip-bg', '#111a1e');
    const tooltipBorder = cssVar('--chart-tooltip-border', '#364f5a');
    const monoFont = '"IBM Plex Mono", monospace';

    const resolvedDatasets: ChartDataset<ChartType, number[]>[] = datasets.map((ds) => {
      const color = cssVar(ds.colorVar, ds.colorVar);
      if (type === 'bar') {
        return {
          type: 'bar',
          label: ds.label,
          data: ds.data,
          backgroundColor: color,
          borderRadius: 3,
          maxBarThickness: 28,
        };
      }
      return {
        type: 'line',
        label: ds.label,
        data: ds.data,
        borderColor: color,
        backgroundColor: ds.fill ? `${color}1f` : 'transparent',
        fill: Boolean(ds.fill),
        borderWidth: ds.borderWidth ?? 2,
        borderDash: ds.dashed ? [5, 4] : undefined,
        tension: 0.28,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHoverBackgroundColor: color,
        yAxisID: ds.yAxisID ?? 'y',
      };
    });

    const scales: Record<string, unknown> = {
      x: {
        grid: { display: false },
        ticks: {
          color: textMuted,
          font: { family: monoFont, size: 11 },
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 8,
        },
        border: { color: gridColor },
      },
      y: {
        min: yMin,
        max: yMax,
        position: 'left',
        title: {
          display: Boolean(yTitle),
          text: yTitle ?? '',
          color: textMuted,
          font: { family: monoFont, size: 11 },
        },
        grid: { color: gridColor },
        ticks: {
          color: textMuted,
          font: { family: monoFont, size: 11 },
        },
        border: { display: false },
      },
    };

    if (y1Title) {
      scales.y1 = {
        min: y1Min,
        max: y1Max,
        position: 'right',
        title: {
          display: true,
          text: y1Title,
          color: textMuted,
          font: { family: monoFont, size: 11 },
        },
        grid: { drawOnChartArea: false },
        ticks: {
          color: textMuted,
          font: { family: monoFont, size: 11 },
        },
        border: { display: false },
      };
    }

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    chartRef.current = new Chart(ctx, {
      type,
      data: {
        labels,
        datasets: resolvedDatasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            align: 'start',
            labels: {
              color: textMuted,
              font: { family: monoFont, size: 11 },
              boxWidth: 10,
              boxHeight: 10,
              padding: 14,
              usePointStyle: true,
              pointStyle: 'rectRounded',
            },
          },
          tooltip: {
            backgroundColor: tooltipBg,
            borderColor: tooltipBorder,
            borderWidth: 1,
            titleColor: textPrimary,
            bodyColor: textPrimary,
            titleFont: { family: monoFont, size: 11 },
            bodyFont: { family: monoFont, size: 12 },
            padding: 10,
          },
        },
        scales: scales as never,
      },
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
    // Rebuild only on theme / chart config change; data updates happen below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, yTitle, yMin, yMax, y1Title, y1Min, y1Max, themeKey, datasets.length]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.data.labels = labels;
    datasets.forEach((ds, idx) => {
      const target = chart.data.datasets[idx];
      if (!target) return;
      const color = cssVar(ds.colorVar, ds.colorVar);
      target.label = ds.label;
      target.data = ds.data;
      if (type === 'line') {
        target.borderColor = color;
        target.backgroundColor = ds.fill ? `${color}1f` : 'transparent';
      } else {
        target.backgroundColor = color;
      }
    });
    chart.update('none');
  }, [labels, datasets, type]);

  return (
    <div className={`relative w-full ${heightClass}`}>
      <canvas ref={canvasRef} />
    </div>
  );
}
