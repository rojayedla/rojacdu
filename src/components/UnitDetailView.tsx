import {
  Activity,
  Cpu,
  Gauge,
  LayoutDashboard,
  RotateCw,
  Sliders,
  Thermometer,
} from 'lucide-react';
import { computeDerivedMetrics, formatUtcTimestamp, HORIZON_CONFIG } from '../data/cduData';
import type { CduUnit, TimeWindow, UnitSubTab } from '../types/cdu';
import { CduSchematic } from './CduSchematic';
import { DewPointScale } from './DewPointScale';
import { PumpGauge } from './PumpGauge';
import { StatusText } from './StatusText';
import { TelemetryChart } from './TelemetryChart';

interface UnitDetailViewProps {
  unit: CduUnit;
  subTab: UnitSubTab;
  timeWindow: TimeWindow;
  themeKey: 'dark' | 'light';
  onChangeSubTab: (tab: UnitSubTab) => void;
  onRotateStandby: (unitId: CduUnit['id']) => void;
  onUpdateValve: (unitId: CduUnit['id'], mode: 'auto' | 'manual', setpointPct?: number) => void;
}

const SUB_TABS: { id: UnitSubTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'pumps', label: 'Pumps (1–3)', icon: Cpu },
  { id: 'hx', label: 'Heat Exchanger', icon: Thermometer },
  { id: 'vibr', label: 'Vibration (vibr)', icon: Activity },
  { id: 'valve', label: 'Valve & Hydraulics', icon: Gauge },
];

