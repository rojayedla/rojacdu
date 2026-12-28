interface DewPointScaleProps {
  dewPointC: number;
  fwsSupplyC: number;
  tcsSupplyC: number;
  tcsReturnC: number;
}

export function DewPointScale({
  dewPointC,
  fwsSupplyC,
  tcsSupplyC,
  tcsReturnC,
}: DewPointScaleProps) {
  const pxPerC = 820 / 45;
  const clampX = (c: number) => Math.max(40, Math.min(860, 40 + c * pxPerC));

  const xTd = clampX(dewPointC);
  const xBuf = clampX(dewPointC + 3.0);
  const xFws = clampX(fwsSupplyC);
  const xTcs = clampX(tcsSupplyC);
  const xRet = clampX(tcsReturnC);
  const xAshrae = clampX(15.0);

  return (
    <div className="w-full overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
      <svg
        className="block h-auto w-full min-w-[620px]"
        viewBox="0 0 900 112"
        role="img"
        aria-label="Condensation safety band comparing room dew point against FWS and TCS supply temperatures"
      >
        <rect
          x="40"
          y="48"
          width="820"
          height="16"
          rx="4"
          fill="var(--bg-surface-elevated)"
        />
        <rect
          x="40"
          y="48"
          width={Math.max(0, xTd - 40)}
          height="16"
          rx="4"
          fill="var(--status-crit-bg)"
          stroke="var(--status-crit)"
          strokeWidth="1"
        />
        <rect
          x={xTd}
          y="48"
          width={Math.max(0, xBuf - xTd)}
          height="16"
          fill="var(--status-warn-bg)"
          stroke="var(--status-warn)"
          strokeWidth="1"
        />
        <rect
          x={xBuf}
          y="48"
          width={Math.max(0, 860 - xBuf)}
          height="16"
          rx="4"
          fill="var(--status-ok-bg)"
        />

        {[0, 10, 20, 30, 40, 45].map((tick) => (
          <text
            key={tick}
            x={clampX(tick)}
            y="84"
            textAnchor={tick === 45 ? 'end' : 'middle'}
            fill="var(--text-muted)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            {tick} °C
          </text>
        ))}

        {/* Dew point marker */}
        <g transform={`translate(${xTd.toFixed(1)}, 0)`}>
          <line x1="0" y1="36" x2="0" y2="70" stroke="var(--status-crit)" strokeWidth="2" />
          <text
            x="0"
            y="20"
            textAnchor="middle"
            fill="var(--status-crit)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="11"
            fontWeight="600"
          >
            Td {dewPointC.toFixed(1)} °C
          </text>
        </g>

        {/* ASHRAE 15 °C ceiling */}
        <g transform={`translate(${xAshrae.toFixed(1)}, 0)`}>
          <line
            x1="0"
            y1="42"
            x2="0"
            y2="68"
            stroke="var(--status-warn)"
            strokeWidth="1.5"
            strokeDasharray="3,2"
          />
          <text
            x="0"
            y="102"
            textAnchor="middle"
            fill="var(--status-warn)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            ASHRAE 15 °C Max
          </text>
        </g>

        {/* FWS Supply */}
        <g transform={`translate(${xFws.toFixed(1)}, 0)`}>
          <line x1="0" y1="36" x2="0" y2="70" stroke="var(--series-cyan)" strokeWidth="2" />
          <text
            x="-6"
            y="20"
            textAnchor="end"
            fill="var(--series-cyan)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="11"
            fontWeight="600"
          >
            FWS {fwsSupplyC.toFixed(1)} °C
          </text>
        </g>

        {/* TCS Supply */}
        <g transform={`translate(${xTcs.toFixed(1)}, 0)`}>
          <line x1="0" y1="36" x2="0" y2="70" stroke="var(--series-sage)" strokeWidth="2.5" />
          <text
            x="6"
            y="32"
            textAnchor="start"
            fill="var(--series-sage)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="11"
            fontWeight="600"
          >
            TCS Sup {tcsSupplyC.toFixed(1)} °C
          </text>
        </g>

        {/* TCS Return */}
        <g transform={`translate(${xRet.toFixed(1)}, 0)`}>
          <line x1="0" y1="36" x2="0" y2="70" stroke="var(--series-coral)" strokeWidth="2" />
          <text
            x="0"
            y="20"
            textAnchor="middle"
            fill="var(--series-coral)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="11"
            fontWeight="600"
          >
            TCS Ret {tcsReturnC.toFixed(1)} °C
          </text>
        </g>
      </svg>
    </div>
  );
}
