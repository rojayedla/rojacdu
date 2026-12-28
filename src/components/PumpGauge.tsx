interface PumpGaugeProps {
  value: number;
  max?: number;
  label: string;
  colorVar: string;
  standby?: boolean;
}

export function PumpGauge({
  value,
  max = 2500,
  label,
  colorVar,
  standby = false,
}: PumpGaugeProps) {
  const arcLen = 245.04;
  const pct = Math.max(0, Math.min(1, value / max));
  const offset = +(arcLen * (1 - pct)).toFixed(2);

  return (
    <div className="flex flex-col items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-4">
      <svg className="block h-auto w-full max-w-[200px]" viewBox="0 0 200 122" aria-label={label}>
        <path
          d="M 22 104 A 78 78 0 0 1 178 104"
          fill="none"
          stroke="var(--bg-surface-elevated)"
          strokeWidth="13"
          strokeLinecap="round"
        />
        <path
          d="M 22 104 A 78 78 0 0 1 178 104"
          fill="none"
          stroke={`var(${colorVar})`}
          strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={arcLen}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 220ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
        <text
          x="100"
          y="75"
          textAnchor="middle"
          fill={standby ? 'var(--text-secondary)' : 'var(--text-primary)'}
          fontFamily="IBM Plex Mono, monospace"
          fontSize="24"
          fontWeight="600"
        >
          {Math.round(value).toLocaleString('en-GB')}
        </text>
        <text
          x="100"
          y="94"
          textAnchor="middle"
          fill="var(--text-muted)"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="10"
        >
          {standby ? 'L/MIN (STANDBY)' : `L/MIN · MAX ${max.toLocaleString('en-GB')}`}
        </text>
        <text
          x="22"
          y="118"
          textAnchor="middle"
          fill="var(--text-muted)"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="10"
        >
          0
        </text>
        <text
          x="178"
          y="118"
          textAnchor="middle"
          fill="var(--text-muted)"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="10"
        >
          {max.toLocaleString('en-GB')}
        </text>
      </svg>
    </div>
  );
}
