import { useMemo, useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  Download,
  FileCode2,
  FileText,
  Printer,
  Search,
} from 'lucide-react';
import {
  computeDerivedMetrics,
  exportFleetCsv,
  formatUtcTimestamp,
} from '../data/cduData';
import { exportHtmlReport } from '../data/reportExport';
import type { CduAlert, CduUnit, UnitId, UnitSubTab } from '../types/cdu';
import { StatusText } from './StatusText';
import { TelemetryChart } from './TelemetryChart';

type ReportTab = 'executive' | 'datasheet' | 'compare';
type ScopeFilter = 'both' | UnitId;
type SubsystemFilter = 'all' | 'pumps' | 'hx' | 'vibr' | 'valve';

interface AnalysisReportsViewProps {
  units: CduUnit[];
  alerts: CduAlert[];
  themeKey: 'dark' | 'light';
  onOpenUnit: (unitId: UnitId, tab?: UnitSubTab) => void;
}

interface TelemetrySheetRow {
  subsystem: Exclude<SubsystemFilter, 'all'>;
  subsystemLabel: string;
  parameter: string;
  tag: string;
  cdu1Value: string;
  cdu2Value: string;
  specLimit: string;
  status: 'healthy' | 'warning' | 'critical';
}

export function AnalysisReportsView({
  units,
  alerts,
  themeKey,
  onOpenUnit,
}: AnalysisReportsViewProps) {
  const [reportTab, setReportTab] = useState<ReportTab>('executive');
  const [scope, setScope] = useState<ScopeFilter>('both');
  const [subsystemFilter, setSubsystemFilter] = useState<SubsystemFilter>('all');
  const [sheetSearch, setSheetSearch] = useState('');

  const cdu1 = units.find((u) => u.id === 'CDU1') ?? units[0];
  const cdu2 = units.find((u) => u.id === 'CDU2') ?? units[1] ?? units[0];

  const scopedUnits = useMemo(() => {
    if (scope === 'CDU1') return [cdu1];
    if (scope === 'CDU2') return [cdu2];
    return [cdu1, cdu2];
  }, [scope, cdu1, cdu2]);

  const reportId = useMemo(() => {
    const d = new Date();
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `RPT-${y}${m}${day}-${scope.toUpperCase()}`;
  }, [scope]);

  const m1 = computeDerivedMetrics(cdu1);
  const m2 = computeDerivedMetrics(cdu2);

  const summaryStats = useMemo(() => {
    const totalLoadKw = scopedUnits.reduce((s, u) => s + computeDerivedMetrics(u).qTcsKw, 0);
    const totalFlow = scopedUnits.reduce((s, u) => s + computeDerivedMetrics(u).totalTcsFlow, 0);
    const maxAtd = Math.max(...scopedUnits.map((u) => computeDerivedMetrics(u).atd));
    const minMargin = Math.min(...scopedUnits.map((u) => computeDerivedMetrics(u).tcsMarginC));
    const avgHealth =
      scopedUnits.reduce((s, u) => s + u.vibr.healthIndexPct, 0) / Math.max(1, scopedUnits.length);
    const maxVel = Math.max(...scopedUnits.map((u) => u.vibr.velrms1));
    const openAdvisories = alerts.filter(
      (a) => a.state === 'active' && scopedUnits.some((u) => u.id === a.unitId)
    ).length;
    return {
      totalLoadKw,
      totalFlow,
      maxAtd,
      minMargin,
      avgHealth,
      maxVel,
      openAdvisories,
    };
  }, [scopedUnits, alerts]);

  const recommendations = useMemo(() => {
    const items: {
      priority: 'High' | 'Medium' | 'Routine';
      unitId: UnitId;
      subsystem: UnitSubTab;
      finding: string;
      action: string;
      status: 'warning' | 'healthy';
    }[] = [];

    for (const u of scopedUnits) {
      const m = computeDerivedMetrics(u);
      if (u.vibr.velrms1 >= u.vibr.isoLimitWarn * 0.88) {
        items.push({
          priority: 'High',
          unitId: u.id,
          subsystem: 'vibr',
          finding: `pump1 velrms1 at ${u.vibr.velrms1.toFixed(2)} mm/s (accrms1 ${u.vibr.accrms1.toFixed(2)} g) approaching ISO 10816 warning limit`,
          action: `Inspect ${u.pumps.pump1.code} shaft alignment & coupling; consider rotating Standby pump into Duty`,
          status: 'warning',
        });
      }
      if (u.valve.filter25Bar >= 0.56) {
        items.push({
          priority: 'High',
          unitId: u.id,
          subsystem: 'valve',
          finding: `25 µm secondary filter ΔP at ${u.valve.filter25Bar.toFixed(2)} bar (${Math.round((u.valve.filter25Bar / 0.8) * 100)}% of trigger)`,
          action: `Schedule cartridge element swap prior to hitting 0.80 bar service ceiling`,
          status: 'warning',
        });
      }
      if (m.atd > u.heatExchanger.designAtdC + 0.8) {
        items.push({
          priority: 'Medium',
          unitId: u.id,
          subsystem: 'hx',
          finding: `ATD drifted to ${m.atd.toFixed(1)} °C vs ${u.heatExchanger.designAtdC.toFixed(1)} °C design (fouling ${u.heatExchanger.foulingIndexPct}%)`,
          action: `Review ${u.heatExchanger.tag} plate flushing window and verify FWS control valve (${u.valve.tag}) linearity`,
          status: 'warning',
        });
      }
      if (u.pumps.pump2.bearingHealth < 97.5 && u.id === 'CDU1') {
        items.push({
          priority: 'Routine',
          unitId: u.id,
          subsystem: 'pumps',
          finding: `${u.pumps.pump2.code} bearing health ${u.pumps.pump2.bearingHealth.toFixed(1)}% (RUL ${u.pumps.pump2.rulDays} d)`,
          action: `Plan routine lubrication check at next 4,500 h cumulative interval`,
          status: 'healthy',
        });
      }
    }

    if (items.length === 0) {
      items.push({
        priority: 'Routine',
        unitId: scopedUnits[0].id,
        subsystem: 'overview',
        finding: 'All thermal, hydraulic, and vibration channels operating within nominal envelope',
        action: 'Continue standard RedRaven predictive polling and 168 h N+1 pump rotation cycle',
        status: 'healthy',
      });
    }
    return items;
  }, [scopedUnits]);

  const sheetRows: TelemetrySheetRow[] = useMemo(() => {
    const rows: TelemetrySheetRow[] = [
      // Pumps
      {
        subsystem: 'pumps',
        subsystemLabel: 'Pump 1',
        parameter: 'Flow Rate',
        tag: 'flowrate1',
        cdu1Value: `${cdu1.pumps.pump1.flowrate.toLocaleString('en-GB')} L/min`,
        cdu2Value: `${cdu2.pumps.pump1.flowrate.toLocaleString('en-GB')} L/min`,
        specLimit: '0 – 2,500 L/min',
        status: 'healthy',
      },
      {
        subsystem: 'pumps',
        subsystemLabel: 'Pump 1',
        parameter: 'Discharge Pressure',
        tag: 'pressure1',
        cdu1Value: `${cdu1.pumps.pump1.pressure.toFixed(2)} bar`,
        cdu2Value: `${cdu2.pumps.pump1.pressure.toFixed(2)} bar`,
        specLimit: '≤ 5.52 bar (80 psi ΔP)',
        status: 'healthy',
      },
      {
        subsystem: 'pumps',
        subsystemLabel: 'Pump 1',
        parameter: 'Coolant Temp',
        tag: 'temp1',
        cdu1Value: `${cdu1.pumps.pump1.temp.toFixed(1)} °C`,
        cdu2Value: `${cdu2.pumps.pump1.temp.toFixed(1)} °C`,
        specLimit: 'ASHRAE W27',
        status: 'healthy',
      },
      {
        subsystem: 'pumps',
        subsystemLabel: 'Pump 2',
        parameter: 'Flow Rate',
        tag: 'flowrate2',
        cdu1Value: `${cdu1.pumps.pump2.flowrate.toLocaleString('en-GB')} L/min`,
        cdu2Value: `${cdu2.pumps.pump2.flowrate.toLocaleString('en-GB')} L/min`,
        specLimit: '0 – 2,500 L/min',
        status: 'healthy',
      },
      {
        subsystem: 'pumps',
        subsystemLabel: 'Pump 2',
        parameter: 'Discharge Pressure',
        tag: 'pressure2',
        cdu1Value: `${cdu1.pumps.pump2.pressure.toFixed(2)} bar`,
        cdu2Value: `${cdu2.pumps.pump2.pressure.toFixed(2)} bar`,
        specLimit: '≤ 5.52 bar (80 psi ΔP)',
        status: 'healthy',
      },
      {
        subsystem: 'pumps',
        subsystemLabel: 'Pump 2',
        parameter: 'Coolant Temp',
        tag: 'temp2',
        cdu1Value: `${cdu1.pumps.pump2.temp.toFixed(1)} °C`,
        cdu2Value: `${cdu2.pumps.pump2.temp.toFixed(1)} °C`,
        specLimit: 'ASHRAE W27',
        status: 'healthy',
      },
      {
        subsystem: 'pumps',
        subsystemLabel: 'Pump 3',
        parameter: 'Flow / Role',
        tag: 'flowrate3',
        cdu1Value:
          cdu1.pumps.pump3.role === 'standby'
            ? '0 L/min (Standby)'
            : `${cdu1.pumps.pump3.flowrate.toLocaleString('en-GB')} L/min`,
        cdu2Value:
          cdu2.pumps.pump3.role === 'standby'
            ? '0 L/min (Standby)'
            : `${cdu2.pumps.pump3.flowrate.toLocaleString('en-GB')} L/min`,
        specLimit: 'N+1 Hot Standby',
        status: 'healthy',
      },
      // Heat Exchanger
      {
        subsystem: 'hx',
        subsystemLabel: 'Heat Exchanger',
        parameter: 'FWS Supply / Return',
        tag: 'fws_sup / fws_ret',
        cdu1Value: `${cdu1.heatExchanger.fwsSupplyC.toFixed(1)} / ${cdu1.heatExchanger.fwsReturnC.toFixed(1)} °C`,
        cdu2Value: `${cdu2.heatExchanger.fwsSupplyC.toFixed(1)} / ${cdu2.heatExchanger.fwsReturnC.toFixed(1)} °C`,
        specLimit: 'ΔT 8–10 K nominal',
        status: 'healthy',
      },
      {
        subsystem: 'hx',
        subsystemLabel: 'Heat Exchanger',
        parameter: 'TCS Supply / Return',
        tag: 'tcs_sup / tcs_ret',
        cdu1Value: `${cdu1.heatExchanger.tcsSupplyC.toFixed(1)} / ${cdu1.heatExchanger.tcsReturnC.toFixed(1)} °C`,
        cdu2Value: `${cdu2.heatExchanger.tcsSupplyC.toFixed(1)} / ${cdu2.heatExchanger.tcsReturnC.toFixed(1)} °C`,
        specLimit: 'PG25 W27 Envelope',
        status: 'healthy',
      },
      {
        subsystem: 'hx',
        subsystemLabel: 'Heat Exchanger',
        parameter: 'Approach Temp (ATD)',
        tag: 'hx_atd',
        cdu1Value: `${m1.atd.toFixed(1)} °C`,
        cdu2Value: `${m2.atd.toFixed(1)} °C`,
        specLimit: '3.0 °C design',
        status: m2.atd > 3.8 || m1.atd > 3.8 ? 'warning' : 'healthy',
      },
      {
        subsystem: 'hx',
        subsystemLabel: 'Heat Exchanger',
        parameter: 'Heat Transfer (Q_FWS)',
        tag: 'q_fws_kw',
        cdu1Value: `${m1.qFwsKw.toLocaleString('en-GB')} kW`,
        cdu2Value: `${m2.qFwsKw.toLocaleString('en-GB')} kW`,
        specLimit: '2,000 kW rated',
        status: 'healthy',
      },
      {
        subsystem: 'hx',
        subsystemLabel: 'Heat Exchanger',
        parameter: 'Dew Point / TCS Margin',
        tag: 'td / margin',
        cdu1Value: `${m1.dewPointC.toFixed(1)} °C (+${m1.tcsMarginC.toFixed(1)} °C)`,
        cdu2Value: `${m2.dewPointC.toFixed(1)} °C (+${m2.tcsMarginC.toFixed(1)} °C)`,
        specLimit: 'Margin > +3.0 °C',
        status: 'healthy',
      },
      {
        subsystem: 'hx',
        subsystemLabel: 'Heat Exchanger',
        parameter: 'Fouling Index',
        tag: 'hx_fouling',
        cdu1Value: `${cdu1.heatExchanger.foulingIndexPct.toFixed(1)}%`,
        cdu2Value: `${cdu2.heatExchanger.foulingIndexPct.toFixed(1)}%`,
        specLimit: '< 18.0% clean',
        status:
          cdu2.heatExchanger.foulingIndexPct > 15 || cdu1.heatExchanger.foulingIndexPct > 15
            ? 'warning'
            : 'healthy',
      },
      // Vibration
      {
        subsystem: 'vibr',
        subsystemLabel: 'Vibration',
        parameter: 'Pump 1 Velocity RMS',
        tag: 'velrms1',
        cdu1Value: `${cdu1.vibr.velrms1.toFixed(2)} mm/s`,
        cdu2Value: `${cdu2.vibr.velrms1.toFixed(2)} mm/s`,
        specLimit: '2.80 warn / 4.50 crit',
        status:
          cdu1.vibr.velrms1 >= 2.46 || cdu2.vibr.velrms1 >= 2.46 ? 'warning' : 'healthy',
      },
      {
        subsystem: 'vibr',
        subsystemLabel: 'Vibration',
        parameter: 'Pump 1 Acceleration RMS',
        tag: 'accrms1',
        cdu1Value: `${cdu1.vibr.accrms1.toFixed(2)} g`,
        cdu2Value: `${cdu2.vibr.accrms1.toFixed(2)} g`,
        specLimit: '< 1.20 g nominal',
        status:
          cdu1.vibr.accrms1 >= 1.1 || cdu2.vibr.accrms1 >= 1.1 ? 'warning' : 'healthy',
      },
      {
        subsystem: 'vibr',
        subsystemLabel: 'Vibration',
        parameter: 'Pump 2 Velocity / Accel',
        tag: 'velrms2 / accrms2',
        cdu1Value: `${cdu1.vibr.velrms2.toFixed(2)} mm/s · ${cdu1.vibr.accrms2.toFixed(2)} g`,
        cdu2Value: `${cdu2.vibr.velrms2.toFixed(2)} mm/s · ${cdu2.vibr.accrms2.toFixed(2)} g`,
        specLimit: '< 2.80 mm/s',
        status: 'healthy',
      },
      {
        subsystem: 'vibr',
        subsystemLabel: 'Vibration',
        parameter: 'Overall Health Index',
        tag: 'rr_health_pct',
        cdu1Value: `${cdu1.vibr.healthIndexPct.toFixed(1)}%`,
        cdu2Value: `${cdu2.vibr.healthIndexPct.toFixed(1)}%`,
        specLimit: '≥ 92.0% optimal',
        status:
          cdu1.vibr.healthIndexPct < 92 || cdu2.vibr.healthIndexPct < 92 ? 'warning' : 'healthy',
      },
      // Valve & Hydraulics
      {
        subsystem: 'valve',
        subsystemLabel: 'Valve & Hydraulics',
        parameter: 'Control Valve Position',
        tag: 'fcv_pos',
        cdu1Value: `${cdu1.valve.positionPct.toFixed(1)}% (${cdu1.valve.mode})`,
        cdu2Value: `${cdu2.valve.positionPct.toFixed(1)}% (${cdu2.valve.mode})`,
        specLimit: 'Linear 20–100%',
        status: 'healthy',
      },
      {
        subsystem: 'valve',
        subsystemLabel: 'Valve & Hydraulics',
        parameter: 'Header Differential Pressure',
        tag: 'header_dp',
        cdu1Value: `${m1.dpBar.toFixed(2)} bar (${m1.dpPsi} psi)`,
        cdu2Value: `${m2.dpBar.toFixed(2)} bar (${m2.dpPsi} psi)`,
        specLimit: '≤ 80.0 psi (5.52 bar)',
        status: 'healthy',
      },
      {
        subsystem: 'valve',
        subsystemLabel: 'Valve & Hydraulics',
        parameter: 'Secondary Filter (25 µm) ΔP',
        tag: 'filt25_dp',
        cdu1Value: `${cdu1.valve.filter25Bar.toFixed(2)} bar`,
        cdu2Value: `${cdu2.valve.filter25Bar.toFixed(2)} bar`,
        specLimit: '0.80 bar trigger',
        status:
          cdu1.valve.filter25Bar >= 0.56 || cdu2.valve.filter25Bar >= 0.56
            ? 'warning'
            : 'healthy',
      },
      {
        subsystem: 'valve',
        subsystemLabel: 'Valve & Hydraulics',
        parameter: 'PG25 Glycol / pH / Cond.',
        tag: 'pg25_chem',
        cdu1Value: `${cdu1.valve.fluidQuality.glycolPct}% · pH ${cdu1.valve.fluidQuality.ph} · ${cdu1.valve.fluidQuality.conductivityUsCm} µS/cm`,
        cdu2Value: `${cdu2.valve.fluidQuality.glycolPct}% · pH ${cdu2.valve.fluidQuality.ph} · ${cdu2.valve.fluidQuality.conductivityUsCm} µS/cm`,
        specLimit: '24.5–27.5% · <25 µS/cm',
        status: 'healthy',
      },
      {
        subsystem: 'valve',
        subsystemLabel: 'Valve & Hydraulics',
        parameter: 'Leak Detection Grid (L1–L4)',
        tag: 'leak_state',
        cdu1Value: `${m1.dryZones}/4 Dry (${m1.totalMoistureMl.toFixed(2)} mL)`,
        cdu2Value: `${m2.dryZones}/4 Dry (${m2.totalMoistureMl.toFixed(2)} mL)`,
        specLimit: '0.00 mL (All Dry)',
        status: m1.totalMoistureMl > 0 || m2.totalMoistureMl > 0 ? 'critical' : 'healthy',
      },
    ];

    const q = sheetSearch.trim().toLowerCase();
    return rows.filter((r) => {
      if (subsystemFilter !== 'all' && r.subsystem !== subsystemFilter) return false;
      if (!q) return true;
      return (
        r.parameter.toLowerCase().includes(q) ||
        r.tag.toLowerCase().includes(q) ||
        r.subsystemLabel.toLowerCase().includes(q)
      );
    });
  }, [cdu1, cdu2, m1, m2, subsystemFilter, sheetSearch]);

  const reportTabs: { id: ReportTab; label: string; icon: typeof FileText }[] = [
    { id: 'executive', label: 'Condition Report', icon: FileText },
    { id: 'datasheet', label: 'Parameter Sheet', icon: ClipboardList },
    { id: 'compare', label: 'CDU1 vs CDU2 Analysis', icon: BarChart3 },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Header & actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            CDU Analysis &amp; Reports
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Structured thermal balance, N+1 pump redundancy, vibration, and compliance reports ·{' '}
            <span className="font-mono text-xs text-[var(--text-muted)]">{reportId}</span>
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
            role="group"
            aria-label="Report unit scope"
          >
            {(['both', 'CDU1', 'CDU2'] as ScopeFilter[]).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={scope === s}
                onClick={() => setScope(s)}
                className={`rounded px-3 py-1.5 font-mono text-xs font-medium transition-colors whitespace-nowrap ${
                  scope === s
                    ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary-fg)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {s === 'both' ? 'CDU1 & CDU2' : s}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => exportHtmlReport(scopedUnits, alerts, reportId)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 font-mono text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] whitespace-nowrap"
          >
            <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download HTML</span>
          </button>

          <button
            type="button"
            onClick={() => exportFleetCsv(scopedUnits)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 font-mono text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3.5 font-mono text-xs font-semibold text-[#081214] transition-opacity hover:opacity-90 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Report mode tabs */}
      <div
        role="tablist"
        aria-label="Report format tabs"
        className="no-print flex flex-wrap gap-1 border-b border-[var(--border-hairline)] pb-px"
      >
        {reportTabs.map((t) => {
          const Icon = t.icon;
          const active = reportTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setReportTab(t.id)}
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

      {/* Print-only formal report masthead */}
      <div className="hidden print:block border-b border-[var(--border-hairline)] pb-3">
        <div className="font-display text-xl font-bold">
          Flowserve Noctis CDU — Condition Monitoring &amp; Analysis Report
        </div>
        <div className="mt-1 font-mono text-xs text-[var(--text-muted)]">
          Report ID: {reportId} · Generated: {formatUtcTimestamp(new Date())} · Standards: ASHRAE TC 9.9 (W27), OCP PG25, ISO 10816
        </div>
      </div>

      {/* EXECUTIVE CONDITION REPORT */}
      {reportTab === 'executive' && (
        <div className="flex flex-col gap-6">
          {/* Executive KPI strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Combined Heat Load</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {summaryStats.totalLoadKw.toLocaleString('en-GB')}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">kW</span>
              </div>
              <div className="mt-1 font-mono text-xs tabular-nums text-[var(--series-cyan)]">
                {summaryStats.totalFlow.toLocaleString('en-GB')} L/min flow
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Max Approach (ATD)</div>
              <div
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  summaryStats.maxAtd > 3.8 ? 'text-[var(--status-warn)]' : 'text-[var(--status-ok)]'
                }`}
              >
                {summaryStats.maxAtd.toFixed(1)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">°C</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">Design ceiling: 3.0 °C</div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Min Dew Margin</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--status-ok)]">
                +{summaryStats.minMargin.toFixed(1)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">°C</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">Safe threshold &gt; +3.0 °C</div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Peak velrms1</div>
              <div
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  summaryStats.maxVel >= 2.46 ? 'text-[var(--status-warn)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {summaryStats.maxVel.toFixed(2)}
                <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">mm/s</span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                Avg health {summaryStats.avgHealth.toFixed(1)}%
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-xs text-[var(--text-muted)]">Open Advisories</div>
              <div
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  summaryStats.openAdvisories > 0
                    ? 'text-[var(--status-warn)]'
                    : 'text-[var(--status-ok)]'
                }`}
              >
                {summaryStats.openAdvisories}
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                {scopedUnits.length} unit{scopedUnits.length > 1 ? 's' : ''} covered
              </div>
            </div>
          </div>

          {/* Per-unit detailed formal sections */}
          {scopedUnits.map((u) => {
            const m = computeDerivedMetrics(u);
            const { pump1, pump2, pump3 } = u.pumps;
            const hx = u.heatExchanger;
            const vibr = u.vibr;
            const v = u.valve;

            return (
              <section
                key={`exec-${u.id}`}
                className="flex flex-col gap-5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                      {u.id} ({u.code}) — Engineering Condition Summary
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {u.site} · {u.location} · {u.coolingClass} · {u.fluid} · Generated{' '}
                      {formatUtcTimestamp(u.lastUpdatedIso)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusText status={u.status} />
                    <button
                      type="button"
                      onClick={() => onOpenUnit(u.id, 'overview')}
                      className="no-print font-mono text-xs text-[var(--accent-primary)] hover:underline whitespace-nowrap"
                    >
                      Open Live View
                    </button>
                  </div>
                </div>

                {/* Pump module table */}
                <div>
                  <h3 className="mb-2.5 font-mono text-xs font-semibold text-[var(--text-muted)]">
                    01. N+1 Pump Module Telemetry (pump1, pump2, pump3)
                  </h3>
                  <div className="overflow-x-auto rounded-md border border-[var(--border-hairline)]">
                    <table className="w-full border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-left font-mono text-xs text-[var(--text-muted)]">
                          <th className="px-4 py-2.5 font-medium">Module</th>
                          <th className="px-3 py-2.5 font-medium">Role</th>
                          <th className="px-3 py-2.5 text-right font-medium">Flowrate</th>
                          <th className="px-3 py-2.5 text-right font-medium">Pressure</th>
                          <th className="px-3 py-2.5 text-right font-medium">Temp</th>
                          <th className="px-3 py-2.5 text-right font-medium">RPM / kW</th>
                          <th className="px-3 py-2.5 text-right font-medium">velrms / accrms</th>
                          <th className="px-3 py-2.5 text-right font-medium">Bearing (RUL)</th>
                          <th className="px-4 py-2.5 text-right font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-hairline)]">
                        {[pump1, pump2, pump3].map((p, idx) => {
                          const vel =
                            idx === 0 ? vibr.velrms1 : idx === 1 ? vibr.velrms2 : vibr.velrms3;
                          const acc =
                            idx === 0 ? vibr.accrms1 : idx === 1 ? vibr.accrms2 : vibr.accrms3;
                          const rowStatus =
                            p.role === 'standby'
                              ? 'standby'
                              : vel >= vibr.isoLimitWarn * 0.88
                                ? 'warning'
                                : 'healthy';
                          return (
                            <tr key={p.id}>
                              <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap">
                                {p.label} ({p.code})
                              </td>
                              <td className="px-3 py-2.5 font-mono text-xs text-[var(--text-secondary)] whitespace-nowrap">
                                {p.role === 'duty1'
                                  ? 'Duty 1'
                                  : p.role === 'duty2'
                                    ? 'Duty 2'
                                    : 'Standby'}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                                {p.flowrate.toLocaleString('en-GB')} L/min
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                                {p.pressure.toFixed(2)} bar
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                                {p.temp.toFixed(1)} °C
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                                {p.rpm.toLocaleString('en-GB')} · {p.powerKw.toFixed(1)} kW
                              </td>
                              <td
                                className={`px-3 py-2.5 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                                  rowStatus === 'warning'
                                    ? 'text-[var(--status-warn)] font-semibold'
                                    : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {vel.toFixed(2)} mm/s / {acc.toFixed(2)} g
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                                {p.bearingHealth.toFixed(1)}% ({p.rulDays} d)
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <StatusText status={rowStatus} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Split: Thermal Balance + Hydraulics & Containment */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  <div>
                    <h3 className="mb-2.5 font-mono text-xs font-semibold text-[var(--text-muted)]">
                      02. Thermal Energy Balance ({hx.tag})
                    </h3>
                    <div className="overflow-x-auto rounded-md border border-[var(--border-hairline)]">
                      <table className="w-full border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-left font-mono text-[var(--text-muted)]">
                            <th className="px-3 py-2 font-medium">Parameter</th>
                            <th className="px-3 py-2 text-right font-medium">Primary (FWS)</th>
                            <th className="px-3 py-2 text-right font-medium">Secondary (TCS)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-hairline)]">
                          <tr>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">Supply / Return</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {hx.fwsSupplyC.toFixed(1)} / {hx.fwsReturnC.toFixed(1)} °C
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {hx.tcsSupplyC.toFixed(1)} / {hx.tcsReturnC.toFixed(1)} °C
                            </td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">ΔT / Flow Rate</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {m.fwsDt.toFixed(1)} K · {hx.fwsFlowLpm.toLocaleString('en-GB')} L/m
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {m.tcsDt.toFixed(1)} K · {m.totalTcsFlow.toLocaleString('en-GB')} L/m
                            </td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">ρ / Specific Heat cₚ</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              1.00 kg/L · 4.18 kJ/kg·K
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              1.02 kg/L · 3.93 kJ/kg·K
                            </td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">Heat Transfer (Q)</td>
                            <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-[var(--series-cyan)]">
                              {m.qFwsKw.toLocaleString('en-GB')} kW
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-[var(--series-sage)]">
                              {m.qTcsKw.toLocaleString('en-GB')} kW (+{m.pumpHeatKw})
                            </td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">ATD / Closure Error</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {m.atd.toFixed(1)} °C (spec {hx.designAtdC.toFixed(1)})
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[var(--status-ok)]">
                              {m.balanceVariancePct}% variance
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2.5 font-mono text-xs font-semibold text-[var(--text-muted)]">
                      03. Valve, Filtration &amp; Containment
                    </h3>
                    <div className="overflow-x-auto rounded-md border border-[var(--border-hairline)]">
                      <table className="w-full border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-left font-mono text-[var(--text-muted)]">
                            <th className="px-3 py-2 font-medium">Subsystem Check</th>
                            <th className="px-3 py-2 text-right font-medium">Reading</th>
                            <th className="px-3 py-2 text-right font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-hairline)]">
                          <tr>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">Control Valve ({v.tag})</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {v.positionPct.toFixed(1)}% ({v.mode}) · {v.actuatorMa.toFixed(1)} mA
                            </td>
                            <td className="px-3 py-2 text-right">
                              <StatusText status="healthy" label="Linear" />
                            </td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">Header ΔP (80 psi max)</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {m.dpBar.toFixed(2)} bar ({m.dpPsi} psi)
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-[var(--text-muted)]">
                              {m.dpUtilPct}% util
                            </td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">Filter 25 µm / Strainer 200 µm</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {v.filter25Bar.toFixed(2)} / {v.strainer200Bar.toFixed(2)} bar
                            </td>
                            <td className="px-3 py-2 text-right">
                              <StatusText
                                status={v.filter25Bar >= 0.56 ? 'warning' : 'healthy'}
                                label={v.filter25Bar >= 0.56 ? 'Watch' : 'Clean'}
                              />
                            </td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">PG25 Chemistry</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {v.fluidQuality.glycolPct}% · pH {v.fluidQuality.ph} · {v.fluidQuality.conductivityUsCm} µS/cm
                            </td>
                            <td className="px-3 py-2 text-right">
                              <StatusText status="healthy" label="OCP Spec" />
                            </td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2 text-[var(--text-secondary)]">Leak Grid (L1–L4)</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {m.dryZones}/4 Dry · {m.totalMoistureMl.toFixed(2)} mL
                            </td>
                            <td className="px-3 py-2 text-right">
                              <StatusText status={m.totalMoistureMl === 0 ? 'dry' : 'critical'} />
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </section>
            );
          })}

          {/* Prioritized maintenance recommendations */}
          <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <div className="border-b border-[var(--border-hairline)] px-5 py-4">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Recommended Maintenance Actions
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Auto-generated engineering recommendations evaluated from live CDU1 &amp; CDU2 telemetry
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-left font-mono text-xs text-[var(--text-muted)]">
                    <th className="px-5 py-3 font-medium">Priority</th>
                    <th className="px-4 py-3 font-medium">Unit</th>
                    <th className="px-4 py-3 font-medium">Observation</th>
                    <th className="px-5 py-3 font-medium">Recommended Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {recommendations.map((rec, i) => (
                    <tr key={i} className="hover:bg-[var(--bg-surface-subtle)]">
                      <td className="px-5 py-3">
                        <StatusText status={rec.status} label={rec.priority} />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[var(--accent-primary)] whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenUnit(rec.unitId, rec.subsystem)}
                          className="hover:underline"
                        >
                          {rec.unitId}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                        {rec.finding}
                      </td>
                      <td className="px-5 py-3 text-xs font-medium text-[var(--text-primary)]">
                        {rec.action}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* COMPLETE PARAMETER TELEMETRY SHEET */}
      {reportTab === 'datasheet' && (
        <div className="flex flex-col gap-5">
          <div className="no-print flex flex-wrap items-end gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="flex min-w-[220px] flex-1 flex-col gap-1.5">
              <label htmlFor="sheet-search" className="font-mono text-xs text-[var(--text-muted)]">
                Search Parameter or Tag
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="sheet-search"
                  type="search"
                  value={sheetSearch}
                  onChange={(e) => setSheetSearch(e.target.value)}
                  placeholder="Search flowrate1, pressure1, velrms1, ATD, filter..."
                  className="h-10 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sheet-sub" className="font-mono text-xs text-[var(--text-muted)]">
                Subsystem
              </label>
              <select
                id="sheet-sub"
                value={subsystemFilter}
                onChange={(e) => setSubsystemFilter(e.target.value as SubsystemFilter)}
                className="h-10 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 pr-8 text-sm text-[var(--text-primary)]"
              >
                <option value="all">All Subsystems</option>
                <option value="pumps">Pumps (1–3)</option>
                <option value="hx">Heat Exchanger</option>
                <option value="vibr">Vibration (vibr)</option>
                <option value="valve">Valve &amp; Hydraulics</option>
              </select>
            </div>
          </div>

          <section className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-left font-mono text-xs text-[var(--text-muted)]">
                    <th className="px-5 py-3 font-medium">Subsystem</th>
                    <th className="px-4 py-3 font-medium">Parameter</th>
                    <th className="px-4 py-3 font-medium">Client Tag</th>
                    <th className="px-4 py-3 text-right font-medium">CDU1</th>
                    <th className="px-4 py-3 text-right font-medium">CDU2</th>
                    <th className="px-4 py-3 text-right font-medium">Design / Limit</th>
                    <th className="px-5 py-3 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {sheetRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                      >
                        No parameters match the current filter.
                      </td>
                    </tr>
                  ) : (
                    sheetRows.map((row) => (
                      <tr key={row.tag} className="hover:bg-[var(--bg-surface-subtle)]">
                        <td className="px-5 py-3 text-xs text-[var(--text-muted)] whitespace-nowrap">
                          {row.subsystemLabel}
                        </td>
                        <td className="px-4 py-3 font-medium text-[var(--text-primary)] whitespace-nowrap">
                          {row.parameter}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[var(--accent-primary)] whitespace-nowrap">
                          {row.tag}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                          {row.cdu1Value}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                          {row.cdu2Value}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                          {row.specLimit}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <StatusText status={row.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* SIDE-BY-SIDE COMPARATIVE ANALYSIS */}
      {reportTab === 'compare' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Key Operating Metrics Comparison
              </h2>
              <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
                Normalized side-by-side comparison across heat load, approach temp, vibration, and filtration
              </p>
              <TelemetryChart
                type="bar"
                labels={[
                  'Cap (%)',
                  'ATD (×10 °C)',
                  'Valve (%)',
                  'Filter 25µm (%)',
                  'velrms1 (×10 mm/s)',
                  'Health (%)',
                ]}
                yTitle="Comparison Scale"
                yMin={0}
                yMax={105}
                themeKey={themeKey}
                datasets={[
                  {
                    label: 'CDU1',
                    data: [
                      m1.capPct,
                      +(m1.atd * 10).toFixed(1),
                      cdu1.valve.positionPct,
                      +((cdu1.valve.filter25Bar / 0.8) * 100).toFixed(1),
                      +(cdu1.vibr.velrms1 * 10).toFixed(1),
                      cdu1.vibr.healthIndexPct,
                    ],
                    colorVar: '--series-cyan',
                  },
                  {
                    label: 'CDU2',
                    data: [
                      m2.capPct,
                      +(m2.atd * 10).toFixed(1),
                      cdu2.valve.positionPct,
                      +((cdu2.valve.filter25Bar / 0.8) * 100).toFixed(1),
                      +(cdu2.vibr.velrms1 * 10).toFixed(1),
                      cdu2.vibr.healthIndexPct,
                    ],
                    colorVar: '--series-amber',
                  },
                ]}
              />
            </section>

            <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                CDU1 vs CDU2 Variance Summary
              </h2>
              <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
                Live delta between primary AI Pod (CDU2) and baseline skid (CDU1)
              </p>
              <div className="overflow-x-auto rounded-md border border-[var(--border-hairline)]">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-left font-mono text-xs text-[var(--text-muted)]">
                      <th className="px-4 py-2.5 font-medium">Metric</th>
                      <th className="px-3 py-2.5 text-right font-medium">CDU1</th>
                      <th className="px-3 py-2.5 text-right font-medium">CDU2</th>
                      <th className="px-4 py-2.5 text-right font-medium">Delta (2 − 1)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {[
                      {
                        label: 'IT Heat Load',
                        v1: `${m1.qTcsKw.toLocaleString('en-GB')} kW`,
                        v2: `${m2.qTcsKw.toLocaleString('en-GB')} kW`,
                        d: `${m2.qTcsKw - m1.qTcsKw >= 0 ? '+' : ''}${m2.qTcsKw - m1.qTcsKw} kW`,
                      },
                      {
                        label: 'Total Flow',
                        v1: `${m1.totalTcsFlow.toLocaleString('en-GB')} L/m`,
                        v2: `${m2.totalTcsFlow.toLocaleString('en-GB')} L/m`,
                        d: `${m2.totalTcsFlow - m1.totalTcsFlow >= 0 ? '+' : ''}${m2.totalTcsFlow - m1.totalTcsFlow} L/m`,
                      },
                      {
                        label: 'Approach Temp (ATD)',
                        v1: `${m1.atd.toFixed(1)} °C`,
                        v2: `${m2.atd.toFixed(1)} °C`,
                        d: `${m2.atd - m1.atd >= 0 ? '+' : ''}${(m2.atd - m1.atd).toFixed(1)} °C`,
                      },
                      {
                        label: 'velrms1 (Pump 1)',
                        v1: `${cdu1.vibr.velrms1.toFixed(2)} mm/s`,
                        v2: `${cdu2.vibr.velrms1.toFixed(2)} mm/s`,
                        d: `${cdu2.vibr.velrms1 - cdu1.vibr.velrms1 >= 0 ? '+' : ''}${(cdu2.vibr.velrms1 - cdu1.vibr.velrms1).toFixed(2)} mm/s`,
                      },
                      {
                        label: 'accrms1 (Pump 1)',
                        v1: `${cdu1.vibr.accrms1.toFixed(2)} g`,
                        v2: `${cdu2.vibr.accrms1.toFixed(2)} g`,
                        d: `${cdu2.vibr.accrms1 - cdu1.vibr.accrms1 >= 0 ? '+' : ''}${(cdu2.vibr.accrms1 - cdu1.vibr.accrms1).toFixed(2)} g`,
                      },
                      {
                        label: 'Filter 25 µm ΔP',
                        v1: `${cdu1.valve.filter25Bar.toFixed(2)} bar`,
                        v2: `${cdu2.valve.filter25Bar.toFixed(2)} bar`,
                        d: `${cdu2.valve.filter25Bar - cdu1.valve.filter25Bar >= 0 ? '+' : ''}${(cdu2.valve.filter25Bar - cdu1.valve.filter25Bar).toFixed(2)} bar`,
                      },
                      {
                        label: 'Valve Position',
                        v1: `${cdu1.valve.positionPct.toFixed(1)}%`,
                        v2: `${cdu2.valve.positionPct.toFixed(1)}%`,
                        d: `${cdu2.valve.positionPct - cdu1.valve.positionPct >= 0 ? '+' : ''}${(cdu2.valve.positionPct - cdu1.valve.positionPct).toFixed(1)}%`,
                      },
                      {
                        label: 'HX Fouling Index',
                        v1: `${cdu1.heatExchanger.foulingIndexPct.toFixed(1)}%`,
                        v2: `${cdu2.heatExchanger.foulingIndexPct.toFixed(1)}%`,
                        d: `${(cdu2.heatExchanger.foulingIndexPct - cdu1.heatExchanger.foulingIndexPct >= 0 ? '+' : '')}${(cdu2.heatExchanger.foulingIndexPct - cdu1.heatExchanger.foulingIndexPct).toFixed(1)}%`,
                      },
                    ].map((row) => (
                      <tr key={row.label}>
                        <td className="px-4 py-2.5 text-[var(--text-secondary)]">{row.label}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums">
                          {row.v1}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums">
                          {row.v2}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-[var(--accent-primary)]">
                          {row.d}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
