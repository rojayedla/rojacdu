import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Download,
  FileText,
  LayoutGrid,
  Menu,
  Moon,
  Pause,
  Play,
  Server,
  Sun,
  X,
} from 'lucide-react';
import { AlertsEventsView } from './components/AlertsEventsView';
import { AnalysisReportsView } from './components/AnalysisReportsView';
import { FleetOverviewView } from './components/FleetOverviewView';
import { StatusText } from './components/StatusText';
import { UnitDetailView } from './components/UnitDetailView';
import { VibrationDiagnosticsView } from './components/VibrationDiagnosticsView';
import {
  buildSeriesBuffer,
  createInitialAlerts,
  createInitialUnits,
  exportFleetCsv,
  formatUtcTimestamp,
  HORIZON_CONFIG,
  stepUnitTelemetry,
} from './data/cduData';
import type {
  CduAlert,
  CduUnit,
  NavSection,
  TimeWindow,
  UnitId,
  UnitSubTab,
} from './types/cdu';

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem('noctis-theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [activeNav, setActiveNav] = useState<NavSection>('fleet');
  const [selectedUnitId, setSelectedUnitId] = useState<UnitId>('CDU1');
  const [unitSubTab, setUnitSubTab] = useState<UnitSubTab>('overview');
  const [timeWindow, setTimeWindow] = useState<TimeWindow>('1h');
  const [isLive, setIsLive] = useState<boolean>(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const [unitsMap, setUnitsMap] = useState<Record<UnitId, CduUnit>>(() =>
    createInitialUnits('1h')
  );
  const [alerts, setAlerts] = useState<CduAlert[]>(() => createInitialAlerts());

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('noctis-theme', theme);
  }, [theme]);

  // Live 3s telemetry polling
  useEffect(() => {
    if (!isLive) return;
    const id = window.setInterval(() => {
      setUnitsMap((prev) => ({
        CDU1: stepUnitTelemetry(prev.CDU1),
        CDU2: stepUnitTelemetry(prev.CDU2),
      }));
    }, 3000);
    return () => window.clearInterval(id);
  }, [isLive]);

  const unitsList = useMemo(() => [unitsMap.CDU1, unitsMap.CDU2], [unitsMap]);
  const activeUnit = unitsMap[selectedUnitId];

  const activeAlertCount = useMemo(
    () => alerts.filter((a) => a.state === 'active').length,
    [alerts]
  );

  const handleTimeWindowChange = useCallback((horizon: TimeWindow) => {
    setTimeWindow(horizon);
    setUnitsMap((prev) => ({
      CDU1: { ...prev.CDU1, series: buildSeriesBuffer(prev.CDU1, horizon) },
      CDU2: { ...prev.CDU2, series: buildSeriesBuffer(prev.CDU2, horizon) },
    }));
  }, []);

  const handleOpenUnit = useCallback((unitId: UnitId, tab: UnitSubTab = 'overview') => {
    setSelectedUnitId(unitId);
    setUnitSubTab(tab);
    setActiveNav('unit');
    setMobileMenuOpen(false);
  }, []);

  const handleRotateStandby = useCallback((unitId: UnitId) => {
    setUnitsMap((prev) => {
      const u = prev[unitId];
      const { pump1, pump2, pump3 } = u.pumps;
      // Rotate duty1 -> standby, duty2 -> duty1, standby -> duty2
      const roleOrder = [pump1, pump2, pump3];
      const currentStandby = roleOrder.find((p) => p.role === 'standby') ?? pump3;
      const currentDuty1 = roleOrder.find((p) => p.role === 'duty1') ?? pump1;
      const currentDuty2 = roleOrder.find((p) => p.role === 'duty2') ?? pump2;

      const updatedPumps = { ...u.pumps };
      updatedPumps[currentStandby.id] = {
        ...currentStandby,
        role: 'duty2',
        flowrate: currentDuty1.flowrate,
        pressure: currentDuty1.pressure,
        rpm: currentDuty1.rpm,
        vfdHz: currentDuty1.vfdHz,
        powerKw: currentDuty1.powerKw,
        temp: u.heatExchanger.tcsSupplyC + 0.4,
      };
      updatedPumps[currentDuty2.id] = { ...currentDuty2, role: 'duty1' };
      updatedPumps[currentDuty1.id] = {
        ...currentDuty1,
        role: 'standby',
        flowrate: 0,
        rpm: 0,
        vfdHz: 0,
        powerKw: 0.1,
        pressure: u.valve.suctionBar,
        temp: u.heatExchanger.ambientTempC + 0.7,
      };

      const nowIso = new Date().toISOString();
      setAlerts((prevAlerts) => [
        {
          id: `rot-${Date.now()}`,
          unitId,
          subsystem: currentStandby.id,
          asset: `${unitId} · N+1 Pump Skid`,
          severity: 'info',
          state: 'resolved',
          title: `Manual N+1 pump rotation executed`,
          message: `${currentStandby.label} (${currentStandby.code}) promoted from Standby to Duty; ${currentDuty1.label} (${currentDuty1.code}) placed in Hot Standby.`,
          reading: `${currentStandby.code} Running · ${currentDuty1.code} Standby`,
          firstSeenIso: nowIso,
          lastUpdatedIso: nowIso,
        },
        ...prevAlerts,
      ]);

      return {
        ...prev,
        [unitId]: {
          ...u,
          rotationHoursRemaining: 168,
          lastUpdatedIso: nowIso,
          pumps: updatedPumps,
        },
      };
    });
  }, []);

  const handleUpdateValve = useCallback(
    (unitId: UnitId, mode: 'auto' | 'manual', setpointPct?: number) => {
      setUnitsMap((prev) => {
        const u = prev[unitId];
        const nextSetpoint =
          setpointPct !== undefined
            ? setpointPct
            : unitId === 'CDU1'
              ? 74.2
              : 86.4;
        const nextMa = +(4 + (nextSetpoint / 100) * 16).toFixed(2);
        return {
          ...prev,
          [unitId]: {
            ...u,
            valve: {
              ...u.valve,
              mode,
              setpointPct: nextSetpoint,
              positionPct: mode === 'manual' ? nextSetpoint : u.valve.positionPct,
              actuatorMa: nextMa,
            },
          },
        };
      });
    },
    []
  );

  const handleAckAlert = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, state: 'acknowledged', lastUpdatedIso: nowIso } : a))
    );
  }, []);

  const handleResolveAlert = useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, state: 'resolved', lastUpdatedIso: nowIso } : a))
    );
  }, []);

  const breadcrumb = useMemo(() => {
    if (activeNav === 'fleet') return 'Fleet Overview';
    if (activeNav === 'vibration') return 'Vibration & Diagnostics';
    if (activeNav === 'reports') return 'Analysis & Reports';
    if (activeNav === 'alerts') return 'Alerts & Events';
    const tabMap: Record<UnitSubTab, string> = {
      overview: 'Overview',
      pumps: 'Pumps (1–3)',
      hx: 'Heat Exchanger',
      vibr: 'Vibration (vibr)',
      valve: 'Valve & Hydraulics',
    };
    return `${selectedUnitId} / ${tabMap[unitSubTab]}`;
  }, [activeNav, selectedUnitId, unitSubTab]);

  const navItems: {
    id: NavSection;
    label: string;
    icon: typeof LayoutGrid;
    count?: number;
  }[] = [
    { id: 'fleet', label: 'Fleet Overview', icon: LayoutGrid },
    { id: 'unit', label: 'Unit Detail', icon: Server },
    { id: 'vibration', label: 'Diagnostics', icon: Activity },
    { id: 'reports', label: 'Analysis & Reports', icon: FileText },
    { id: 'alerts', label: 'Alerts & Events', icon: Bell, count: activeAlertCount },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:flex">
      {/* Mobile drawer overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[252px] shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-hairline)] px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent-primary-soft)] font-mono text-xs font-semibold text-[var(--accent-primary)]">
              NC
            </div>
            <span className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
              Noctis CDU
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-1 p-3" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center justify-between gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary-fg)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && item.count > 0 && (
                  <span className="font-mono text-xs font-semibold text-[var(--status-warn)]">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}

          <div className="mt-6 border-t border-[var(--border-hairline)] pt-5">
            <div className="px-3 pb-2 font-mono text-xs text-[var(--text-muted)]">
              Cooling Units
            </div>
            <div className="flex flex-col gap-1">
              {unitsList.map((u) => {
                const isSelected = activeNav === 'unit' && selectedUnitId === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleOpenUnit(u.id, unitSubTab)}
                    className={`flex items-center justify-between rounded-md px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <div>
                      <div className="font-mono text-xs font-semibold">{u.id}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{u.site}</div>
                    </div>
                    <StatusText status={u.status} />
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        <div className="border-t border-[var(--border-hairline)] px-5 py-4 text-xs text-[var(--text-muted)]">
          <div>Flowserve Noctis Portal</div>
          <div className="mt-0.5 font-mono text-[11px]">ASHRAE W27 · PG25</div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean single-row top header */}
        <header className="flex h-16 items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="truncate font-mono text-xs text-[var(--text-secondary)] sm:text-sm">
              <span>Monitoring</span>
              <span className="mx-2 text-[var(--text-muted)]">/</span>
              <span className="font-medium text-[var(--text-primary)]">{breadcrumb}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => exportFleetCsv(unitsList)}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-[var(--border-strong)] px-3.5 font-mono text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>
          </div>
        </header>

        {/* Workspace telemetry control strip */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] px-4 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs text-[var(--text-muted)]">Horizon</span>
            <div
              className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
              role="group"
              aria-label="Trend time horizon"
            >
              {(Object.keys(HORIZON_CONFIG) as TimeWindow[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={timeWindow === w}
                  onClick={() => handleTimeWindowChange(w)}
                  className={`rounded px-2.5 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap ${
                    timeWindow === w
                      ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary-fg)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
              Poll: {formatUtcTimestamp(activeUnit.lastUpdatedIso)}
            </span>
            <button
              type="button"
              onClick={() => setIsLive((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] whitespace-nowrap"
            >
              {isLive ? (
                <>
                  <Pause className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 text-[var(--status-warn)]" aria-hidden="true" />
                  <span>Resume</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Main viewport */}
        <main className="mx-auto w-full max-w-[1380px] flex-1 p-4 sm:p-6">
          {activeNav === 'fleet' && (
            <FleetOverviewView
              units={unitsList}
              alerts={alerts}
              timeWindow={timeWindow}
              themeKey={theme}
              onOpenUnit={handleOpenUnit}
            />
          )}

          {activeNav === 'unit' && (
            <UnitDetailView
              unit={activeUnit}
              subTab={unitSubTab}
              timeWindow={timeWindow}
              themeKey={theme}
              onChangeSubTab={setUnitSubTab}
              onRotateStandby={handleRotateStandby}
              onUpdateValve={handleUpdateValve}
            />
          )}

          {activeNav === 'vibration' && (
            <VibrationDiagnosticsView
              units={unitsList}
              themeKey={theme}
              onOpenUnit={handleOpenUnit}
            />
          )}

          {activeNav === 'reports' && (
            <AnalysisReportsView
              units={unitsList}
              alerts={alerts}
              themeKey={theme}
              onOpenUnit={handleOpenUnit}
            />
          )}

          {activeNav === 'alerts' && (
            <AlertsEventsView
              alerts={alerts}
              onAcknowledge={handleAckAlert}
              onResolve={handleResolveAlert}
              onOpenUnit={handleOpenUnit}
            />
          )}
        </main>

        <footer className="border-t border-[var(--border-hairline)] px-4 py-4 text-xs text-[var(--text-muted)] sm:px-6">
          <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-2">
            <span>
              Noctis CDU Monitoring Portal · Simulated live telemetry for CDU1 &amp; CDU2
            </span>
            <span>Grounded in ASHRAE TC 9.9 (W27) &amp; OCP PG25 guidelines</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
