import { useMemo, useState } from 'react';
import { ArrowRight, Server } from 'lucide-react';
import { computeDerivedMetrics, formatRelativeAge, HORIZON_CONFIG } from '../data/cduData';
import type { CduAlert, CduUnit, TimeWindow, UnitId, UnitSubTab } from '../types/cdu';
import { StatusText } from './StatusText';
import { TelemetryChart } from './TelemetryChart';

interface FleetOverviewViewProps {
  units: CduUnit[];
  alerts: CduAlert[];
  timeWindow: TimeWindow;
  themeKey: 'dark' | 'light';
  onOpenUnit: (unitId: UnitId, tab?: UnitSubTab) => void;
}

export function FleetOverviewView({
  units,
  alerts,
  timeWindow,
  themeKey,
  onOpenUnit,
}: FleetOverviewViewProps) {
  const [siteFilter, setSiteFilter] = useState<string>('all');

  const sites = useMemo(() => Array.from(new Set(units.map((u) => u.site))), [units]);
  const filteredUnits = useMemo(
    () => (siteFilter === 'all' ? units : units.filter((u) => u.site === siteFilter)),
    [units, siteFilter]
  );

  const stats = useMemo(() => {
    const healthy = filteredUnits.filter((u) => u.status === 'healthy').length;
    const warning = filteredUnits.filter((u) => u.status === 'warning').length;
    const critical = filteredUnits.filter((u) => u.status === 'critical').length;
    const totalLoadKw = filteredUnits.reduce(
      (sum, u) => sum + computeDerivedMetrics(u).qTcsKw,
      0
    );
    const totalFlowLpm = filteredUnits.reduce(
      (sum, u) => sum + computeDerivedMetrics(u).totalTcsFlow,
      0
    );
    const activeAlerts = alerts.filter(
      (a) =>
        a.state === 'active' &&
        (siteFilter === 'all' || filteredUnits.some((u) => u.id === a.unitId))
    ).length;
    return { healthy, warning, critical, totalLoadKw, totalFlowLpm, activeAlerts };
  }, [filteredUnits, alerts, siteFilter]);

  const cdu1 = units.find((u) => u.id === 'CDU1') ?? units[0];
  const cdu2 = units.find((u) => u.id === 'CDU2') ?? units[1] ?? units[0];

  return (
    <div className="flex flex-col gap-6">
      {/* Toolbar filter row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Fleet Overview
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Live condition monitoring across Flowserve Noctis liquid-to-liquid cooling units ·{' '}
            {HORIZON_CONFIG[timeWindow].label}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label
            htmlFor="fleet-site-filter"
            className="font-mono text-xs text-[var(--text-muted)] whitespace-nowrap"
          >
            Site
          </label>
          <select
            id="fleet-site-filter"
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 pr-8 text-sm text-[var(--text-primary)]"
          >
            <option value="all">All Sites</option>
            {sites.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Fleet KPI summary strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="font-mono text-xs text-[var(--text-muted)]">Total CDUs</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
            {filteredUnits.length}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">Noctis 2 MW skids</div>
        </div>

        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="font-mono text-xs text-[var(--text-muted)]">Healthy</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--status-ok)]">
            {stats.healthy}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">Operating within spec</div>
        </div>

        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="font-mono text-xs text-[var(--text-muted)]">Warning</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--status-warn)]">
            {stats.warning}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">Attention recommended</div>
        </div>

        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="font-mono text-xs text-[var(--text-muted)]">Critical / Active</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
            {stats.critical}
            <span className="ml-2 font-mono text-xs font-normal text-[var(--status-warn)]">
              {stats.activeAlerts} active alerts
            </span>
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">Immediate escalation</div>
        </div>

        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="font-mono text-xs text-[var(--text-muted)]">Fleet Heat Load</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--series-cyan)]">
            {stats.totalLoadKw.toLocaleString('en-GB')}
            <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">kW</span>
          </div>
          <div className="mt-1 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {stats.totalFlowLpm.toLocaleString('en-GB')} L/min total flow
          </div>
        </div>
      </div>

      {/* Fleet table */}
      <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              CDU Fleet Inventory
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Select any unit to inspect pumps, heat exchanger, vibration sensors, and control valve
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-left font-mono text-xs text-[var(--text-muted)]">
                <th className="px-5 py-3 font-medium">Unit</th>
                <th className="px-4 py-3 font-medium">Site</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">TCS Supply</th>
                <th className="px-4 py-3 text-right font-medium">TCS Return</th>
                <th className="px-4 py-3 text-right font-medium">Total Flow</th>
                <th className="px-4 py-3 text-right font-medium">velrms1 / accrms1</th>
                <th className="px-4 py-3 text-right font-medium">Valve</th>
                <th className="px-4 py-3 text-right font-medium">Last Seen</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredUnits.map((unit) => {
                const m = computeDerivedMetrics(unit);
                return (
                  <tr
                    key={unit.id}
                    onClick={() => onOpenUnit(unit.id, 'overview')}
                    className="cursor-pointer border-b border-[var(--border-hairline)] transition-colors last:border-b-0 hover:bg-[var(--bg-surface-subtle)]"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <Server className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                        <div>
                          <div className="font-mono text-sm font-semibold text-[var(--accent-primary)]">
                            {unit.id}
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">{unit.location}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--text-secondary)] whitespace-nowrap">
                      {unit.site}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusText status={unit.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                      {unit.heatExchanger.tcsSupplyC.toFixed(1)} °C
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                      {unit.heatExchanger.tcsReturnC.toFixed(1)} °C
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                      {m.totalTcsFlow.toLocaleString('en-GB')} L/min
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          unit.vibr.velrms1 >= unit.vibr.isoLimitWarn * 0.88
                            ? 'text-[var(--status-warn)]'
                            : 'text-[var(--text-primary)]'
                        }
                      >
                        {unit.vibr.velrms1.toFixed(2)} mm/s
                      </span>
                      <span className="mx-1.5 text-[var(--text-muted)]">/</span>
                      <span className="text-[var(--text-secondary)]">
                        {unit.vibr.accrms1.toFixed(2)} g
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                      {unit.valve.positionPct.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                      {formatRelativeAge(unit.lastUpdatedIso)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenUnit(unit.id, 'overview');
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] px-3 py-1.5 font-mono text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] whitespace-nowrap"
                      >
                        <span>Inspect</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Comparative fleet charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Supply Temperature Comparison
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                CDU1 vs CDU2 TCS supply &amp; return coolant temperatures (°C)
              </p>
            </div>
          </div>
          <TelemetryChart
            labels={cdu1.series.labels}
            yTitle="Temp (°C)"
            themeKey={themeKey}
            datasets={[
              { label: 'CDU1 TCS Supply', data: cdu1.series.tcsSupply, colorVar: '--series-cyan' },
              { label: 'CDU2 TCS Supply', data: cdu2.series.tcsSupply, colorVar: '--series-amber' },
              { label: 'CDU1 TCS Return', data: cdu1.series.tcsReturn, colorVar: '--series-sage', dashed: true },
              { label: 'CDU2 TCS Return', data: cdu2.series.tcsReturn, colorVar: '--series-coral', dashed: true },
            ]}
          />
        </section>

        <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Total Secondary Flow Rate
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Combined pump1 + pump2 + pump3 delivery (L/min)
              </p>
            </div>
          </div>
          <TelemetryChart
            labels={cdu1.series.labels}
            yTitle="Flow (L/min)"
            yMin={0}
            themeKey={themeKey}
            datasets={[
              { label: 'CDU1 Flow', data: cdu1.series.totalFlow, colorVar: '--series-cyan', fill: true },
              { label: 'CDU2 Flow', data: cdu2.series.totalFlow, colorVar: '--series-sage' },
            ]}
          />
        </section>
      </div>

      {/* Explicit client subunit matrix for CDU1 & CDU2 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {filteredUnits.map((unit) => {
          const m = computeDerivedMetrics(unit);
          const { pump1, pump2, pump3 } = unit.pumps;
          return (
            <section
              key={`matrix-${unit.id}`}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            >
              <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    {unit.id} Subunit Components
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {unit.site} · {unit.location} · {unit.fluid}
                  </p>
                </div>
                <StatusText status={unit.status} />
              </div>

              <div className="divide-y divide-[var(--border-hairline)] text-sm">
                <div className="flex items-center justify-between gap-4 py-3">
                  <button
                    type="button"
                    onClick={() => onOpenUnit(unit.id, 'pumps')}
                    className="text-left font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                  >
                    pump1 ({pump1.code})
                  </button>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                    flowrate1: {pump1.flowrate} L/m · pressure1: {pump1.pressure.toFixed(2)} bar · temp1:{' '}
                    {pump1.temp.toFixed(1)} °C
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 py-3">
                  <button
                    type="button"
                    onClick={() => onOpenUnit(unit.id, 'pumps')}
                    className="text-left font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                  >
                    pump2 ({pump2.code})
                  </button>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                    flowrate2: {pump2.flowrate} L/m · pressure2: {pump2.pressure.toFixed(2)} bar · temp2:{' '}
                    {pump2.temp.toFixed(1)} °C
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 py-3">
                  <button
                    type="button"
                    onClick={() => onOpenUnit(unit.id, 'pumps')}
                    className="text-left font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                  >
                    pump3 ({pump3.code})
                  </button>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                    {pump3.role === 'standby'
                      ? `Standby (N+1 Ready) · temp3: ${pump3.temp.toFixed(1)} °C`
                      : `flowrate3: ${pump3.flowrate} L/m · pressure3: ${pump3.pressure.toFixed(2)} bar`}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 py-3">
                  <button
                    type="button"
                    onClick={() => onOpenUnit(unit.id, 'hx')}
                    className="text-left font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                  >
                    heat exchanger ({unit.heatExchanger.tag})
                  </button>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                    ATD: {m.atd.toFixed(1)} °C · Q: {m.qFwsKw.toLocaleString('en-GB')} kW · Fouling:{' '}
                    {unit.heatExchanger.foulingIndexPct}%
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 py-3">
                  <button
                    type="button"
                    onClick={() => onOpenUnit(unit.id, 'vibr')}
                    className="text-left font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                  >
                    vibr sensors (ISO 10816)
                  </button>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      unit.vibr.velrms1 >= unit.vibr.isoLimitWarn * 0.88
                        ? 'text-[var(--status-warn)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    velrms1: {unit.vibr.velrms1.toFixed(2)} mm/s · accrms1: {unit.vibr.accrms1.toFixed(2)} g
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 pt-3">
                  <button
                    type="button"
                    onClick={() => onOpenUnit(unit.id, 'valve')}
                    className="text-left font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                  >
                    valve ({unit.valve.tag})
                  </button>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                    Open: {unit.valve.positionPct.toFixed(1)}% ({unit.valve.mode}) · Filter ΔP:{' '}
                    {unit.valve.filter25Bar.toFixed(2)} bar · Leak: {m.dryZones}/4 dry
                  </span>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
