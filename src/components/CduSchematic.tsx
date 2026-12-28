import { computeDerivedMetrics } from '../data/cduData';
import type { CduUnit, UnitSubTab } from '../types/cdu';

interface CduSchematicProps {
  unit: CduUnit;
  onSelectTab: (tab: UnitSubTab) => void;
}

export function CduSchematic({ unit, onSelectTab }: CduSchematicProps) {
  const m = computeDerivedMetrics(unit);
  const { pump1, pump2, pump3 } = unit.pumps;
  const hx = unit.heatExchanger;
  const valve = unit.valve;
  const vibr = unit.vibr;

  const vibrIsWarn = vibr.velrms1 >= vibr.isoLimitWarn * 0.88;
  const filtIsWarn = valve.filter25Bar >= 0.56;

  return (
    <div className="w-full overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2">
      <svg
        className="block h-auto w-full min-w-[680px]"
        viewBox="0 0 760 365"
        role="img"
        aria-label={`${unit.id} liquid-to-liquid CDU loop telemetry schematic`}
      >
        {/* Zone backgrounds */}
        <rect
          x="8"
          y="10"
          width="214"
          height="345"
          rx="8"
          fill="var(--bg-surface-subtle)"
          stroke="var(--border-hairline)"
          strokeWidth="1"
        />
        <text
          x="20"
          y="30"
          fill="var(--text-secondary)"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="10"
        >
          Primary Loop · FWS (Water)
        </text>

        <rect
          x="234"
          y="10"
          width="144"
          height="345"
          rx="8"
          fill="var(--bg-surface-subtle)"
          stroke="var(--border-hairline)"
          strokeWidth="1"
        />
        <text
          x="246"
          y="30"
          fill="var(--text-secondary)"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="10"
        >
          Heat Exchanger
        </text>

        <rect
          x="390"
          y="10"
          width="362"
          height="345"
          rx="8"
          fill="var(--bg-surface-subtle)"
          stroke="var(--border-hairline)"
          strokeWidth="1"
        />
        <text
          x="402"
          y="30"
          fill="var(--text-secondary)"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="10"
        >
          Secondary Loop · TCS ({unit.fluid})
        </text>

        {/* Primary pipes */}
        <path d="M 24 105 H 254" stroke="var(--series-cyan)" strokeWidth="3" fill="none" />
        <path d="M 254 275 H 24" stroke="var(--series-amber)" strokeWidth="3" fill="none" />
        <polygon points="215,100 225,105 215,110" fill="var(--series-cyan)" />
        <polygon points="225,270 215,275 225,280" fill="var(--series-amber)" />

        {/* Secondary pipes */}
        <path d="M 358 105 H 612 V 134" stroke="var(--series-sage)" strokeWidth="3" fill="none" />
        <path d="M 612 238 V 275 H 564" stroke="var(--series-coral)" strokeWidth="3" fill="none" />
        <path d="M 404 275 H 358" stroke="var(--series-coral)" strokeWidth="3" fill="none" />
        <polygon points="568,100 578,105 568,110" fill="var(--series-sage)" />
        <polygon points="384,270 374,275 384,280" fill="var(--series-coral)" />

        {/* Node: FWS Supply & Valve */}
        <g
          className="cursor-pointer transition-opacity hover:opacity-90"
          onClick={() => onSelectTab('valve')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onSelectTab('valve')}
        >
          <rect
            x="22"
            y="58"
            width="184"
            height="68"
            rx="6"
            fill="var(--bg-surface)"
            stroke="var(--border-strong)"
          />
          <text
            x="32"
            y="77"
            fill="var(--text-muted)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            FWS Supply &amp; {valve.tag}
          </text>
          <text
            x="32"
            y="97"
            fill="var(--series-cyan)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="12"
            fontWeight="600"
          >
            {hx.fwsSupplyC.toFixed(1)} °C · {hx.fwsFlowLpm.toLocaleString('en-GB')} L/m
          </text>
          <text
            x="32"
            y="115"
            fill="var(--text-secondary)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            Valve: {valve.positionPct.toFixed(1)}% ({valve.mode})
          </text>
        </g>

        {/* Node: FWS Return */}
        <g
          className="cursor-pointer transition-opacity hover:opacity-90"
          onClick={() => onSelectTab('hx')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onSelectTab('hx')}
        >
          <rect
            x="22"
            y="232"
            width="184"
            height="66"
            rx="6"
            fill="var(--bg-surface)"
            stroke="var(--border-strong)"
          />
          <text
            x="32"
            y="251"
            fill="var(--text-muted)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            FWS Return to Plant
          </text>
          <text
            x="32"
            y="271"
            fill="var(--series-amber)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="12"
            fontWeight="600"
          >
            {hx.fwsReturnC.toFixed(1)} °C (ΔT {m.fwsDt.toFixed(1)} K)
          </text>
          <text
            x="32"
            y="287"
            fill="var(--text-secondary)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            {unit.coolingClass} Free-Cooling
          </text>
        </g>

        {/* Node: Plate Heat Exchanger */}
        <g
          className="cursor-pointer transition-opacity hover:opacity-90"
          onClick={() => onSelectTab('hx')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onSelectTab('hx')}
        >
          <rect
            x="252"
            y="74"
            width="108"
            height="226"
            rx="6"
            fill="var(--bg-surface)"
            stroke="var(--accent-primary)"
            strokeWidth="1.5"
          />
          <line x1="274" y1="115" x2="274" y2="230" stroke="var(--border-strong)" strokeWidth="2" />
          <line x1="290" y1="115" x2="290" y2="230" stroke="var(--series-cyan)" strokeWidth="2" />
          <line x1="306" y1="115" x2="306" y2="230" stroke="var(--border-strong)" strokeWidth="2" />
          <line x1="322" y1="115" x2="322" y2="230" stroke="var(--series-sage)" strokeWidth="2" />
          <line x1="338" y1="115" x2="338" y2="230" stroke="var(--border-strong)" strokeWidth="2" />
          <text
            x="306"
            y="98"
            textAnchor="middle"
            fill="var(--text-primary)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
            fontWeight="600"
          >
            {hx.tag}
          </text>
          <text
            x="306"
            y="255"
            textAnchor="middle"
            fill={m.atd > hx.designAtdC + 0.8 ? 'var(--status-warn)' : 'var(--status-ok)'}
            fontFamily="IBM Plex Mono, monospace"
            fontSize="11"
            fontWeight="600"
          >
            ATD {m.atd.toFixed(1)} °C
          </text>
          <text
            x="306"
            y="273"
            textAnchor="middle"
            fill="var(--text-secondary)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            {m.qFwsKw.toLocaleString('en-GB')} kW
          </text>
          <text
            x="306"
            y="289"
            textAnchor="middle"
            fill="var(--text-muted)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            Fouling {hx.foulingIndexPct}%
          </text>
        </g>

        {/* Node: Filtration & Supply */}
        <g
          className="cursor-pointer transition-opacity hover:opacity-90"
          onClick={() => onSelectTab('valve')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onSelectTab('valve')}
        >
          <rect
            x="404"
            y="58"
            width="160"
            height="72"
            rx="6"
            fill="var(--bg-surface)"
            stroke={filtIsWarn ? 'var(--status-warn)' : 'var(--border-strong)'}
          />
          <text
            x="414"
            y="77"
            fill="var(--text-muted)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            Filtration &amp; Supply
          </text>
          <text
            x="414"
            y="97"
            fill="var(--series-sage)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="12"
            fontWeight="600"
          >
            {hx.tcsSupplyC.toFixed(1)} °C · {valve.dischargeBar.toFixed(2)} bar
          </text>
          <text
            x="414"
            y="115"
            fill={filtIsWarn ? 'var(--status-warn)' : 'var(--text-secondary)'}
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            25 µm ΔP: {valve.filter25Bar.toFixed(2)} bar
          </text>
        </g>

        {/* Node: Vibration Sensor (velrms1 / accrms1) */}
        <g
          className="cursor-pointer transition-opacity hover:opacity-90"
          onClick={() => onSelectTab('vibr')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onSelectTab('vibr')}
        >
          <rect
            x="404"
            y="142"
            width="160"
            height="54"
            rx="6"
            fill="var(--bg-surface)"
            stroke={vibrIsWarn ? 'var(--status-warn)' : 'var(--border-strong)'}
          />
          <text
            x="414"
            y="161"
            fill="var(--text-muted)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            Vibration Sensors
          </text>
          <text
            x="414"
            y="181"
            fill={vibrIsWarn ? 'var(--status-warn)' : 'var(--status-ok)'}
            fontFamily="IBM Plex Mono, monospace"
            fontSize="11"
            fontWeight="600"
          >
            {vibr.velrms1.toFixed(2)} mm/s · {vibr.accrms1.toFixed(2)} g
          </text>
        </g>

        {/* Node: 3-Pump Skid */}
        <g
          className="cursor-pointer transition-opacity hover:opacity-90"
          onClick={() => onSelectTab('pumps')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onSelectTab('pumps')}
        >
          <rect
            x="404"
            y="208"
            width="160"
            height="130"
            rx="6"
            fill="var(--bg-surface)"
            stroke="var(--border-strong)"
          />
          <text
            x="414"
            y="227"
            fill="var(--text-muted)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            N+1 Pump Skid (1–3)
          </text>
          <text
            x="414"
            y="248"
            fill={pump1.role === 'standby' ? 'var(--status-warn)' : 'var(--status-ok)'}
            fontFamily="IBM Plex Mono, monospace"
            fontSize="11"
            fontWeight="600"
          >
            {pump1.code} · {pump1.role === 'standby' ? 'Standby' : `${pump1.flowrate.toLocaleString('en-GB')} L/m`}
          </text>
          <text
            x="414"
            y="268"
            fill={pump2.role === 'standby' ? 'var(--status-warn)' : 'var(--status-ok)'}
            fontFamily="IBM Plex Mono, monospace"
            fontSize="11"
            fontWeight="600"
          >
            {pump2.code} · {pump2.role === 'standby' ? 'Standby' : `${pump2.flowrate.toLocaleString('en-GB')} L/m`}
          </text>
          <text
            x="414"
            y="288"
            fill={pump3.role === 'standby' ? 'var(--status-warn)' : 'var(--status-ok)'}
            fontFamily="IBM Plex Mono, monospace"
            fontSize="11"
            fontWeight="600"
          >
            {pump3.code} · {pump3.role === 'standby' ? 'Standby' : `${pump3.flowrate.toLocaleString('en-GB')} L/m`}
          </text>
          <text
            x="414"
            y="309"
            fill="var(--text-secondary)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            Suction: {valve.suctionBar.toFixed(2)} bar
          </text>
          <text
            x="414"
            y="325"
            fill="var(--text-secondary)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            TCS Ret: {hx.tcsReturnC.toFixed(1)} °C
          </text>
        </g>

        {/* Node: IT Rack Cold Plates */}
        <g
          className="cursor-pointer transition-opacity hover:opacity-90"
          onClick={() => onSelectTab('hx')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onSelectTab('hx')}
        >
          <rect
            x="582"
            y="134"
            width="154"
            height="104"
            rx="6"
            fill="var(--bg-surface)"
            stroke="var(--border-strong)"
          />
          <text
            x="594"
            y="154"
            fill="var(--text-muted)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            IT Rack Cold Plates
          </text>
          <text
            x="594"
            y="175"
            fill="var(--text-primary)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="12"
            fontWeight="600"
          >
            {m.qTcsKw.toLocaleString('en-GB')} kW Load
          </text>
          <text
            x="594"
            y="195"
            fill="var(--series-cyan)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="12"
            fontWeight="600"
          >
            {m.totalTcsFlow.toLocaleString('en-GB')} L/min
          </text>
          <text
            x="594"
            y="214"
            fill="var(--text-secondary)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            Dew margin +{m.tcsMarginC.toFixed(1)} °C
          </text>
          <text
            x="594"
            y="228"
            fill="var(--text-muted)"
            fontFamily="IBM Plex Mono, monospace"
            fontSize="10"
          >
            ΔP {m.dpBar.toFixed(2)} bar ({m.dpPsi} psi)
          </text>
        </g>
      </svg>
    </div>
  );
}
