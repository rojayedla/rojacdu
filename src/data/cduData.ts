import type {
  CduAlert,
  CduSeriesBuffer,
  CduUnit,
  TimeWindow,
  UnitId,
  UnitStatus,
} from '../types/cdu';

export const HORIZON_CONFIG: Record<
  TimeWindow,
  { points: number; stepMins: number; label: string; shortLabel: string }
> = {
  '15m': { points: 16, stepMins: 1, label: 'Last 15 minutes', shortLabel: '15m' },
  '1h': { points: 20, stepMins: 3, label: 'Last 1 hour', shortLabel: '1h' },
  '6h': { points: 24, stepMins: 15, label: 'Last 6 hours', shortLabel: '6h' },
  '24h': { points: 24, stepMins: 60, label: 'Last 24 hours', shortLabel: '24h' },
};

export function calcDewPoint(tempC: number, rhPercent: number): number {
  const a = 17.625;
  const b = 243.04;
  const clampedRh = Math.max(5, Math.min(99, rhPercent));
  const alpha = Math.log(clampedRh / 100) + (a * tempC) / (b + tempC);
  return (b * alpha) / (a - alpha);
}

export function formatUtcTimestamp(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mmm = months[d.getUTCMonth()];
  const yyyy = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${dd} ${mmm} ${yyyy} · ${hh}:${mm}:${ss} UTC`;
}

export function formatRelativeAge(iso: string, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec} s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs} h ${mins % 60} m ago`;
}

export function computeDerivedMetrics(unit: CduUnit) {
  const { pump1, pump2, pump3 } = unit.pumps;
  const hx = unit.heatExchanger;
  const valve = unit.valve;

  const totalTcsFlow = Math.round(pump1.flowrate + pump2.flowrate + pump3.flowrate);
  const tcsDt = +(hx.tcsReturnC - hx.tcsSupplyC).toFixed(1);
  const fwsDt = +(hx.fwsReturnC - hx.fwsSupplyC).toFixed(1);
  const atd = +(hx.tcsSupplyC - hx.fwsSupplyC).toFixed(1);

  const qTcsKw = Math.round((totalTcsFlow / 60) * 1.02 * 3.93 * tcsDt);
  const totalPumpKw = +(pump1.powerKw + pump2.powerKw + pump3.powerKw).toFixed(1);
  const pumpHeatKw = Math.round(totalPumpKw * 0.7);
  const qFwsKw = Math.round((hx.fwsFlowLpm / 60) * 1.0 * 4.18 * fwsDt);
  const balanceVariancePct = +(
    (Math.abs(qFwsKw - (qTcsKw + pumpHeatKw)) / Math.max(1, qFwsKw)) *
    100
  ).toFixed(2);

  const dewPointC = +calcDewPoint(hx.ambientTempC, hx.humidityPct).toFixed(1);
  const tcsMarginC = +(hx.tcsSupplyC - dewPointC).toFixed(1);
  const fwsMarginC = +(hx.fwsSupplyC - dewPointC).toFixed(1);

  const dpBar = +(valve.dischargeBar - valve.suctionBar).toFixed(2);
  const dpPsi = +(dpBar * 14.5038).toFixed(1);
  const dpUtilPct = +((dpPsi / 80) * 100).toFixed(1);
  const capPct = +((qTcsKw / unit.ratedKw) * 100).toFixed(1);

  const activePumpCount = [pump1, pump2, pump3].filter((p) => p.role !== 'standby').length;
  const standbyCount = 3 - activePumpCount;

  const minBearingHealth = Math.min(pump1.bearingHealth, pump2.bearingHealth, pump3.bearingHealth);
  const lowestBearingPump =
    pump1.bearingHealth === minBearingHealth
      ? pump1
      : pump2.bearingHealth === minBearingHealth
        ? pump2
        : pump3;

  const dryZones = valve.leakZones.filter((z) => z.state === 'dry').length;
  const totalMoistureMl = +valve.leakZones.reduce((sum, z) => sum + z.moistureMl, 0).toFixed(2);

  return {
    totalTcsFlow,
    tcsDt,
    fwsDt,
    atd,
    qTcsKw,
    qFwsKw,
    totalPumpKw,
    pumpHeatKw,
    balanceVariancePct,
    dewPointC,
    tcsMarginC,
    fwsMarginC,
    dpBar,
    dpPsi,
    dpUtilPct,
    capPct,
    activePumpCount,
    standbyCount,
    minBearingHealth,
    lowestBearingPump,
    dryZones,
    totalMoistureMl,
  };
}

export function deriveUnitStatus(unit: CduUnit): UnitStatus {
  const m = computeDerivedMetrics(unit);
  const maxVel = Math.max(unit.vibr.velrms1, unit.vibr.velrms2, unit.vibr.velrms3);
  if (
    maxVel >= unit.vibr.isoLimitCrit ||
    unit.valve.filter25Bar >= 0.8 ||
    m.tcsMarginC < 3.0 ||
    m.totalMoistureMl > 0
  ) {
    return 'critical';
  }
  if (
    maxVel >= unit.vibr.isoLimitWarn * 0.88 ||
    unit.valve.filter25Bar >= 0.56 ||
    m.atd > unit.heatExchanger.designAtdC + 0.8 ||
    unit.heatExchanger.foulingIndexPct > 18
  ) {
    return 'warning';
  }
  return 'healthy';
}