export function UnitDetailView({
  unit,
  subTab,
  timeWindow,
  themeKey,
  onChangeSubTab,
  onRotateStandby,
  onUpdateValve,
}: UnitDetailViewProps) {
  const m = computeDerivedMetrics(unit);
  const { pump1, pump2, pump3 } = unit.pumps;
  const hx = unit.heatExchanger;
  const vibr = unit.vibr;
  const valve = unit.valve;

  return (
    <div className="flex flex-col gap-6">
      {/* Unit header summary */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {unit.id} — {unit.code}
            </h1>
            <StatusText status={unit.status} />
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {unit.site} · {unit.location} · Liquid-to-Liquid Direct-to-Chip · 2 MW Rated ·{' '}
            {unit.coolingClass} · {unit.fluid}
          </p>
        </div>

        <div className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
          Last poll: {formatUtcTimestamp(unit.lastUpdatedIso)}
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div
        role="tablist"
        aria-label={`${unit.id} subsystem views`}
        className="flex flex-wrap gap-1 border-b border-[var(--border-hairline)] pb-px"
      >
        {SUB_TABS.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeSubTab(t.id)}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* OVERVIEW TAB */}
      {subTab === 'overview' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">IT Heat Load</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {m.qTcsKw.toLocaleString('en-GB')}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">kW</span>
              </div>
              <div className="mt-1 font-mono text-xs text-[var(--series-cyan)]">
                {m.capPct}% capacity · FWS {m.qFwsKw.toLocaleString('en-GB')} kW
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Total TCS Flow</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {m.totalTcsFlow.toLocaleString('en-GB')}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">L/min</span>
              </div>
              <div className="mt-1 font-mono text-xs text-[var(--status-ok)]">
                {m.activePumpCount} Duty, {m.standbyCount} Standby (N+1)
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Approach Temp (ATD)</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {m.atd.toFixed(1)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">°C</span>
              </div>
              <div
                className={`mt-1 font-mono text-xs ${
                  m.atd > hx.designAtdC + 0.8
                    ? 'text-[var(--status-warn)]'
                    : 'text-[var(--status-ok)]'
                }`}
              >
                Design spec: {hx.designAtdC.toFixed(1)} °C
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Dew-Point Margin</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                +{m.tcsMarginC.toFixed(1)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">°C</span>
              </div>
              <div className="mt-1 font-mono text-xs text-[var(--text-secondary)]">
                Room {hx.ambientTempC.toFixed(1)} °C · Td {m.dewPointC.toFixed(1)} °C
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">velrms1 / Header ΔP</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {vibr.velrms1.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">mm/s</span>
              </div>
              <div className="mt-1 font-mono text-xs text-[var(--text-secondary)]">
                ΔP {m.dpBar.toFixed(2)} bar · Leak: {m.dryZones}/4 dry
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-stretch">
            <section className="xl:col-span-7 flex flex-col gap-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    Liquid-to-Liquid CDU Loop Architecture
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Click any subsystem block (pumps, heat exchanger, vibration, valve) to inspect
                  </p>
                </div>
                <span className="font-mono text-xs text-[var(--status-ok)]">
                  Balance variance {m.balanceVariancePct}%
                </span>
              </div>
              <CduSchematic unit={unit} onSelectTab={onChangeSubTab} />
            </section>

            <section className="xl:col-span-5 flex flex-col justify-between gap-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Subsystem Summary
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  N+1 pump matrix, condensation guard, and sensor telemetry
                </p>

                <div className="mt-4 divide-y divide-[var(--border-hairline)] text-sm">
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[var(--text-secondary)]">pump1 ({pump1.code})</span>
                    <span className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                      {pump1.flowrate} L/m · {pump1.pressure.toFixed(2)} bar · {pump1.temp.toFixed(1)} °C
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[var(--text-secondary)]">pump2 ({pump2.code})</span>
                    <span className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                      {pump2.flowrate} L/m · {pump2.pressure.toFixed(2)} bar · {pump2.temp.toFixed(1)} °C
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[var(--text-secondary)]">pump3 ({pump3.code})</span>
                    <span className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                      {pump3.role === 'standby'
                        ? 'Standby · Auto-Ready'
                        : `${pump3.flowrate} L/m · ${pump3.pressure.toFixed(2)} bar`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[var(--text-secondary)]">Condensation Guard</span>
                    <span className="font-mono text-xs tabular-nums text-[var(--status-ok)]">
                      +{m.fwsMarginC.toFixed(1)} °C FWS · +{m.tcsMarginC.toFixed(1)} °C TCS
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[var(--text-secondary)]">Vibration (velrms1 / accrms1)</span>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        vibr.velrms1 >= vibr.isoLimitWarn * 0.88
                          ? 'text-[var(--status-warn)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {vibr.velrms1.toFixed(2)} mm/s · {vibr.accrms1.toFixed(2)} g
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[var(--text-secondary)]">Control Valve ({valve.tag})</span>
                    <span className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                      {valve.positionPct.toFixed(1)}% ({valve.mode}) · {valve.actuatorMa.toFixed(1)} mA
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[var(--text-secondary)]">Leak Grid (L1–L4)</span>
                    <span className="font-mono text-xs tabular-nums text-[var(--status-ok)]">
                      {m.dryZones}/4 Dry · {m.totalMoistureMl.toFixed(2)} mL
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => onChangeSubTab('vibr')}
                  className="rounded-md border border-[var(--border-strong)] px-3 py-2 font-mono text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] whitespace-nowrap"
                >
                  Open Vibration View
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSubTab('valve')}
                  className="rounded-md border border-[var(--border-strong)] px-3 py-2 font-mono text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] whitespace-nowrap"
                >
                  Control Valve
                </button>
              </div>
            </section>
          </div>

          <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Thermal Envelope &amp; Dew-Point Trend
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  TCS Return, TCS Supply, FWS Supply, and Calculated Dew Point Td (°C) ·{' '}
                  {HORIZON_CONFIG[timeWindow].label}
                </p>
              </div>
            </div>
            <TelemetryChart
              heightClass="h-[300px]"
              labels={unit.series.labels}
              yTitle="Temperature (°C)"
              themeKey={themeKey}
              datasets={[
                { label: 'TCS Return (°C)', data: unit.series.tcsReturn, colorVar: '--series-coral' },
                { label: 'TCS Supply (°C)', data: unit.series.tcsSupply, colorVar: '--series-sage', fill: true },
                { label: 'FWS Supply (°C)', data: unit.series.fwsSupply, colorVar: '--series-cyan', fill: true },
                { label: 'Dew Point Td (°C)', data: unit.series.dewPoint, colorVar: '--status-crit', dashed: true, borderWidth: 1.5 },
              ]}
            />
          </section>
        </div>
      )}

      {/* PUMPS TAB (pump1, pump2, pump3) */}
      {subTab === 'pumps' && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4">
            <div>
              <div className="font-display text-base font-semibold text-[var(--text-primary)]">
                N+1 Redundancy &amp; Duty Rotation
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Delivered {m.totalTcsFlow.toLocaleString('en-GB')} / 5,000 L/min duty ceiling · Combined
                power {m.totalPumpKw.toFixed(1)} kW · Next auto-rotation in {unit.rotationHoursRemaining} h
              </p>
            </div>
            <button
              type="button"
              onClick={() => onRotateStandby(unit.id)}
              className="inline-flex items-center gap-2 rounded-md bg-[var(--accent-primary)] px-4 py-2 font-mono text-xs font-semibold text-[#081214] transition-opacity hover:opacity-90 whitespace-nowrap"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Rotate Standby to Duty</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {[pump1, pump2, pump3].map((p, idx) => {
              const isStandby = p.role === 'standby';
              const colorVar =
                idx === 0 ? '--series-cyan' : idx === 1 ? '--series-sage' : '--series-amber';
              const vel =
                idx === 0 ? vibr.velrms1 : idx === 1 ? vibr.velrms2 : vibr.velrms3;
              return (
                <section
                  key={p.id}
                  className="flex flex-col gap-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                        {p.label} ({p.code})
                      </h2>
                      <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
                        {p.role === 'duty1'
                          ? 'Primary Duty 1'
                          : p.role === 'duty2'
                            ? 'Primary Duty 2'
                            : 'Hot Standby N+1'}
                      </p>
                    </div>
                    <StatusText
                      status={isStandby ? 'standby' : 'healthy'}
                      label={isStandby ? 'Standby' : 'Running'}
                    />
                  </div>

                  <PumpGauge
                    value={p.flowrate}
                    label={`${unit.id} ${p.label} flow rate gauge`}
                    colorVar={colorVar}
                    standby={isStandby}
                  />

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">
                        {p.flowKey}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                        {p.flowrate.toLocaleString('en-GB')} L/min
                      </div>
                    </div>
                    <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">
                        {p.pressureKey}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                        {p.pressure.toFixed(2)} bar
                      </div>
                    </div>
                    <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">
                        {p.tempKey}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                        {p.temp.toFixed(1)} °C
                      </div>
                    </div>
                    <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">
                        Shaft / VFD
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                        {p.rpm.toLocaleString('en-GB')} · {p.vfdHz.toFixed(1)} Hz
                      </div>
                    </div>
                    <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">
                        Power / Hours
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                        {p.powerKw.toFixed(1)} kW · {p.cumulativeHours.toLocaleString('en-GB')}h
                      </div>
                    </div>
                    <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">
                        Vib / Bearing
                      </div>
                      <div
                        className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                          vel >= vibr.isoLimitWarn * 0.88
                            ? 'text-[var(--status-warn)]'
                            : 'text-[var(--status-ok)]'
                        }`}
                      >
                        {vel.toFixed(2)} mm/s · {p.bearingHealth}%
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Per-Pump Flow Distribution
              </h2>
              <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
                Individual output (flowrate1, flowrate2, flowrate3) vs 2,500 L/min ceiling
              </p>
              <TelemetryChart
                labels={unit.series.labels}
                yTitle="Flow (L/min)"
                yMin={0}
                yMax={2500}
                themeKey={themeKey}
                datasets={[
                  { label: `pump1 (${pump1.code})`, data: unit.series.pump1Flow, colorVar: '--series-cyan', fill: true },
                  { label: `pump2 (${pump2.code})`, data: unit.series.pump2Flow, colorVar: '--series-sage' },
                  { label: `pump3 (${pump3.code})`, data: unit.series.pump3Flow, colorVar: '--series-amber', dashed: true },
                ]}
              />
            </section>

            <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Pump Vibration Velocity Trend
              </h2>
              <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
                velrms1 &amp; velrms2 (mm/s) vs ISO 10816 Advisory (2.8 mm/s)
              </p>
              <TelemetryChart
                labels={unit.series.labels}
                yTitle="Velocity RMS (mm/s)"
                yMin={0}
                yMax={3.4}
                themeKey={themeKey}
                datasets={[
                  { label: 'velrms1 (pump1)', data: unit.series.velrms1, colorVar: '--series-cyan' },
                  { label: 'velrms2 (pump2)', data: unit.series.velrms2, colorVar: '--series-sage' },
                  {
                    label: 'ISO Advisory (2.8 mm/s)',
                    data: unit.series.labels.map(() => vibr.isoLimitWarn),
                    colorVar: '--status-warn',
                    dashed: true,
                    borderWidth: 1.5,
                  },
                ]}
              />
            </section>
          </div>
        </div>
      )}

      {/* HEAT EXCHANGER TAB */}
      {subTab === 'hx' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Room Ambient</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {hx.ambientTempC.toFixed(1)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">°C</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                RH {hx.humidityPct.toFixed(1)}% · Hall manifold mean
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Dew Point (Td)</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--series-cyan)]">
                {m.dewPointC.toFixed(1)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">°C</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                Magnus-Tetens · ASHRAE max 15 °C
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">TCS Margin</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--status-ok)]">
                +{m.tcsMarginC.toFixed(1)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">°C</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                FWS margin +{m.fwsMarginC.toFixed(1)} °C (safe &gt; +3.0 °C)
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">HX Fouling Index</div>
              <div
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  hx.foulingIndexPct > 15 ? 'text-[var(--status-warn)]' : 'text-[var(--status-ok)]'
                }`}
              >
                {hx.foulingIndexPct.toFixed(1)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">%</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                {hx.tag} · {hx.plateCount} stainless plates
              </div>
            </div>
          </div>

          <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Dew-Point &amp; Condensation Safety Band
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Thermal separation between dew point (Td) and primary/secondary supply loops
                </p>
              </div>
              <StatusText status="healthy" label="Zero Condensation Risk" />
            </div>
            <DewPointScale
              dewPointC={m.dewPointC}
              fwsSupplyC={hx.fwsSupplyC}
              tcsSupplyC={hx.tcsSupplyC}
              tcsReturnC={hx.tcsReturnC}
            />
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="mb-4 flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    Primary (FWS) vs Secondary (TCS) Balance
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Q = (Flow ÷ 60) × ρ × cₚ × ΔT
                  </p>
                </div>
                <span className="font-mono text-xs text-[var(--status-ok)]">
                  {m.balanceVariancePct}% variance
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-left font-mono text-xs text-[var(--text-muted)]">
                      <th className="py-2.5 pr-4 font-medium">Parameter</th>
                      <th className="py-2.5 px-3 text-right font-medium">Primary (FWS)</th>
                      <th className="py-2.5 pl-3 text-right font-medium">Secondary (TCS)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    <tr>
                      <td className="py-2.5 text-[var(--text-secondary)]">Working Fluid</td>
                      <td className="py-2.5 text-right font-mono text-xs">Treated Water</td>
                      <td className="py-2.5 text-right font-mono text-xs">{unit.fluid}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-[var(--text-secondary)]">Supply Temp</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{hx.fwsSupplyC.toFixed(1)} °C</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{hx.tcsSupplyC.toFixed(1)} °C</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-[var(--text-secondary)]">Return Temp</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{hx.fwsReturnC.toFixed(1)} °C</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{hx.tcsReturnC.toFixed(1)} °C</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-[var(--text-secondary)]">ΔT Rise</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{m.fwsDt.toFixed(1)} K</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{m.tcsDt.toFixed(1)} K</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-[var(--text-secondary)]">Volumetric Flow</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{hx.fwsFlowLpm.toLocaleString('en-GB')} L/min</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{m.totalTcsFlow.toLocaleString('en-GB')} L/min</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-[var(--text-secondary)]">HX Pressure Drop</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{hx.hxFwsDpBar.toFixed(2)} bar</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{hx.hxTcsDpBar.toFixed(2)} bar</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 font-medium text-[var(--text-primary)]">Energy Transfer (Q)</td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-[var(--series-cyan)]">
                        {m.qFwsKw.toLocaleString('en-GB')} kW
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-[var(--series-sage)]">
                        {m.qTcsKw.toLocaleString('en-GB')} kW (+{m.pumpHeatKw})
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Approach Temperature Difference (ATD)
              </h2>
              <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
                TCS Supply minus FWS Supply vs {hx.designAtdC.toFixed(1)} °C design target
              </p>
              <TelemetryChart
                labels={unit.series.labels}
                yTitle="ATD (°C)"
                yMin={1.5}
                yMax={5.5}
                themeKey={themeKey}
                datasets={[
                  { label: 'Measured ATD (°C)', data: unit.series.atd, colorVar: '--series-cyan', fill: true },
                  {
                    label: 'Design Spec (3.0 °C)',
                    data: unit.series.labels.map(() => hx.designAtdC),
                    colorVar: '--series-sage',
                    dashed: true,
                    borderWidth: 1.5,
                  },
                ]}
              />
            </section>
          </div>
        </div>
      )}

      {/* VIBRATION TAB (vibr: velrms1, accrms1) */}
      {subTab === 'vibr' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">velrms1 (Pump 1)</div>
              <div
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  vibr.velrms1 >= vibr.isoLimitWarn * 0.88
                    ? 'text-[var(--status-warn)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {vibr.velrms1.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">mm/s</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                ISO 10816 Warn: {vibr.isoLimitWarn} mm/s
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">accrms1 (Pump 1)</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {vibr.accrms1.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">g</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                High-frequency bearing envelope
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">velrms2 / accrms2</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {vibr.velrms2.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">
                  mm/s · {vibr.accrms2.toFixed(2)} g
                </span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                Pump 2 drive-end radial channel
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Health Index</div>
              <div
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  vibr.healthIndexPct < 93 ? 'text-[var(--status-warn)]' : 'text-[var(--status-ok)]'
                }`}
              >
                {vibr.healthIndexPct.toFixed(1)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">%</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                Min bearing RUL: {m.lowestBearingPump.rulDays} d ({m.lowestBearingPump.code})
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Harmonic Vibration Spectrum (FFT)
              </h2>
              <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
                Shaft order amplitude (mm/s) across active pumps
              </p>
              <TelemetryChart
                type="bar"
                labels={vibr.fftLabels}
                yTitle="Amplitude (mm/s)"
                themeKey={themeKey}
                datasets={[
                  { label: `${pump1.code} FFT`, data: vibr.fftPump1, colorVar: '--series-cyan' },
                  { label: `${pump2.code} FFT`, data: vibr.fftPump2, colorVar: '--series-amber' },
                ]}
              />
            </section>

            <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Live velrms1 &amp; accrms1 Trend
              </h2>
              <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
                Dual-axis RMS velocity (mm/s) and acceleration (g)
              </p>
              <TelemetryChart
                labels={unit.series.labels}
                yTitle="velrms1 (mm/s)"
                yMin={0}
                y1Title="accrms1 (g)"
                y1Min={0}
                themeKey={themeKey}
                datasets={[
                  { label: 'velrms1 (mm/s)', data: unit.series.velrms1, colorVar: '--series-cyan', yAxisID: 'y' },
                  { label: 'accrms1 (g)', data: unit.series.accrms1, colorVar: '--series-amber', yAxisID: 'y1' },
                ]}
              />
            </section>
          </div>

          <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <div className="border-b border-[var(--border-hairline)] px-5 py-4">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Vibration Sensor Channel Matrix
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-left font-mono text-xs text-[var(--text-muted)]">
                    <th className="px-5 py-3 font-medium">Sensor Tag</th>
                    <th className="px-4 py-3 font-medium">Location</th>
                    <th className="px-4 py-3 text-right font-medium">velrms (mm/s)</th>
                    <th className="px-4 py-3 text-right font-medium">accrms (g)</th>
                    <th className="px-4 py-3 text-right font-medium">Peak Freq</th>
                    <th className="px-4 py-3 text-right font-medium">Skin Temp</th>
                    <th className="px-5 py-3 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {vibr.channels.map((ch) => (
                    <tr key={ch.id} className="hover:bg-[var(--bg-surface-subtle)]">
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-[var(--text-primary)]">
                        {ch.sensorTag}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {ch.location}{' '}
                        <span className="font-mono text-xs text-[var(--text-muted)]">
                          ({ch.velRmsKey}, {ch.accRmsKey})
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--text-primary)]">
                        {ch.velRms.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--text-primary)]">
                        {ch.accRms.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {ch.peakFreqHz.toFixed(1)} Hz
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {ch.tempC.toFixed(1)} °C
                      </td>
                      <td className="px-5 py-3 text-right">
                        <StatusText status={ch.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* VALVE & HYDRAULICS TAB */}
      {subTab === 'valve' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Control Valve ({valve.tag})</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {valve.positionPct.toFixed(1)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">% Open</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                Mode: {valve.mode.toUpperCase()} · {valve.actuatorMa.toFixed(2)} mA
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Header ΔP</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--series-cyan)]">
                {m.dpBar.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">bar</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                {m.dpPsi} psi (80 psi ceiling)
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Suction / Discharge</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {valve.suctionBar.toFixed(2)} / {valve.dischargeBar.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">bar</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                NPSH margin safe
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">25 µm Filter ΔP</div>
              <div
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  valve.filter25Bar >= 0.56 ? 'text-[var(--status-warn)]' : 'text-[var(--status-ok)]'
                }`}
              >
                {valve.filter25Bar.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">bar</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                Service trigger: 0.80 bar
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Interactive valve actuator control */}
            <section className="flex flex-col gap-5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[var(--text-primary)]">
                    <Sliders className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                    <span>Modulating Valve Control ({valve.tag})</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Adjust valve opening to observe live impact on FWS flow and approach temp
                  </p>
                </div>

                <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5">
                  <button
                    type="button"
                    onClick={() => onUpdateValve(unit.id, 'auto')}
                    className={`rounded px-3 py-1 font-mono text-xs font-medium transition-colors ${
                      valve.mode === 'auto'
                        ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary-fg)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Auto PID
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateValve(unit.id, 'manual', valve.positionPct)}
                    className={`rounded px-3 py-1 font-mono text-xs font-medium transition-colors ${
                      valve.mode === 'manual'
                        ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary-fg)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Manual
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-[var(--text-muted)]">Valve Position Setpoint</span>
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {valve.setpointPct.toFixed(1)}% ({valve.actuatorMa.toFixed(2)} mA)
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={0.5}
                  value={valve.setpointPct}
                  onChange={(e) => onUpdateValve(unit.id, 'manual', Number(e.target.value))}
                  aria-label={`${unit.id} modulating valve setpoint`}
                  className="valve-slider w-full"
                />
                <div className="flex justify-between font-mono text-[10px] text-[var(--text-muted)]">
                  <span>20% Min</span>
                  <span>60% Mid</span>
                  <span>100% Full Open</span>
                </div>
              </div>

              {/* Filtration & utilization bars */}
              <div className="flex flex-col gap-4 border-t border-[var(--border-hairline)] pt-4">
                <div>
                  <div className="mb-1.5 flex justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">Secondary Filter (25 µm) ΔP</span>
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">
                      {valve.filter25Bar.toFixed(2)} / 0.80 bar
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface-elevated)]">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${Math.min(100, (valve.filter25Bar / 0.8) * 100)}%`,
                        backgroundColor:
                          valve.filter25Bar >= 0.56 ? 'var(--status-warn)' : 'var(--status-ok)',
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">Primary Strainer (200 µm) ΔP</span>
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">
                      {valve.strainer200Bar.toFixed(2)} / 0.60 bar
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface-elevated)]">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${Math.min(100, (valve.strainer200Bar / 0.6) * 100)}%`,
                        backgroundColor: 'var(--series-cyan)',
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">External ΔP Utilization (80 psi limit)</span>
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">
                      {m.dpPsi} / 80.0 psi ({m.dpUtilPct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface-elevated)]">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${Math.min(100, m.dpUtilPct)}%`,
                        backgroundColor: 'var(--series-sage)',
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] pt-2 text-xs">
                <div className="flex justify-between py-2">
                  <span className="text-[var(--text-secondary)]">Actuator Response Time</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">{valve.responseTimeMs} ms</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[var(--text-secondary)]">Expansion Bladder / Make-Up (24h)</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {valve.expansionBar.toFixed(2)} bar · {valve.makeupLitres24h.toFixed(1)} L
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[var(--text-secondary)]">Quick-Disconnects</span>
                  <span className="font-mono text-[var(--status-ok)]">{valve.racksSeated}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[var(--text-secondary)]">Fluid Chemistry (PG25)</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {valve.fluidQuality.glycolPct}% · pH {valve.fluidQuality.ph} · {valve.fluidQuality.conductivityUsCm} µS/cm
                  </span>
                </div>
              </div>
            </section>

            <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Header Pressure Telemetry
              </h2>
              <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
                Discharge, Header ΔP, and Suction pressure (bar)
              </p>
              <TelemetryChart
                heightClass="h-[310px]"
                labels={unit.series.labels}
                yTitle="Pressure (bar)"
                themeKey={themeKey}
                datasets={[
                  { label: 'Discharge (bar)', data: unit.series.discharge, colorVar: '--series-cyan' },
                  { label: 'Header ΔP (bar)', data: unit.series.dpBar, colorVar: '--series-sage', fill: true },
                  { label: 'Suction (bar)', data: unit.series.suction, colorVar: '--series-amber' },
                ]}
              />
            </section>
          </div>

          <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Control Valve Opening &amp; Filter ΔP Trend
            </h2>
            <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
              Dual-axis view of FWS modulating valve (%) and 25 µm secondary filter ΔP (bar)
            </p>
            <TelemetryChart
              labels={unit.series.labels}
              yTitle="Valve Open (%)"
              yMin={0}
              yMax={100}
              y1Title="Filter ΔP (bar)"
              y1Min={0}
              y1Max={0.85}
              themeKey={themeKey}
              datasets={[
                { label: `${valve.tag} Opening (%)`, data: unit.series.valvePos, colorVar: '--series-cyan', yAxisID: 'y' },
                { label: '25 µm Filter ΔP (bar)', data: unit.series.filter25, colorVar: '--series-amber', yAxisID: 'y1' },
              ]}
            />
          </section>
        </div>
      )}
    </div>
  );
}
