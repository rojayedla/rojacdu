import { useMemo, useState } from 'react';
import { ArrowUpRight, Calendar, Check, Clock, Search } from 'lucide-react';
import { formatRelativeAge, formatUtcTimestamp } from '../data/cduData';
import type { AlertSeverity, AlertState, CduAlert, UnitId, UnitSubTab } from '../types/cdu';
import { StatusText } from './StatusText';

interface AlertsEventsViewProps {
  alerts: CduAlert[];
  onAcknowledge: (id: string) => void;
  onResolve: (id: string) => void;
  onOpenUnit: (unitId: UnitId, tab?: UnitSubTab) => void;
}

export function AlertsEventsView({
  alerts,
  onAcknowledge,
  onResolve,
  onOpenUnit,
}: AlertsEventsViewProps) {
  const [search, setSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState<'all' | UnitId>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | AlertSeverity>('all');
  const [stateFilter, setStateFilter] = useState<'all' | AlertState>('all');
  const [selectedId, setSelectedId] = useState<string>(alerts[0]?.id ?? '');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts.filter((a) => {
      if (unitFilter !== 'all' && a.unitId !== unitFilter) return false;
      if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
      if (stateFilter !== 'all' && a.state !== stateFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.asset.toLowerCase().includes(q) ||
        a.message.toLowerCase().includes(q) ||
        a.reading.toLowerCase().includes(q)
      );
    });
  }, [alerts, search, unitFilter, severityFilter, stateFilter]);

  const selected = filtered.find((a) => a.id === selectedId) ?? filtered[0] ?? null;

  const mapSubsystemToTab = (sub: CduAlert['subsystem']): UnitSubTab => {
    if (sub === 'pump1' || sub === 'pump2' || sub === 'pump3') return 'pumps';
    if (sub === 'heatExchanger') return 'hx';
    if (sub === 'vibr') return 'vibr';
    return 'valve';
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          Alerts &amp; Events
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Active advisories, acknowledgements, and diagnostic audit log for CDU1 and CDU2
        </p>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="flex min-w-[220px] flex-1 flex-col gap-1.5">
          <label htmlFor="alert-q" className="font-mono text-xs text-[var(--text-muted)]">
            Search
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              id="alert-q"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search velrms1, filter, pump, ATD..."
              className="h-10 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="alert-unit" className="font-mono text-xs text-[var(--text-muted)]">
            Unit
          </label>
          <select
            id="alert-unit"
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value as 'all' | UnitId)}
            className="h-10 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 pr-8 text-sm text-[var(--text-primary)]"
          >
            <option value="all">All Units</option>
            <option value="CDU1">CDU1</option>
            <option value="CDU2">CDU2</option>
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="alert-sev" className="font-mono text-xs text-[var(--text-muted)]">
            Severity
          </label>
          <select
            id="alert-sev"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | AlertSeverity)}
            className="h-10 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 pr-8 text-sm text-[var(--text-primary)]"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="alert-state" className="font-mono text-xs text-[var(--text-muted)]">
            State
          </label>
          <select
            id="alert-state"
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value as 'all' | AlertState)}
            className="h-10 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 pr-8 text-sm text-[var(--text-primary)]"
          >
            <option value="all">All States</option>
            <option value="active">Active</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
      </div>

      {/* Master-detail split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <section className="xl:col-span-8 overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-subtle)] text-left font-mono text-xs text-[var(--text-muted)]">
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-4 py-3 font-medium">Unit</th>
                  <th className="px-4 py-3 font-medium">State</th>
                  <th className="px-4 py-3 text-right font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-sm text-[var(--text-muted)]">
                      No events match the current filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((a) => {
                    const isSelected = selected?.id === a.id;
                    return (
                      <tr
                        key={a.id}
                        onClick={() => setSelectedId(a.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[var(--accent-primary-soft)]/50'
                            : 'hover:bg-[var(--bg-surface-subtle)]'
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <StatusText status={a.severity} />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-[var(--text-primary)]">{a.title}</div>
                          <div className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
                            {a.reading}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[var(--accent-primary)] whitespace-nowrap">
                          {a.unitId}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusText status={a.state} />
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                          {formatRelativeAge(a.lastUpdatedIso)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Event detail panel */}
        <aside className="xl:col-span-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          {selected ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <StatusText status={selected.severity} />
                <StatusText status={selected.state} />
              </div>

              <div>
                <h2 className="font-display text-lg font-semibold leading-snug text-[var(--text-primary)]">
                  {selected.title}
                </h2>
                <p className="mt-1 font-mono text-xs text-[var(--text-muted)]">{selected.asset}</p>
              </div>

              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {selected.message}
              </p>

              <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 font-mono text-xs text-[var(--text-primary)]">
                {selected.reading}
              </div>

              <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] text-xs">
                <div className="flex items-center justify-between py-2.5">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    First seen
                  </span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {formatUtcTimestamp(selected.firstSeenIso)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Last updated
                  </span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {formatRelativeAge(selected.lastUpdatedIso)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {selected.state === 'active' && (
                  <button
                    type="button"
                    onClick={() => onAcknowledge(selected.id)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-4 py-2 font-mono text-xs font-semibold text-[#081214] transition-opacity hover:opacity-90 whitespace-nowrap"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Acknowledge</span>
                  </button>
                )}
                {selected.state !== 'resolved' && (
                  <button
                    type="button"
                    onClick={() => onResolve(selected.id)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[var(--border-strong)] px-4 py-2 font-mono text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--status-ok)] hover:text-[var(--status-ok)] whitespace-nowrap"
                  >
                    <span>Mark Resolved</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => onOpenUnit(selected.unitId, mapSubsystemToTab(selected.subsystem))}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--border-hairline)] px-4 py-2 font-mono text-xs text-[var(--accent-primary)] transition-colors hover:bg-[var(--bg-surface-subtle)]"
              >
                <span>Inspect {selected.unitId} Subsystem</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-[var(--text-muted)]">
              Select an event to inspect details.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