export function buildSeriesBuffer(
  unit: Omit<CduUnit, 'series'>,
  horizon: TimeWindow
): CduSeriesBuffer {
  const cfg = HORIZON_CONFIG[horizon];
  const now = new Date();
  const baseTd = calcDewPoint(unit.heatExchanger.ambientTempC, unit.heatExchanger.humidityPct);
  const phaseOffset = unit.id === 'CDU1' ? 0 : 1.7;

  const labels: string[] = [];
  const tcsSupply: number[] = [];
  const tcsReturn: number[] = [];
  const fwsSupply: number[] = [];
  const dewPoint: number[] = [];
  const atd: number[] = [];
  const totalFlow: number[] = [];
  const pump1Flow: number[] = [];
  const pump2Flow: number[] = [];
  const pump3Flow: number[] = [];
  const velrms1: number[] = [];
  const velrms2: number[] = [];
  const accrms1: number[] = [];
  const suction: number[] = [];
  const discharge: number[] = [];
  const dpBar: number[] = [];
  const valvePos: number[] = [];
  const filter25: number[] = [];

  for (let i = cfg.points - 1; i >= 0; i--) {
    const t = new Date(now.getTime() - i * cfg.stepMins * 60000);
    const hh = String(t.getUTCHours()).padStart(2, '0');
    const mm = String(t.getUTCMinutes()).padStart(2, '0');
    labels.push(`${hh}:${mm}`);

    const wave = Math.sin(i * 0.42 + phaseOffset) * 0.16;
    const wave2 = Math.cos(i * 0.34 + phaseOffset) * 0.09;

    const fwsS = +(unit.heatExchanger.fwsSupplyC + wave2 * 0.9).toFixed(2);
    const tcsS = +(unit.heatExchanger.tcsSupplyC + wave2 * 1.1).toFixed(2);
    const tcsR = +(unit.heatExchanger.tcsReturnC + wave * 1.8).toFixed(2);
    const td = +(baseTd + wave2 * 0.5).toFixed(2);

    fwsSupply.push(fwsS);
    tcsSupply.push(tcsS);
    tcsReturn.push(tcsR);
    dewPoint.push(td);
    atd.push(+(tcsS - fwsS).toFixed(2));

    const p1 = unit.pumps.pump1.role === 'standby' ? 0 : Math.round(unit.pumps.pump1.flowrate + wave * 38);
    const p2 = unit.pumps.pump2.role === 'standby' ? 0 : Math.round(unit.pumps.pump2.flowrate - wave * 32);
    const p3 = unit.pumps.pump3.role === 'standby' ? 0 : Math.round(unit.pumps.pump3.flowrate + wave2 * 30);

    pump1Flow.push(p1);
    pump2Flow.push(p2);
    pump3Flow.push(p3);
    totalFlow.push(p1 + p2 + p3);

    velrms1.push(+(Math.max(0.05, unit.vibr.velrms1 + wave2 * 0.18)).toFixed(2));
    velrms2.push(+(Math.max(0.05, unit.vibr.velrms2 + wave * 0.19)).toFixed(2));
    accrms1.push(+(Math.max(0.02, unit.vibr.accrms1 + wave * 0.08)).toFixed(2));

    const suc = +(unit.valve.suctionBar + wave2 * 0.05).toFixed(2);
    const dis = +(unit.valve.dischargeBar + wave * 0.07).toFixed(2);
    suction.push(suc);
    discharge.push(dis);
    dpBar.push(+(dis - suc).toFixed(2));

    valvePos.push(+(Math.max(5, Math.min(100, unit.valve.positionPct + wave * 4.2))).toFixed(1));
    filter25.push(+(Math.max(0.05, unit.valve.filter25Bar + wave2 * 0.018)).toFixed(2));
  }

  return {
    labels,
    tcsSupply,
    tcsReturn,
    fwsSupply,
    dewPoint,
    atd,
    totalFlow,
    pump1Flow,
    pump2Flow,
    pump3Flow,
    velrms1,
    velrms2,
    accrms1,
    suction,
    discharge,
    dpBar,
    valvePos,
    filter25,
  };
}

