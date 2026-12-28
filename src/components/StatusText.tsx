import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { AlertSeverity, UnitStatus } from '../types/cdu';

interface StatusTextProps {
  status: UnitStatus | AlertSeverity | 'standby' | 'dry' | 'resolved' | 'acknowledged' | 'active';
  label?: string;
}

export function StatusText({ status, label }: StatusTextProps) {
  switch (status) {
    case 'healthy':
    case 'dry':
    case 'resolved':
      return (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[var(--status-ok)] whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{label ?? (status === 'dry' ? 'Dry' : status === 'resolved' ? 'Resolved' : 'Healthy')}</span>
        </span>
      );
    case 'warning':
    case 'standby':
      return (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[var(--status-warn)] whitespace-nowrap">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{label ?? (status === 'standby' ? 'Standby' : 'Warning')}</span>
        </span>
      );
    case 'critical':
    case 'active':
      return (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[var(--status-crit)] whitespace-nowrap">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{label ?? (status === 'active' ? 'Active' : 'Critical')}</span>
        </span>
      );
    case 'info':
    case 'acknowledged':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[var(--series-cyan)] whitespace-nowrap">
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{label ?? (status === 'acknowledged' ? 'Acknowledged' : 'Info')}</span>
        </span>
      );
  }
}
