"use client";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartCard, ErrorBox, gridProps, Loading, Notice, PageHeader, Section, Stat, tooltipStyle } from "@/components/ui";
import { fmt, fmtShort, fmtTime, Metrics, MODEL_COLORS, MODEL_ORDER, ModelKey, TestPredRow, useJson } from "@/lib/data";

export default function Performance() {
  const m = useJson<Metrics>("metrics");
  const hist = useJson<Record<string, number[]>>("training_history");
  const tp = useJson<Record<string, TestPredRow[]>>("test_predictions");
  const [hz, setHz] = useState("1");

  return (
    <>
      <PageHeader kicker="Model performance" title="How well does the LSTM forecast BRPL demand?">
        All numbers on this page are measured on the held-out test period, produced by <code className="font-mono text-volt-300">src/evaluate.py</code>.
      </PageHeader>
      {m.loading ? (
        <Section title="Results"><Loading what="metrics" /></Section>
      ) : m.error ? (
        <Section title="Results"><ErrorBox message={m.error} /></Section>
      ) : (
        <Body m={m.data!} hz={hz} setHz={setHz} hist={hist.data} tp={tp.data} />
      )}
    </>
  );
}

function Body({ m, hz, setHz, hist, tp }: { m: Metrics; hz: string; setHz: (h: string) => void; hist: Record<string, number[]> | null; tp: Record<string, TestPredRow[]> | null }) {
  const H = m.horizons[hz];
  const bars = MODEL_ORDER.map((k) => ({ k, name: m.model_names[k], MAE: H[k].all.MAE, RMSE: H[k].all.RMSE }));
  const best = MODEL_ORDER.reduce((a, b) => (H[b].all.MAE < H[a].all.MAE ? b : a));
  const byH = m.lstm_mae_by_horizon.map((v, i) => ({ h: i + 1, LSTM: v, Persistence: m.persistence_mae_by_horizon[i] }));
  const curve = hist ? hist.loss.map((v, i) => ({ epoch: i + 1, train: v, validation: hist.val_loss[i] })) : [];

  const err = useMemo(() => {
    if (!tp) return null;
    const rows = tp[hz];
    const e = rows.map((r) => ({ t: r.t, err: r.lstm - r.actual }));
    const lo = Math.floor(Math.min(...e.map((x) => x.err)) / 25) * 25;
    const hi = Math.ceil(Math.max(...e.map((x) => x.err)) / 25) * 25;
    const nb = Math.min(60, Math.max(10, Math.round((hi - lo) / 25)));
    const w = (hi - lo) / nb;
    const bins = Array.from({ length: nb }, (_, i) => ({ x: Math.round(lo + (i + 0.5) * w), n: 0 }));
    for (const x of e) bins[Math.min(nb - 1, Math.floor((x.err - lo) / w))].n++;
    const bias = e.reduce((a, b) => a + b.err, 0) / e.length;
    return { series: e, bins, bias };
  }, [tp, hz]);

  return (
    <>
      <Section title="Headline numbers (LSTM, test set)">
        <div className="mb-4 flex gap-1.5">
          {Object.keys(m.horizons).map((h) => (
            <button key={h} onClick={() => setHz(h)} aria-pressed={hz === h} className={`rounded-md px-3 py-1.5 text-sm ${hz === h ? "bg-volt-500 text-white" : "bg-ink-700 text-slate-300"}`}>
              {h} h ahead
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="MAE" value={fmt(H.lstm.all.MAE, 1)} unit="MW" sub="average absolute miss" />
          <Stat label="RMSE" value={fmt(H.lstm.all.RMSE, 1)} unit="MW" sub="penalises large misses" />
          <Stat label="MAPE" value={fmt(H.lstm.all.MAPE, 2)} unit="%" sub="miss relative to actual load" />
          <Stat label="R²" value={fmt(H.lstm.all.R2, 3)} sub="variance explained" />
        </div>
        <div className="mt-4">
          <Notice tone={best === "lstm" ? "info" : "warn"}>
            At {hz} h ahead, the lowest test MAE is from <strong>{m.model_names[best]}</strong> ({fmt(H[best].all.MAE, 1)} MW)
            {best === "lstm" ? "." : <>; the LSTM&apos;s MAE is {fmt(H.lstm.all.MAE, 1)} MW. We report this as measured rather than presenting the LSTM as the best model.</>}
          </Notice>
        </div>
      </Section>

      <Section title="Comparison against baselines" intro={`Test-set metrics at ${hz} h ahead. n = ${fmt(H.lstm.all.n)} forecast hours, identical for every model.`}>
        <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
          <div className="card overflow-x-auto p-0">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-ink-700 text-left text-slate-400">
                  {["Model", "MAE (MW)", "RMSE (MW)", "MAPE", "R²"].map((x) => <th key={x} className="px-4 py-3 font-medium">{x}</th>)}
                </tr>
              </thead>
              <tbody>
                {MODEL_ORDER.map((k) => (
                  <tr key={k} className={`border-b border-ink-800 tabular-nums ${k === best ? "text-volt-300" : ""}`}>
                    <td className="px-4 py-2.5 font-medium">{m.model_names[k]}</td>
                    <td className="px-4 py-2.5">{fmt(H[k].all.MAE, 1)}</td>
                    <td className="px-4 py-2.5">{fmt(H[k].all.RMSE, 1)}</td>
                    <td className="px-4 py-2.5">{fmt(H[k].all.MAPE, 2)}%</td>
                    <td className="px-4 py-2.5">{fmt(H[k].all.R2, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ChartCard title="MAE by model" height={280}>
            <ResponsiveContainer>
              <BarChart data={bars} layout="vertical" margin={{ left: 40 }}>
                <CartesianGrid {...gridProps} />
                <XAxis type="number" unit=" MW" />
                <YAxis type="category" dataKey="name" width={130} tick={{ fill: "#cbd5e1", fontSize: 11 }} />
                <Tooltip {...tooltipStyle} formatter={(v: number) => `${fmt(v, 1)} MW`} />
                <Bar isAnimationActive={false} dataKey="MAE">
                  {bars.map((b) => <Cell key={b.k} fill={MODEL_COLORS[b.k as ModelKey]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </Section>

      <Section title="Error vs forecast horizon">
        <ChartCard title="LSTM test MAE for every horizon 1–24 h" caption="Persistence is shown for reference: it degrades quickly because load follows a strong daily cycle." height={300}>
          <ResponsiveContainer>
            <LineChart data={byH}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="h" tickFormatter={(h) => `${h}h`} />
              <YAxis unit=" MW" width={70} />
              <Tooltip {...tooltipStyle} labelFormatter={(h) => `${h} h ahead`} formatter={(v: number) => `${fmt(v, 1)} MW`} />
              <Legend />
              <Line isAnimationActive={false} dataKey="LSTM" stroke={MODEL_COLORS.lstm} strokeWidth={2} />
              <Line isAnimationActive={false} dataKey="Persistence" stroke={MODEL_COLORS.persistence} strokeWidth={1.5} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </Section>

      <Section title="Peak vs off-peak hours" intro={`Peak = test hours with actual load ≥ ${fmt(H.peak_threshold_mw)} MW (top 25% of the test period at this horizon).`}>
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-ink-700 text-left text-slate-400">
                {["Model", "Peak MAE", "Peak MAPE", "Off-peak MAE", "Off-peak MAPE"].map((x) => <th key={x} className="px-4 py-3 font-medium">{x}</th>)}
              </tr>
            </thead>
            <tbody>
              {MODEL_ORDER.map((k) => (
                <tr key={k} className="border-b border-ink-800 tabular-nums">
                  <td className="px-4 py-2.5 font-medium">{m.model_names[k]}</td>
                  <td className="px-4 py-2.5">{fmt(H[k].peak.MAE, 1)} MW</td>
                  <td className="px-4 py-2.5">{fmt(H[k].peak.MAPE, 2)}%</td>
                  <td className="px-4 py-2.5">{fmt(H[k].off_peak.MAE, 1)} MW</td>
                  <td className="px-4 py-2.5">{fmt(H[k].off_peak.MAPE, 2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="LSTM error analysis">
        {!err ? (
          <Loading what="predictions" />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            <ChartCard title={`Error over the test period (${hz} h ahead)`} caption="Forecast − actual. Positive = over-forecast." height={280}>
              <ResponsiveContainer>
                <LineChart data={err.series}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="t" tickFormatter={fmtShort} minTickGap={80} />
                  <YAxis unit=" MW" width={70} />
                  <Tooltip {...tooltipStyle} labelFormatter={(t) => fmtTime(String(t))} formatter={(v: number) => `${fmt(v, 1)} MW`} />
                  <ReferenceLine y={0} stroke="#94a3b8" />
                  <Line isAnimationActive={false} dataKey="err" name="Error" stroke={MODEL_COLORS.lstm} dot={false} strokeWidth={0.8} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Error distribution" caption={`Mean error (bias): ${fmt(err.bias, 1)} MW`} height={280}>
              <ResponsiveContainer>
                <BarChart data={err.bins}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="x" unit=" MW" minTickGap={30} />
                  <YAxis width={50} />
                  <Tooltip {...tooltipStyle} labelFormatter={(x) => `≈ ${x} MW`} />
                  <ReferenceLine x={err.bins.reduce((a, b) => (Math.abs(b.x) < Math.abs(a.x) ? b : a)).x} stroke="#94a3b8" />
                  <Bar isAnimationActive={false} dataKey="n" name="Hours" fill={MODEL_COLORS.lstm} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        )}
      </Section>

      <Section title="Training and validation loss">
        <div className="grid gap-5 lg:grid-cols-2">
          <ChartCard title="Selected LSTM configuration" caption="Mean squared error on standardised load. Early stopping restored the best validation epoch." height={280}>
            {curve.length ? (
              <ResponsiveContainer>
                <LineChart data={curve}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="epoch" />
                  <YAxis width={60} scale="log" domain={["auto", "auto"]} tickFormatter={(v) => v.toFixed(3)} />
                  <Tooltip {...tooltipStyle} formatter={(v: number) => v.toFixed(4)} />
                  <Legend />
                  <Line isAnimationActive={false} dataKey="train" stroke="#94a3b8" dot={false} />
                  <Line isAnimationActive={false} dataKey="validation" stroke={MODEL_COLORS.lstm} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <Loading />
            )}
          </ChartCard>
          <div className="card">
            <p className="font-medium text-white">Most important XGBoost inputs ({hz} h ahead)</p>
            <p className="mt-1 text-sm text-slate-400">Gain-based importance; shows which signals the strongest tree baseline relies on.</p>
            <ul className="mt-4 space-y-2 text-sm">
              {Object.entries(m.xgboost_top_features[hz] ?? {}).slice(0, 8).map(([k, v]) => {
                const max = Math.max(...Object.values(m.xgboost_top_features[hz]));
                return (
                  <li key={k}>
                    <div className="flex justify-between"><span className="font-mono text-slate-300">{k}</span><span className="tabular-nums text-slate-400">{(v * 100).toFixed(1)}%</span></div>
                    <div className="mt-1 h-1.5 rounded bg-ink-700"><div className="h-1.5 rounded bg-amber-500" style={{ width: `${(v / max) * 100}%` }} /></div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </Section>
    </>
  );
}