export function createInitialUnits(horizon: TimeWindow = '1h'): Record<UnitId, CduUnit> {
  const nowIso = new Date().toISOString();

  const cdu1Base: Omit<CduUnit, 'series'> = {
    id: 'CDU1',
    code: 'CDU-01',
    name: 'CDU1 · Primary Direct-to-Chip Skid',
    site: 'Site A (DC-1)',
    location: 'Data Hall A · Row 1',
    coolingClass: 'ASHRAE W27',
    fluid: 'PG25 (25.8% v/v)',
    ratedKw: 2000,
    status: 'healthy',
    lastUpdatedIso: nowIso,
    rotationHoursRemaining: 62,
    pumps: {
      pump1: {
        id: 'pump1',
        code: 'P-101',
        label: 'Pump 1',
        flowKey: 'flowrate1',
        pressureKey: 'pressure1',
        tempKey: 'temp1',
        role: 'duty1',
        flowrate: 1232,
        pressure: 4.63,
        temp: 28.4,
        rpm: 2180,
        vfdHz: 36.3,
        powerKw: 17.2,
        bearingHealth: 97.4,
        bearingTempC: 41.2,
        cumulativeHours: 4218,
        rulDays: 196,
      },
      pump2: {
        id: 'pump2',
        code: 'P-102',
        label: 'Pump 2',
        flowKey: 'flowrate2',
        pressureKey: 'pressure2',
        tempKey: 'temp2',
        role: 'duty2',
        flowrate: 1228,
        pressure: 4.61,
        temp: 28.7,
        rpm: 2175,
        vfdHz: 36.2,
        powerKw: 17.0,
        bearingHealth: 96.8,
        bearingTempC: 42.6,
        cumulativeHours: 4192,
        rulDays: 142,
      },
      pump3: {
        id: 'pump3',
        code: 'P-103',
        label: 'Pump 3',
        flowKey: 'flowrate3',
        pressureKey: 'pressure3',
        tempKey: 'temp3',
        role: 'standby',
        flowrate: 0,
        pressure: 2.18,
        temp: 24.1,
        rpm: 0,
        vfdHz: 0,
        powerKw: 0.1,
        bearingHealth: 99.1,
        bearingTempC: 24.1,
        cumulativeHours: 4160,
        rulDays: 260,
      },
    },
    heatExchanger: {
      tag: 'HX-101',
      fwsSupplyC: 25.0,
      fwsReturnC: 33.0,
      fwsFlowLpm: 2993,
      tcsSupplyC: 28.0,
      tcsReturnC: 38.0,
      designAtdC: 3.0,
      hxTcsDpBar: 0.48,
      hxFwsDpBar: 0.52,
      foulingIndexPct: 6.4,
      ambientTempC: 23.4,
      humidityPct: 44.5,
      plateCount: 164,
      ratedCapacityKw: 2000,
    },
    vibr: {
      velrms1: 1.14,
      accrms1: 0.42,
      velrms2: 1.21,
      accrms2: 0.48,
      velrms3: 0.08,
      accrms3: 0.04,
      healthIndexPct: 97.8,
      isoLimitWarn: 2.8,
      isoLimitCrit: 4.5,
      channels: [
        {
          id: 'cdu1-v1',
          sensorTag: 'VIB-101',
          location: 'Pump 1 Drive-End Radial',
          velRms: 1.14,
          velRmsKey: 'velrms1',
          accRms: 0.42,
          accRmsKey: 'accrms1',
          peakFreqHz: 36.3,
          tempC: 41.2,
          status: 'healthy',
        },
        {
          id: 'cdu1-v2',
          sensorTag: 'VIB-102',
          location: 'Pump 2 Drive-End Radial',
          velRms: 1.21,
          velRmsKey: 'velrms2',
          accRms: 0.48,
          accRmsKey: 'accrms2',
          peakFreqHz: 72.4,
          tempC: 42.6,
          status: 'healthy',
        },
        {
          id: 'cdu1-v3',
          sensorTag: 'VIB-103',
          location: 'Pump 3 Standby Baseline',
          velRms: 0.08,
          velRmsKey: 'velrms3',
          accRms: 0.04,
          accRmsKey: 'accrms3',
          peakFreqHz: 0,
          tempC: 24.1,
          status: 'healthy',
        },
        {
          id: 'cdu1-vhx',
          sensorTag: 'VIB-HX1',
          location: 'Plate HX Skid Frame',
          velRms: 0.34,
          velRmsKey: 'velrms_hx',
          accRms: 0.14,
          accRmsKey: 'accrms_hx',
          peakFreqHz: 18.2,
          tempC: 29.0,
          status: 'healthy',
        },
      ],
      fftLabels: [
        '0.5× Sub-Sync',
        '1× Shaft',
        '2× Misalign',
        '3× Harmonic',
        '4× Structural',
        '5× Vane Pass',
        '6× BPFO',
      ],
      fftPump1: [0.14, 0.92, 0.31, 0.19, 0.12, 0.38, 0.11],
      fftPump2: [0.16, 0.88, 0.56, 0.24, 0.15, 0.41, 0.14],
      fftPump3: [0.02, 0.03, 0.02, 0.01, 0.01, 0.02, 0.01],
    },
    valve: {
      tag: 'FCV-101',
      mode: 'auto',
      positionPct: 74.2,
      setpointPct: 74.2,
      actuatorMa: 15.87,
      valveDpBar: 0.62,
      suctionBar: 2.18,
      dischargeBar: 4.63,
      filter25Bar: 0.24,
      strainer200Bar: 0.18,
      expansionBar: 2.18,
      makeupLitres24h: 0.0,
      responseTimeMs: 420,
      racksSeated: '24 / 24 Racks Seated',
      leakZones: [
        { id: 'L1', name: 'CDU Internal Sump Pan', moistureMl: 0, state: 'dry' },
        { id: 'L2', name: 'Plate HX Perimeter', moistureMl: 0, state: 'dry' },
        { id: 'L3', name: 'Supply / Return Manifolds', moistureMl: 0, state: 'dry' },
        { id: 'L4', name: 'Rack Quick-Disconnects', moistureMl: 0, state: 'dry' },
      ],
      fluidQuality: {
        glycolPct: 25.8,
        ph: 7.4,
        conductivityUsCm: 14.2,
      },
    },
  };

  const cdu2Base: Omit<CduUnit, 'series'> = {
    id: 'CDU2',
    code: 'CDU-02',
    name: 'CDU2 · High-Density AI Pod Skid',
    site: 'Site B (DC-2)',
    location: 'Data Hall B · Row 3',
    coolingClass: 'ASHRAE W27',
    fluid: 'PG25 (25.4% v/v)',
    ratedKw: 2000,
    status: 'warning',
    lastUpdatedIso: nowIso,
    rotationHoursRemaining: 19,
    pumps: {
      pump1: {
        id: 'pump1',
        code: 'P-201',
        label: 'Pump 1',
        flowKey: 'flowrate1',
        pressureKey: 'pressure1',
        tempKey: 'temp1',
        role: 'duty1',
        flowrate: 1368,
        pressure: 4.92,
        temp: 30.8,
        rpm: 2390,
        vfdHz: 39.8,
        powerKw: 21.4,
        bearingHealth: 91.2,
        bearingTempC: 48.9,
        cumulativeHours: 5042,
        rulDays: 68,
      },
      pump2: {
        id: 'pump2',
        code: 'P-202',
        label: 'Pump 2',
        flowKey: 'flowrate2',
        pressureKey: 'pressure2',
        tempKey: 'temp2',
        role: 'duty2',
        flowrate: 1344,
        pressure: 4.86,
        temp: 30.2,
        rpm: 2365,
        vfdHz: 39.4,
        powerKw: 20.6,
        bearingHealth: 95.6,
        bearingTempC: 44.1,
        cumulativeHours: 4988,
        rulDays: 131,
      },
      pump3: {
        id: 'pump3',
        code: 'P-203',
        label: 'Pump 3',
        flowKey: 'flowrate3',
        pressureKey: 'pressure3',
        tempKey: 'temp3',
        role: 'standby',
        flowrate: 0,
        pressure: 2.24,
        temp: 25.0,
        rpm: 0,
        vfdHz: 0,
        powerKw: 0.1,
        bearingHealth: 98.7,
        bearingTempC: 25.0,
        cumulativeHours: 4820,
        rulDays: 245,
      },
    },
    heatExchanger: {
      tag: 'HX-201',
      fwsSupplyC: 25.4,
      fwsReturnC: 34.8,
      fwsFlowLpm: 3210,
      tcsSupplyC: 29.4,
      tcsReturnC: 40.2,
      designAtdC: 3.0,
      hxTcsDpBar: 0.61,
      hxFwsDpBar: 0.59,
      foulingIndexPct: 16.8,
      ambientTempC: 24.2,
      humidityPct: 47.0,
      plateCount: 164,
      ratedCapacityKw: 2000,
    },
    vibr: {
      velrms1: 2.58,
      accrms1: 1.18,
      velrms2: 1.46,
      accrms2: 0.61,
      velrms3: 0.09,
      accrms3: 0.05,
      healthIndexPct: 89.4,
      isoLimitWarn: 2.8,
      isoLimitCrit: 4.5,
      channels: [
        {
          id: 'cdu2-v1',
          sensorTag: 'VIB-201',
          location: 'Pump 1 Drive-End Radial',
          velRms: 2.58,
          velRmsKey: 'velrms1',
          accRms: 1.18,
          accRmsKey: 'accrms1',
          peakFreqHz: 79.6,
          tempC: 48.9,
          status: 'warning',
        },
        {
          id: 'cdu2-v2',
          sensorTag: 'VIB-202',
          location: 'Pump 2 Drive-End Radial',
          velRms: 1.46,
          velRmsKey: 'velrms2',
          accRms: 0.61,
          accRmsKey: 'accrms2',
          peakFreqHz: 39.4,
          tempC: 44.1,
          status: 'healthy',
        },
        {
          id: 'cdu2-v3',
          sensorTag: 'VIB-203',
          location: 'Pump 3 Standby Baseline',
          velRms: 0.09,
          velRmsKey: 'velrms3',
          accRms: 0.05,
          accRmsKey: 'accrms3',
          peakFreqHz: 0,
          tempC: 25.0,
          status: 'healthy',
        },
        {
          id: 'cdu2-vhx',
          sensorTag: 'VIB-HX2',
          location: 'Plate HX Skid Frame',
          velRms: 0.52,
          velRmsKey: 'velrms_hx',
          accRms: 0.23,
          accRmsKey: 'accrms_hx',
          peakFreqHz: 21.0,
          tempC: 31.6,
          status: 'healthy',
        },
      ],
      fftLabels: [
        '0.5× Sub-Sync',
        '1× Shaft',
        '2× Misalign',
        '3× Harmonic',
        '4× Structural',
        '5× Vane Pass',
        '6× BPFO',
      ],
      fftPump1: [0.24, 1.42, 1.38, 0.52, 0.28, 0.74, 0.46],
      fftPump2: [0.18, 0.96, 0.44, 0.26, 0.17, 0.45, 0.16],
      fftPump3: [0.02, 0.04, 0.02, 0.01, 0.01, 0.02, 0.01],
    },
    valve: {
      tag: 'FCV-201',
      mode: 'auto',
      positionPct: 86.4,
      setpointPct: 86.4,
      actuatorMa: 17.82,
      valveDpBar: 0.74,
      suctionBar: 2.24,
      dischargeBar: 4.89,
      filter25Bar: 0.63,
      strainer200Bar: 0.34,
      expansionBar: 2.22,
      makeupLitres24h: 0.2,
      responseTimeMs: 495,
      racksSeated: '24 / 24 Racks Seated',
      leakZones: [
        { id: 'L1', name: 'CDU Internal Sump Pan', moistureMl: 0, state: 'dry' },
        { id: 'L2', name: 'Plate HX Perimeter', moistureMl: 0, state: 'dry' },
        { id: 'L3', name: 'Supply / Return Manifolds', moistureMl: 0, state: 'dry' },
        { id: 'L4', name: 'Rack Quick-Disconnects', moistureMl: 0, state: 'dry' },
      ],
      fluidQuality: {
        glycolPct: 25.4,
        ph: 7.3,
        conductivityUsCm: 18.6,
      },
    },
  };

  cdu1Base.status = deriveUnitStatus({ ...cdu1Base, series: {} as CduSeriesBuffer });
  cdu2Base.status = deriveUnitStatus({ ...cdu2Base, series: {} as CduSeriesBuffer });

  return {
    CDU1: { ...cdu1Base, series: buildSeriesBuffer(cdu1Base, horizon) },
    CDU2: { ...cdu2Base, series: buildSeriesBuffer(cdu2Base, horizon) },
  };
}

