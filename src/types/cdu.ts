export type TimeWindow = '15m' | '1h' | '6h' | '24h';

export type UnitId = 'CDU1' | 'CDU2';

export type UnitStatus = 'healthy' | 'warning' | 'critical';

export type NavSection = 'fleet' | 'unit' | 'vibration' | 'reports' | 'alerts';

export type UnitSubTab = 'overview' | 'pumps' | 'hx' | 'vibr' | 'valve';

export type PumpRole = 'duty1' | 'duty2' | 'standby';

export interface PumpTelemetry {
  id: 'pump1' | 'pump2' | 'pump3';
  code: string;
  label: string;
  /** Mapped client tag names: flowrate1 / flowrate2 / flowrate3 */
  flowKey: string;
  pressureKey: string;
  tempKey: string;
  role: PumpRole;
  flowrate: number; // L/min (max 2500)
  pressure: number; // bar discharge pressure
  temp: number; // °C casing / coolant exit temp
  rpm: number;
  vfdHz: number;
  powerKw: number;
  bearingHealth: number; // %
  bearingTempC: number; // °C
  cumulativeHours: number;
  rulDays: number;
}

export interface HeatExchangerTelemetry {
  tag: string;
  fwsSupplyC: number;
  fwsReturnC: number;
  fwsFlowLpm: number;
  tcsSupplyC: number;
  tcsReturnC: number;
  designAtdC: number;
  hxTcsDpBar: number;
  hxFwsDpBar: number;
  foulingIndexPct: number;
  ambientTempC: number;
  humidityPct: number;
  plateCount: number;
  ratedCapacityKw: number;
}

export interface VibrationChannel {
  id: string;
  sensorTag: string;
  location: string;
  velRms: number; // mm/s (e.g. velrms1)
  velRmsKey: string;
  accRms: number; // g (e.g. accrms1)
  accRmsKey: string;
  peakFreqHz: number;
  tempC: number;
  status: UnitStatus;
}

export interface VibrationTelemetry {
  /** Primary client-requested tags */
  velrms1: number; // mm/s
  accrms1: number; // g
  velrms2: number; // mm/s
  accrms2: number; // g
  velrms3: number; // mm/s
  accrms3: number; // g
  healthIndexPct: number;
  isoLimitWarn: number; // mm/s (2.8 mm/s ISO 10816)
  isoLimitCrit: number; // mm/s (4.5 mm/s)
  channels: VibrationChannel[];
  fftLabels: string[];
  fftPump1: number[];
  fftPump2: number[];
  fftPump3: number[];
}

export interface ValveTelemetry {
  tag: string;
  mode: 'auto' | 'manual';
  positionPct: number; // % open
  setpointPct: number; // % target
  actuatorMa: number; // 4-20 mA
  valveDpBar: number; // bar across control valve
  suctionBar: number;
  dischargeBar: number;
  filter25Bar: number; // secondary 25 µm filter ΔP (trigger 0.80 bar)
  strainer200Bar: number; // primary 200 µm strainer ΔP (trigger 0.60 bar)
  expansionBar: number;
  makeupLitres24h: number;
  responseTimeMs: number;
  racksSeated: string;
  leakZones: {
    id: string;
    name: string;
    moistureMl: number;
    state: 'dry' | 'wet';
  }[];
  fluidQuality: {
    glycolPct: number;
    ph: number;
    conductivityUsCm: number;
  };
}

export interface CduSeriesBuffer {
  labels: string[];
  tcsSupply: number[];
  tcsReturn: number[];
  fwsSupply: number[];
  dewPoint: number[];
  atd: number[];
  totalFlow: number[];
  pump1Flow: number[];
  pump2Flow: number[];
  pump3Flow: number[];
  velrms1: number[];
  velrms2: number[];
  accrms1: number[];
  suction: number[];
  discharge: number[];
  dpBar: number[];
  valvePos: number[];
  filter25: number[];
}

export interface CduUnit {
  id: UnitId;
  code: string;
  name: string;
  site: string;
  location: string;
  coolingClass: string;
  fluid: string;
  ratedKw: number;
  status: UnitStatus;
  lastUpdatedIso: string;
  rotationHoursRemaining: number;
  pumps: {
    pump1: PumpTelemetry;
    pump2: PumpTelemetry;
    pump3: PumpTelemetry;
  };
  heatExchanger: HeatExchangerTelemetry;
  vibr: VibrationTelemetry;
  valve: ValveTelemetry;
  series: CduSeriesBuffer;
}

export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertState = 'active' | 'acknowledged' | 'resolved';

export interface CduAlert {
  id: string;
  unitId: UnitId;
  subsystem: 'pump1' | 'pump2' | 'pump3' | 'heatExchanger' | 'vibr' | 'valve';
  asset: string;
  severity: AlertSeverity;
  state: AlertState;
  title: string;
  message: string;
  reading: string;
  firstSeenIso: string;
  lastUpdatedIso: string;
}
