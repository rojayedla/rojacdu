import { computeDerivedMetrics, formatUtcTimestamp } from './cduData';
import type { CduAlert, CduUnit } from '../types/cdu';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function exportHtmlReport(units: CduUnit[], alerts: CduAlert[], reportId: string) {
  const generatedAt = formatUtcTimestamp(new Date());
  const unitSections = units
    .map((u) => {
      const m = computeDerivedMetrics(u);
      const { pump1, pump2, pump3 } = u.pumps;
      const hx = u.heatExchanger;
      const vibr = u.vibr;
      const v = u.valve;

      const pumpRows = [pump1, pump2, pump3]
        .map((p, idx) => {
          const vel = idx === 0 ? vibr.velrms1 : idx === 1 ? vibr.velrms2 : vibr.velrms3;
          const acc = idx === 0 ? vibr.accrms1 : idx === 1 ? vibr.accrms2 : vibr.accrms3;
          const status =
            p.role === 'standby'
              ? 'Standby'
              : vel >= vibr.isoLimitWarn * 0.88
                ? 'Warning'
                : 'Healthy';
          return `
            <tr>
              <td><strong>${escapeHtml(p.label)} (${escapeHtml(p.code)})</strong></td>
              <td>${escapeHtml(p.role)}</td>
              <td class="num">${p.flowrate.toLocaleString('en-GB')} L/min</td>
              <td class="num">${p.pressure.toFixed(2)} bar</td>
              <td class="num">${p.temp.toFixed(1)} °C</td>
              <td class="num">${p.rpm.toLocaleString('en-GB')} RPM</td>
              <td class="num">${p.powerKw.toFixed(1)} kW</td>
              <td class="num">${vel.toFixed(2)} mm/s / ${acc.toFixed(2)} g</td>
              <td class="num">${p.bearingHealth.toFixed(1)}% (${p.rulDays} d)</td>
              <td>${escapeHtml(status)}</td>
            </tr>`;
        })
        .join('');

      const leakRows = v.leakZones
        .map(
          (z) => `
          <tr>
            <td>${escapeHtml(z.id)}</td>
            <td>${escapeHtml(z.name)}</td>
            <td class="num">${z.moistureMl.toFixed(2)} mL</td>
            <td>${escapeHtml(z.state.toUpperCase())}</td>
          </tr>`
        )
        .join('');

      return `
        <section class="card">
          <div class="section-head">
            <div>
              <h2>${escapeHtml(u.id)} — ${escapeHtml(u.code)} Condition Analysis</h2>
              <p class="muted">${escapeHtml(u.site)} · ${escapeHtml(u.location)} · ${escapeHtml(u.coolingClass)} · ${escapeHtml(u.fluid)}</p>
            </div>
            <span class="badge ${escapeHtml(u.status)}">${escapeHtml(u.status.toUpperCase())}</span>
          </div>

          <div class="kpi-row">
            <div class="kpi"><span>IT Heat Load</span><strong>${m.qTcsKw.toLocaleString('en-GB')} kW</strong><small>${m.capPct}% capacity</small></div>
            <div class="kpi"><span>Total TCS Flow</span><strong>${m.totalTcsFlow.toLocaleString('en-GB')} L/min</strong><small>${m.activePumpCount} Duty / ${m.standbyCount} Standby</small></div>
            <div class="kpi"><span>Approach Temp (ATD)</span><strong>${m.atd.toFixed(1)} °C</strong><small>Spec ${hx.designAtdC.toFixed(1)} °C</small></div>
            <div class="kpi"><span>Dew-Point Margin</span><strong>+${m.tcsMarginC.toFixed(1)} °C</strong><small>Td ${m.dewPointC.toFixed(1)} °C</small></div>
            <div class="kpi"><span>velrms1 / accrms1</span><strong>${vibr.velrms1.toFixed(2)} mm/s</strong><small>${vibr.accrms1.toFixed(2)} g RMS</small></div>
          </div>

          <h3>1. N+1 Pump Module Telemetry (pump1, pump2, pump3)</h3>
          <table>
            <thead>
              <tr>
                <th>Pump</th><th>Role</th><th class="num">Flowrate</th><th class="num">Pressure</th>
                <th class="num">Temp</th><th class="num">RPM</th><th class="num">Power</th>
                <th class="num">velrms / accrms</th><th class="num">Bearing (RUL)</th><th>Status</th>
              </tr>
            </thead>
            <tbody>${pumpRows}</tbody>
          </table>

          <h3>2. Heat Exchanger Thermal Energy Balance (${escapeHtml(hx.tag)})</h3>
          <table>
            <thead>
              <tr><th>Thermal Parameter</th><th class="num">Primary (FWS)</th><th class="num">Secondary (TCS)</th></tr>
            </thead>
            <tbody>
              <tr><td>Working Fluid</td><td class="num">Treated Water</td><td class="num">${escapeHtml(u.fluid)}</td></tr>
              <tr><td>Supply Temperature</td><td class="num">${hx.fwsSupplyC.toFixed(1)} °C</td><td class="num">${hx.tcsSupplyC.toFixed(1)} °C</td></tr>
              <tr><td>Return Temperature</td><td class="num">${hx.fwsReturnC.toFixed(1)} °C</td><td class="num">${hx.tcsReturnC.toFixed(1)} °C</td></tr>
              <tr><td>Temperature Rise (ΔT)</td><td class="num">${m.fwsDt.toFixed(1)} K</td><td class="num">${m.tcsDt.toFixed(1)} K</td></tr>
              <tr><td>Volumetric Flow</td><td class="num">${hx.fwsFlowLpm.toLocaleString('en-GB')} L/min</td><td class="num">${m.totalTcsFlow.toLocaleString('en-GB')} L/min</td></tr>
              <tr><td>HX Pressure Drop / Fouling</td><td class="num">${hx.hxFwsDpBar.toFixed(2)} bar</td><td class="num">${hx.hxTcsDpBar.toFixed(2)} bar (${hx.foulingIndexPct}%)</td></tr>
              <tr><td><strong>Energy Transfer (Q)</strong></td><td class="num"><strong>${m.qFwsKw.toLocaleString('en-GB')} kW</strong></td><td class="num"><strong>${m.qTcsKw.toLocaleString('en-GB')} kW (+${m.pumpHeatKw} kW pump)</strong></td></tr>
              <tr><td>Balance Closure Variance</td><td class="num" colspan="2">${m.balanceVariancePct}%</td></tr>
            </tbody>
          </table>

          <h3>3. Valve, Filtration, Fluid Chemistry &amp; Leak Grid</h3>
          <table>
            <thead>
              <tr><th>Metric</th><th class="num">Current Value</th><th class="num">Limit / Spec</th><th>Status</th></tr>
            </thead>
            <tbody>
              <tr><td>Modulating Valve (${escapeHtml(v.tag)})</td><td class="num">${v.positionPct.toFixed(1)}% (${escapeHtml(v.mode)})</td><td class="num">${v.actuatorMa.toFixed(2)} mA</td><td>Linear</td></tr>
              <tr><td>Header Differential Pressure</td><td class="num">${m.dpBar.toFixed(2)} bar (${m.dpPsi} psi)</td><td class="num">80.0 psi max</td><td>${m.dpUtilPct}% util</td></tr>
              <tr><td>Secondary Micro-Filter (25 µm) ΔP</td><td class="num">${v.filter25Bar.toFixed(2)} bar</td><td class="num">0.80 bar trigger</td><td>${v.filter25Bar >= 0.56 ? 'Watch' : 'Clean'}</td></tr>
              <tr><td>Primary Strainer (200 µm) ΔP</td><td class="num">${v.strainer200Bar.toFixed(2)} bar</td><td class="num">0.60 bar trigger</td><td>Clean</td></tr>
              <tr><td>PG25 Fluid Chemistry</td><td class="num">${v.fluidQuality.glycolPct}% · pH ${v.fluidQuality.ph}</td><td class="num">&lt; 25 µS/cm (${v.fluidQuality.conductivityUsCm})</td><td>OCP Spec</td></tr>
            </tbody>
          </table>

          <h3>4. Optical &amp; Conductive Leak Detection Zones</h3>
          <table>
            <thead><tr><th>Zone</th><th>Location</th><th class="num">Moisture</th><th>State</th></tr></thead>
            <tbody>${leakRows}</tbody>
          </table>
        </section>`;
    })
    .join('\n');

  const alertRows = alerts
    .filter((a) => units.some((u) => u.id === a.unitId))
    .map(
      (a) => `
      <tr>
        <td>${escapeHtml(a.unitId)}</td>
        <td>${escapeHtml(a.severity.toUpperCase())}</td>
        <td>${escapeHtml(a.state.toUpperCase())}</td>
        <td>${escapeHtml(a.asset)}</td>
        <td>${escapeHtml(a.title)} — ${escapeHtml(a.reading)}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Flowserve Noctis CDU Analysis Report — ${escapeHtml(reportId)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #0c1214; color: #edf3f5; margin: 0; padding: 28px; line-height: 1.5; }
  .wrap { max-width: 1120px; margin: 0 auto; display: grid; gap: 20px; }
  .header { border-bottom: 1px solid #213138; padding-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
  h1 { margin: 0; font-size: 24px; letter-spacing: -0.02em; }
  h2 { margin: 0; font-size: 18px; }
  h3 { margin: 18px 0 8px; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a8b0; }
  .muted { color: #94a8b0; font-size: 13px; margin: 4px 0 0; }
  .card { background: #111a1e; border: 1px solid #213138; border-radius: 10px; padding: 20px; }
  .section-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
  .badge { font-family: ui-monospace, monospace; font-size: 11px; padding: 3px 8px; border-radius: 4px; border: 1px solid #38515c; }
  .badge.healthy { color: #87d69b; border-color: rgba(135,214,155,0.4); }
  .badge.warning { color: #e8b954; border-color: rgba(232,185,84,0.45); }
  .badge.critical { color: #f27474; border-color: rgba(242,116,116,0.45); }
  .kpi-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
  .kpi { background: #0c1214; border: 1px solid #213138; border-radius: 8px; padding: 12px; display: flex; flex-direction: column; gap: 4px; }
  .kpi span { font-size: 11px; color: #94a8b0; text-transform: uppercase; }
  .kpi strong { font-size: 20px; font-variant-numeric: tabular-nums; }
  .kpi small { font-size: 11px; color: #63c7d6; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; background: #0c1214; border: 1px solid #213138; border-radius: 6px; overflow: hidden; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #213138; text-align: left; }
  th { background: #152024; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #94a8b0; }
  tr:last-child td { border-bottom: 0; }
  .num { text-align: right; font-family: ui-monospace, monospace; font-variant-numeric: tabular-nums; white-space: nowrap; }
  @media print { body { background: #fff; color: #0d1d24; padding: 12px; } .card, table, .kpi { background: #fff; border-color: #cfdbe1; } th { background: #f4f7f9; color: #374e58; } .muted, h3, .kpi span { color: #4a626d; } }
</style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <div>
        <h1>Flowserve Noctis™ CDU — Analysis &amp; Condition Report</h1>
        <p class="muted">Report ID: ${escapeHtml(reportId)} · Generated: ${escapeHtml(generatedAt)} · Standards: ASHRAE TC 9.9 (W27), OCP PG25, ISO 10816</p>
      </div>
    </div>
    ${unitSections}
    <section class="card">
      <h2>Diagnostic Log &amp; Advisories</h2>
      <table>
        <thead><tr><th>Unit</th><th>Severity</th><th>State</th><th>Asset</th><th>Finding</th></tr></thead>
        <tbody>${alertRows || '<tr><td colspan="5">No advisories logged for selected units.</td></tr>'}</tbody>
      </table>
    </section>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `noctis_cdu_report_${reportId.toLowerCase()}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