export function createInitialAlerts(): CduAlert[] {
  const now = Date.now();
  const isoAgo = (mins: number) => new Date(now - mins * 60000).toISOString();

  return [
    {
      id: 'alt-cdu2-vib',
      unitId: 'CDU2',
      subsystem: 'vibr',
      asset: 'CDU2 · VIB-201 (Pump 1)',
      severity: 'warning',
      state: 'active',
      title: 'Elevated vibration velocity (velrms1)',
      message:
        'Pump 1 drive-end velrms1 reached 2.58 mm/s and accrms1 reached 1.18 g, approaching the ISO 10816 advisory ceiling (2.80 mm/s). 2× harmonic suggests slight shaft coupling misalignment.',
      reading: 'velrms1: 2.58 mm/s · accrms1: 1.18 g',
      firstSeenIso: isoAgo(42),
      lastUpdatedIso: isoAgo(1),
    },
    {
      id: 'alt-cdu2-filt',
      unitId: 'CDU2',
      subsystem: 'valve',
      asset: 'CDU2 · Secondary Filter (25 µm)',
      severity: 'warning',
      state: 'active',
      title: 'High filter differential pressure',
      message:
        '25 µm secondary cartridge ΔP is 0.63 bar (78.8% of the 0.80 bar service trigger). Schedule cartridge swap within the next maintenance window.',
      reading: 'Filter ΔP: 0.63 / 0.80 bar',
      firstSeenIso: isoAgo(185),
      lastUpdatedIso: isoAgo(2),
    },
    {
      id: 'alt-cdu2-atd',
      unitId: 'CDU2',
      subsystem: 'heatExchanger',
      asset: 'CDU2 · Plate HX-201',
      severity: 'warning',
      state: 'acknowledged',
      title: 'Approach temperature drift above 3.0 °C spec',
      message:
        'Measured ATD is 4.0 °C (TCS 29.4 °C − FWS 25.4 °C) with fouling index at 16.8%. Control valve FCV-201 opened to 86.4% to maintain cold-plate inlet target.',
      reading: 'ATD: 4.0 °C · Fouling: 16.8%',
      firstSeenIso: isoAgo(310),
      lastUpdatedIso: isoAgo(14),
    },
    {
      id: 'alt-cdu1-p2',
      unitId: 'CDU1',
      subsystem: 'pump2',
      asset: 'CDU1 · Pump 2 (P-102)',
      severity: 'info',
      state: 'acknowledged',
      title: '2× shaft harmonic watch',
      message:
        'Minor 2× order rise to 0.56 mm/s (+0.11 mm/s vs 30-day baseline). Bearing health remains 96.8%; planned grease check at 4,500 h.',
      reading: 'velrms2: 1.21 mm/s · RUL 142 d',
      firstSeenIso: isoAgo(95),
      lastUpdatedIso: isoAgo(18),
    },
    {
      id: 'alt-cdu1-hx',
      unitId: 'CDU1',
      subsystem: 'heatExchanger',
      asset: 'CDU1 · Plate HX-101',
      severity: 'info',
      state: 'resolved',
      title: 'Hourly thermal energy balance verified',
      message:
        'Steady-state balance closure confirmed within 0.2% across primary FWS and secondary TCS PG25 loops with ATD held at 3.0 °C.',
      reading: 'ATD: 3.0 °C · Dry Safe',
      firstSeenIso: isoAgo(240),
      lastUpdatedIso: isoAgo(60),
    },
    {
      id: 'alt-cdu1-leak',
      unitId: 'CDU1',
      subsystem: 'valve',
      asset: 'CDU1 · Leak Grid (L1–L4)',
      severity: 'info',
      state: 'resolved',
      title: 'Leak sensor continuity self-test passed',
      message:
        'All four optical and conductive leak zones verified dry (0.00 mL). Automatic fill/make-up pump idle.',
      reading: '4 / 4 Dry · 0.00 mL',
      firstSeenIso: isoAgo(420),
      lastUpdatedIso: isoAgo(120),
    },
  ];
}

