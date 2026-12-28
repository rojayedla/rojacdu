import { computeDerivedMetrics } from '../data/cduData';
import type { CduUnit, UnitId, UnitSubTab } from '../types/cdu';
import { StatusText } from './StatusText';
import { TelemetryChart } from './TelemetryChart';

interface VibrationDiagnosticsViewProps {
  units: CduUnit[];
  themeKey: 'dark' | 'light';
  onOpenUnit: (unitId: UnitId, tab?: UnitSubTab) => void;
}

export function VibrationDiagnosticsView({
  units,
  themeKey,
  onOpenUnit,
}: VibrationDiagnosticsViewProps) {
  const cdu1 = units.find((u) => u.id === 'CDU1') ?? units[0];
  const cdu2 = units.find((u) => u.id === 'CDU2') ?? units[1] ?? units[0];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          Vibration &amp; RedRaven Diagnostics
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Cross-fleet velrms1 / accrms1 sensor comparison, FFT harmonic orders, leak grid, and PG25 fluid quality
        </p>
      </div>

      {/* Top cross-fleet cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="font-mono text-xs text-[var(--text-muted)]">CDU1 velrms1 / accrms1</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--status-ok)]">
            {cdu1.vibr.velrms1.toFixed(2)}
            <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">
              mm/s · {cdu1.vibr.accrms1.toFixed(2)} g
            </span>
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            Health index {cdu1.vibr.healthIndexPct.toFixed(1)}%
          </div>
        </div>

        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="font-mono text-xs text-[var(--text-muted)]">CDU2 velrms1 / accrms1</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--status-warn)]">
            {cdu2.vibr.velrms1.toFixed(2)}
            <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">
              mm/s · {cdu2.vibr.accrms1.toFixed(2)} g
            </span>
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            Health index {cdu2.vibr.healthIndexPct.toFixed(1)}% (watch 2× order)
          </div>
        </div>

        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="font-mono text-xs text-[var(--text-muted)]">ISO 10816 Limit</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            2.80 / 4.50
            <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">mm/s</span>
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            Advisory / Critical RMS velocity
          </div>
        </div>

        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="font-mono text-xs text-[var(--text-muted)]">Fleet Leak Grid</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--status-ok)]">
            8 / 8 Dry
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            0.00 mL detected across CDU1 &amp; CDU2
          </div>
        </div>
      </div>

      {/* Comparative charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            CDU1 vs CDU2 — velrms1 Trend
          </h2>
          <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
            Overall RMS velocity (mm/s) compared to ISO 10816 advisory ceiling
          </p>
          <TelemetryChart
            labels={cdu1.series.labels}
            yTitle="Velocity RMS (mm/s)"
            yMin={0}
            yMax={3.4}
            themeKey={themeKey}
            datasets={[
              { label: 'CDU1 velrms1', data: cdu1.series.velrms1, colorVar: '--series-cyan' },
              { label: 'CDU2 velrms1', data: cdu2.series.velrms1, colorVar: '--series-amber' },
              {
                label: 'ISO Advisory (2.8 mm/s)',
                data: cdu1.series.labels.map(() => 2.8),
                colorVar: '--status-crit',
                dashed: true,
                borderWidth: 1.5,
              },
            ]}
          />
        </section>

        <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Pump 1 FFT Harmonic Comparison
          </h2>
          <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
            CDU1 P-101 vs CDU2 P-201 shaft order amplitudes (mm/s)
          </p>
          <TelemetryChart
            type="bar"
            labels={cdu1.vibr.fftLabels}
            yTitle="Amplitude (mm/s)"
            themeKey={themeKey}
            datasets={[
              { label: 'CDU1 (P-101)', data: cdu1.vibr.fftPump1, colorVar: '--series-cyan' },
              { label: 'CDU2 (P-201)', data: cdu2.vibr.fftPump1, colorVar: '--series-amber' },
            ]}
          />
        </section>
      </div>

      {/* Combined bearing & leak containment grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {units.map((u) => {
          const m = computeDerivedMetrics(u);
          return (
            <section
              key={`diag-${u.id}`}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    {u.id} — Bearing Health, Leaks &amp; PG25
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {u.site} · {u.location}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenUnit(u.id, 'vibr')}
                  className="font-mono text-xs font-medium text-[var(--accent-primary)] hover:underline whitespace-nowrap"
                >
                  Open {u.id}
                </button>
              </div>

              <div className="divide-y divide-[var(--border-hairline)] text-sm">
                {[u.pumps.pump1, u.pumps.pump2, u.pumps.pump3].map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2.5">
                    <span className="text-[var(--text-secondary)]">
                      {p.label} ({p.code}) Bearing
                    </span>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        p.bearingHealth < 94 ? 'text-[var(--status-warn)]' : 'text-[var(--status-ok)]'
                      }`}
                    >
                      {p.bearingHealth.toFixed(1)}% · {p.bearingTempC.toFixed(1)} °C · RUL {p.rulDays} d
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-[var(--text-secondary)]">Leak Grid (L1–L4)</span>
                  <StatusText
                    status={m.totalMoistureMl === 0 ? 'dry' : 'critical'}
                    label={`${m.dryZones}/4 Dry (${m.totalMoistureMl.toFixed(2)} mL)`}
                  />
                </div>
                <div className="flex items-center justify-between pt-2.5">
                  <span className="text-[var(--text-secondary)]">PG25 Fluid Chemistry</span>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                    {u.valve.fluidQuality.glycolPct}% v/v · pH {u.valve.fluidQuality.ph} ·{' '}
                    {u.valve.fluidQuality.conductivityUsCm} µS/cm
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