export function stepUnitTelemetry(unit: CduUnit): CduUnit {
  const jitter = (amp: number) => (Math.random() - 0.5) * amp;
  const now = new Date();
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mm = String(now.getUTCMinutes()).padStart(2, '0');
  const ss = String(now.getUTCSeconds()).padStart(2, '0');
  const label = `${hh}:${mm}:${ss}`;

  const isCdu1 = unit.id === 'CDU1';
  const baseFws = isCdu1 ? 25.0 : 25.4;

  // Valve position impacts FWS flow and approach temp dynamically
  const valvePos =
    unit.valve.mode === 'manual'
      ? unit.valve.setpointPct
      : +(
          Math.max(
            35,
            Math.min(98, (isCdu1 ? 74.2 : 86.4) + jitter(1.1))
          )
        ).toFixed(1);

  const valveFactor = valvePos / (isCdu1 ? 74.2 : 86.4);
  const fwsFlowLpm = Math.round((isCdu1 ? 2993 : 3210) * (0.62 + 0.38 * valveFactor) + jitter(18));
  const fwsSupplyC = +(baseFws + jitter(0.14)).toFixed(1);

  // Higher valve opening improves HX cooling slightly
  const atdEffect = (1 - valveFactor) * 2.2;
  const targetAtd = (isCdu1 ? 3.0 : 4.0) + atdEffect;
  const tcsSupplyC = +(Math.max(fwsSupplyC + 1.8, fwsSupplyC + targetAtd + jitter(0.1))).toFixed(1);
  const tcsReturnC = +(tcsSupplyC + (isCdu1 ? 10.0 : 10.8) + jitter(0.22)).toFixed(1);
  const fwsReturnC = +(fwsSupplyC + (isCdu1 ? 8.0 : 9.4) + jitter(0.18)).toFixed(1);
  const ambientTempC = +((isCdu1 ? 23.4 : 24.2) + jitter(0.12)).toFixed(1);
  const humidityPct = +((isCdu1 ? 44.5 : 47.0) + jitter(0.35)).toFixed(1);

  const stepPump = (p: CduUnit['pumps']['pump1'], nominalFlow: number, nominalPres: number, nominalRpm: number, nominalKw: number, nominalVib: number) => {
    if (p.role === 'standby') {
      return {
        ...p,
        flowrate: 0,
        rpm: 0,
        vfdHz: 0,
        powerKw: 0.1,
        pressure: +(unit.valve.suctionBar + jitter(0.02)).toFixed(2),
        temp: +(ambientTempC + 0.7 + jitter(0.1)).toFixed(1),
      };
    }
    const flowrate = Math.round(nominalFlow + jitter(14));
    const rpm = Math.round(nominalRpm + jitter(10));
    const vfdHz = +((rpm / 3600) * 60).toFixed(1);
    const pressure = +(nominalPres + jitter(0.04)).toFixed(2);
    const temp = +(tcsSupplyC + 0.4 + (nominalVib > 2 ? 1.0 : 0) + jitter(0.12)).toFixed(1);
    const powerKw = +(nominalKw + jitter(0.25)).toFixed(1);
    return { ...p, flowrate, rpm, vfdHz, pressure, temp, powerKw };
  };

  const p1NominalFlow = isCdu1 ? 1232 : 1368;
  const p2NominalFlow = isCdu1 ? 1228 : 1344;
  const p3NominalFlow = isCdu1 ? 1230 : 1356;

  const pump1 = stepPump(unit.pumps.pump1, p1NominalFlow, isCdu1 ? 4.63 : 4.92, isCdu1 ? 2180 : 2390, isCdu1 ? 17.2 : 21.4, isCdu1 ? 1.14 : 2.58);
  const pump2 = stepPump(unit.pumps.pump2, p2NominalFlow, isCdu1 ? 4.61 : 4.86, isCdu1 ? 2175 : 2365, isCdu1 ? 17.0 : 20.6, isCdu1 ? 1.21 : 1.46);
  const pump3 = stepPump(unit.pumps.pump3, p3NominalFlow, isCdu1 ? 4.62 : 4.88, isCdu1 ? 2178 : 2376, isCdu1 ? 17.1 : 21.0, 0.92);

  const velrms1 =
    pump1.role === 'standby'
      ? +(0.08 + Math.abs(jitter(0.02))).toFixed(2)
      : +((isCdu1 ? 1.14 : 2.58) + jitter(0.08)).toFixed(2);
  const accrms1 =
    pump1.role === 'standby'
      ? +(0.04 + Math.abs(jitter(0.01))).toFixed(2)
      : +((isCdu1 ? 0.42 : 1.18) + jitter(0.05)).toFixed(2);
  const velrms2 =
    pump2.role === 'standby'
      ? +(0.08 + Math.abs(jitter(0.02))).toFixed(2)
      : +((isCdu1 ? 1.21 : 1.46) + jitter(0.06)).toFixed(2);
  const accrms2 =
    pump2.role === 'standby'
      ? +(0.04 + Math.abs(jitter(0.01))).toFixed(2)
      : +((isCdu1 ? 0.48 : 0.61) + jitter(0.03)).toFixed(2);
  const velrms3 =
    pump3.role === 'standby'
      ? +(0.08 + Math.abs(jitter(0.02))).toFixed(2)
      : +(0.96 + jitter(0.05)).toFixed(2);
  const accrms3 =
    pump3.role === 'standby'
      ? +(0.04 + Math.abs(jitter(0.01))).toFixed(2)
      : +(0.34 + jitter(0.03)).toFixed(2);

  const suctionBar = +((isCdu1 ? 2.18 : 2.24) + jitter(0.02)).toFixed(2);
  const dischargeBar = +((isCdu1 ? 4.63 : 4.89) + jitter(0.04)).toFixed(2);
  const dpBar = +(dischargeBar - suctionBar).toFixed(2);
  const filter25Bar = +((isCdu1 ? 0.24 : 0.63) + jitter(0.01)).toFixed(2);
  const actuatorMa = +(4 + (valvePos / 100) * 16).toFixed(2);
  const td = +calcDewPoint(ambientTempC, humidityPct).toFixed(2);
  const atd = +(tcsSupplyC - fwsSupplyC).toFixed(2);
  const totalFlow = Math.round(pump1.flowrate + pump2.flowrate + pump3.flowrate);

  const pushRoll = <T,>(arr: T[], next: T): T[] => [...arr.slice(1), next];

  const nextUnit: CduUnit = {
    ...unit,
    lastUpdatedIso: now.toISOString(),
    pumps: { pump1, pump2, pump3 },
    heatExchanger: {
      ...unit.heatExchanger,
      fwsSupplyC,
      fwsReturnC,
      fwsFlowLpm,
      tcsSupplyC,
      tcsReturnC,
      ambientTempC,
      humidityPct,
    },
    vibr: {
      ...unit.vibr,
      velrms1,
      accrms1,
      velrms2,
      accrms2,
      velrms3,
      accrms3,
      channels: unit.vibr.channels.map((ch) => {
        if (ch.velRmsKey === 'velrms1') {
          return {
            ...ch,
            velRms: velrms1,
            accRms: accrms1,
            status: velrms1 >= unit.vibr.isoLimitCrit ? 'critical' : velrms1 >= unit.vibr.isoLimitWarn * 0.88 ? 'warning' : 'healthy',
          };
        }
        if (ch.velRmsKey === 'velrms2') {
          return {
            ...ch,
            velRms: velrms2,
            accRms: accrms2,
            status: velrms2 >= unit.vibr.isoLimitCrit ? 'critical' : velrms2 >= unit.vibr.isoLimitWarn * 0.88 ? 'warning' : 'healthy',
          };
        }
        if (ch.velRmsKey === 'velrms3') {
          return {
            ...ch,
            velRms: velrms3,
            accRms: accrms3,
          };
        }
        return ch;
      }),
    },
    valve: {
      ...unit.valve,
      positionPct: valvePos,
      actuatorMa,
      suctionBar,
      dischargeBar,
      filter25Bar,
    },
    series: {
      labels: pushRoll(unit.series.labels, label),
      tcsSupply: pushRoll(unit.series.tcsSupply, tcsSupplyC),
      tcsReturn: pushRoll(unit.series.tcsReturn, tcsReturnC),
      fwsSupply: pushRoll(unit.series.fwsSupply, fwsSupplyC),
      dewPoint: pushRoll(unit.series.dewPoint, td),
      atd: pushRoll(unit.series.atd, atd),
      totalFlow: pushRoll(unit.series.totalFlow, totalFlow),
      pump1Flow: pushRoll(unit.series.pump1Flow, pump1.flowrate),
      pump2Flow: pushRoll(unit.series.pump2Flow, pump2.flowrate),
      pump3Flow: pushRoll(unit.series.pump3Flow, pump3.flowrate),
      velrms1: pushRoll(unit.series.velrms1, velrms1),
      velrms2: pushRoll(unit.series.velrms2, velrms2),
      accrms1: pushRoll(unit.series.accrms1, accrms1),
      suction: pushRoll(unit.series.suction, suctionBar),
      discharge: pushRoll(unit.series.discharge, dischargeBar),
      dpBar: pushRoll(unit.series.dpBar, dpBar),
      valvePos: pushRoll(unit.series.valvePos, valvePos),
      filter25: pushRoll(unit.series.filter25, filter25Bar),
    },
  };

  nextUnit.status = deriveUnitStatus(nextUnit);
  return nextUnit;
}

export function exportFleetCsv(units: CduUnit[]) {
  const ts = formatUtcTimestamp(new Date());
  const rows: string[][] = [
    ['Timestamp_UTC', 'Unit', 'Subsystem', 'Parameter', 'Value', 'Unit_Measure', 'Status'],
  ];

  for (const u of units) {
    const m = computeDerivedMetrics(u);
    rows.push(
      [ts, u.id, 'pump1', 'flowrate1', String(u.pumps.pump1.flowrate), 'L/min', u.pumps.pump1.role],
      [ts, u.id, 'pump1', 'pressure1', u.pumps.pump1.pressure.toFixed(2), 'bar', u.pumps.pump1.role],
      [ts, u.id, 'pump1', 'temp1', u.pumps.pump1.temp.toFixed(1), 'degC', u.pumps.pump1.role],
      [ts, u.id, 'pump2', 'flowrate2', String(u.pumps.pump2.flowrate), 'L/min', u.pumps.pump2.role],
      [ts, u.id, 'pump2', 'pressure2', u.pumps.pump2.pressure.toFixed(2), 'bar', u.pumps.pump2.role],
      [ts, u.id, 'pump2', 'temp2', u.pumps.pump2.temp.toFixed(1), 'degC', u.pumps.pump2.role],
      [ts, u.id, 'pump3', 'flowrate3', String(u.pumps.pump3.flowrate), 'L/min', u.pumps.pump3.role],
      [ts, u.id, 'pump3', 'pressure3', u.pumps.pump3.pressure.toFixed(2), 'bar', u.pumps.pump3.role],
      [ts, u.id, 'pump3', 'temp3', u.pumps.pump3.temp.toFixed(1), 'degC', u.pumps.pump3.role],
      [ts, u.id, 'heat_exchanger', 'FWS_Supply', u.heatExchanger.fwsSupplyC.toFixed(1), 'degC', u.status],
      [ts, u.id, 'heat_exchanger', 'FWS_Return', u.heatExchanger.fwsReturnC.toFixed(1), 'degC', u.status],
      [ts, u.id, 'heat_exchanger', 'TCS_Supply', u.heatExchanger.tcsSupplyC.toFixed(1), 'degC', u.status],
      [ts, u.id, 'heat_exchanger', 'TCS_Return', u.heatExchanger.tcsReturnC.toFixed(1), 'degC', u.status],
      [ts, u.id, 'heat_exchanger', 'ATD', m.atd.toFixed(1), 'degC', m.atd <= 3.5 ? 'on_spec' : 'drift'],
      [ts, u.id, 'heat_exchanger', 'Dew_Point_Td', m.dewPointC.toFixed(1), 'degC', 'dry_safe'],
      [ts, u.id, 'heat_exchanger', 'IT_Heat_Load', String(m.qTcsKw), 'kW', u.status],
      [ts, u.id, 'vibr', 'velrms1', u.vibr.velrms1.toFixed(2), 'mm/s', u.vibr.velrms1 >= 2.5 ? 'watch' : 'normal'],
      [ts, u.id, 'vibr', 'accrms1', u.vibr.accrms1.toFixed(2), 'g', u.vibr.accrms1 >= 1.0 ? 'watch' : 'normal'],
      [ts, u.id, 'vibr', 'velrms2', u.vibr.velrms2.toFixed(2), 'mm/s', 'normal'],
      [ts, u.id, 'vibr', 'accrms2', u.vibr.accrms2.toFixed(2), 'g', 'normal'],
      [ts, u.id, 'valve', 'Position', u.valve.positionPct.toFixed(1), '%', u.valve.mode],
      [ts, u.id, 'valve', 'Header_DP', m.dpBar.toFixed(2), 'bar', u.status],
      [ts, u.id, 'valve', 'Filter_25um_DP', u.valve.filter25Bar.toFixed(2), 'bar', u.valve.filter25Bar >= 0.56 ? 'watch' : 'clean']
    );
  }

  const csvContent = rows.map((r) => r.join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `noctis_cdu1_cdu2_telemetry.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
