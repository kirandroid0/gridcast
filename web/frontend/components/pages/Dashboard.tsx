"use client";
import { CloudRain, Droplets, Gauge, Thermometer, TrendingUp, Wind } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartCard, ErrorBox, gridProps, Loading, Notice, PageHeader, Section, Stat, tooltipStyle } from "@/components/ui";
import { fmt, fmtShort, fmtTime, Forecast, HistoryRow, Metrics, MODEL_COLORS, ModelKey, TestPredRow, useJson } from "@/lib/data";

type TP = Record<string, TestPredRow[]>;
const PRED_MODELS = ["lstm", "xgboost", "linear_regression", "seasonal_naive_daily", "persistence"] as const;
const LABEL: Record<string, string> = {
  lstm: "LSTM",
  xgboost: "XGBoost",
  linear_regression: "Linear regression",
  seasonal_naive_daily: "Seasonal naive (24 h)",
  persistence: "Persistence",
};

function Toggle<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="mr-1 text-xs text-slate-400">{label}</span>
      {options.map((o) => (
        <button
          key={String(o.v)}
          onClick={() => onChange(o.v)}
          aria-pressed={value === o.v}
          className={`rounded-md px-2.5 py-1 text-xs transition ${value === o.v ? "bg-volt-500 text-white" : "bg-ink-700 text-slate-300 hover:bg-ink-600"}`}
        >
          {o.l}
        </button>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const f = useJson<Forecast>("forecast");
  const h = useJson<HistoryRow[]>("history");
  const tp = useJson<TP>("test_predictions");
  const m = useJson<Metrics>("metrics");

  return (
    <>
      <PageHeader kicker="Forecasting dashboard" title="Demand forecast explorer">
        Explore historical BRPL load, the held-out test forecasts, and a 24-hour forecast issued from the most recent data in the
        dataset.
      </PageHeader>
      <div className="mx-auto max-w-6xl px-5 pt-8">
        <Notice tone="warn">
          <strong>Demonstration, not live data.</strong> This dashboard uses a fixed historical download of Delhi SLDC data.
          {f.data && (
            <>
              {" "}
              The latest available observation is <strong>{fmtTime(f.data.origin)} IST</strong>; the &ldquo;next 24 hours&rdquo; forecast
              starts from that point, not from today.
            </>
          )}
        </Notice>
      </div>

      <Section title="24-hour forecast from the latest observation">
        {f.loading || h.loading ? <Loading what="forecast" /> : f.error || h.error ? <ErrorBox message={(f.error || h.error)!} /> : <NextDay f={f.data!} hist={h.data!} />}
      </Section>

      <Section title="Actual vs predicted on the test period" intro="Forecasts made on hours the models never saw during training. Pick a horizon and models to compare; hover to inspect values.">
        {tp.loading ? <Loading what="test predictions" /> : tp.error ? <ErrorBox message={tp.error} /> : <TestExplorer tp={tp.data!} m={m.data} />}
      </Section>

      <Section title="Historical load and weather">
        {h.loading ? <Loading what="history" /> : h.error ? <ErrorBox message={h.error} /> : <HistoryExplorer hist={h.data!} />}
      </Section>
    </>
  );
}

function NextDay({ f, hist }: { f: Forecast; hist: HistoryRow[] }) {
  const data = useMemo(() => {
    const past = hist.slice(-48).map((r) => ({ t: r.t, actual: r.load }));
    const fut = f.forecast.map((p, i) => {
      const e = f.expected_mae_by_horizon[i] ?? 0;
      return { t: p.t, forecast: p.load, band: [p.load - e, p.load + e] as [number, number] };
    });
    // join the two series at the origin so the lines connect
    const last = past[past.length - 1];
    return [...past.slice(0, -1), { ...last, forecast: last.actual }, ...fut];
  }, [f, hist]);
  const w = f.latest_weather;
  return (
    <div className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Forecast peak (next 24 h)" value={fmt(f.peak.load)} unit="MW" sub={`at ${fmtTime(f.peak.t)}`} />
        <Stat label="Last observed load" value={fmt(hist[hist.length - 1].load)} unit="MW" sub={fmtTime(hist[hist.length - 1].t)} />
        <div className="card sm:col-span-2">
          <p className="label">Latest weather observation · {fmtTime(w.t)}</p>
          <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <span className="flex items-center gap-1.5"><Thermometer className="h-4 w-4 text-orange-400" />{fmt(w.temp, 1)} °C</span>
            <span className="flex items-center gap-1.5"><Droplets className="h-4 w-4 text-sky-400" />{fmt(w.rh)} %</span>
            <span className="flex items-center gap-1.5"><CloudRain className="h-4 w-4 text-indigo-300" />{fmt(w.rain, 1)} mm</span>
            <span className="flex items-center gap-1.5"><Wind className="h-4 w-4 text-slate-300" />{fmt(w.wind, 1)} km/h</span>
          </div>
        </div>
      </div>
      <ChartCard
        title="Last 48 hours observed → next 24 hours forecast (LSTM)"
        caption="Shaded band = ± the LSTM's average test error (MAE) at each horizon — a rough guide to uncertainty, not a statistical interval."
        height={360}
      >
        <ResponsiveContainer>
          <ComposedChart data={data}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="t" tickFormatter={fmtShort} minTickGap={60} />
            <YAxis unit=" MW" width={70} domain={["auto", "auto"]} />
            <Tooltip
              {...tooltipStyle}
              labelFormatter={(t) => fmtTime(String(t))}
              formatter={(v: number | number[], n: string) => (Array.isArray(v) ? [`${fmt(v[0])}–${fmt(v[1])} MW`, "± MAE band"] : [`${fmt(v)} MW`, n])}
            />
            <Legend />
            <ReferenceLine x={f.origin} stroke="#94a3b8" strokeDasharray="4 4" label={{ value: "forecast origin", fill: "#94a3b8", fontSize: 11, position: "insideTopLeft" }} />
            <Area isAnimationActive={false} dataKey="band" name="± MAE band" fill="#38bdf8" fillOpacity={0.12} stroke="none" />
            <Line isAnimationActive={false} dataKey="actual" name="Observed" stroke={MODEL_COLORS.actual} dot={false} strokeWidth={1.8} />
            <Line isAnimationActive={false} dataKey="forecast" name="LSTM forecast" stroke={MODEL_COLORS.lstm} dot={false} strokeWidth={2} strokeDasharray="6 3" />
          </ComposedChart>
        </ResponsiveContainer>
      </ChartCard>
      <details className="card">
        <summary className="cursor-pointer text-sm text-slate-300">Show the 24 forecast values</summary>
        <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm tabular-nums sm:grid-cols-3 lg:grid-cols-4">
          {f.forecast.map((p, i) => (
            <div key={p.t} className="flex justify-between border-b border-ink-800 py-1">
              <span className="text-slate-400">+{i + 1} h · {fmtShort(p.t)}</span>
              <span className="text-white">{fmt(p.load)} MW</span>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

function TestExplorer({ tp, m }: { tp: TP; m: Metrics | null }) {
  const [hz, setHz] = useState("1");
  const [days, setDays] = useState(7);
  const [models, setModels] = useState<string[]>(["lstm", "xgboost"]);
  const rows = tp[hz] ?? [];
  const [end, setEnd] = useState(1.0);
  const view = useMemo(() => {
    const n = days * 24;
    const stop = Math.max(n, Math.round(rows.length * end));
    return rows.slice(Math.max(0, stop - n), stop);
  }, [rows, days, end]);
  const stats = useMemo(() => {
    const out: Record<string, number> = {};
    for (const k of models) {
      const errs = view.map((r) => Math.abs((r as unknown as Record<string, number>)[k] - r.actual));
      out[k] = errs.reduce((a, b) => a + b, 0) / Math.max(errs.length, 1);
    }
    return out;
  }, [view, models]);
  const peak = view.reduce((a, r) => (r.actual > (a?.actual ?? -1) ? r : a), view[0]);

  return (
    <div className="grid gap-4">
      <div className="card flex flex-col gap-3">
        <Toggle label="Horizon" value={hz} onChange={setHz} options={Object.keys(tp).map((k) => ({ v: k, l: `${k} h ahead` }))} />
        <Toggle label="Window" value={days} onChange={setDays} options={[{ v: 3, l: "3 days" }, { v: 7, l: "7 days" }, { v: 14, l: "14 days" }, { v: 30, l: "30 days" }]} />
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Models">
          <span className="mr-1 text-xs text-slate-400">Models</span>
          {PRED_MODELS.map((k) => (
            <button
              key={k}
              aria-pressed={models.includes(k)}
              onClick={() => setModels(models.includes(k) ? models.filter((x) => x !== k) : [...models, k])}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs ${models.includes(k) ? "bg-ink-600 text-white" : "bg-ink-800 text-slate-500"}`}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: MODEL_COLORS[k] }} />
              {LABEL[k]}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-3 text-xs text-slate-400">
          Position in test period
          <input type="range" min={0} max={1} step={0.01} value={end} onChange={(e) => setEnd(Number(e.target.value))} className="flex-1 accent-sky-500" />
        </label>
      </div>
      <ChartCard
        title={`Actual vs ${hz}-hour-ahead forecasts`}
        caption={view.length ? `${fmtTime(view[0].t)} – ${fmtTime(view[view.length - 1].t)} IST · timestamps are the target hour being forecast` : ""}
        height={380}
      >
        <ResponsiveContainer>
          <LineChart data={view}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="t" tickFormatter={fmtShort} minTickGap={60} />
            <YAxis unit=" MW" width={70} domain={["auto", "auto"]} />
            <Tooltip {...tooltipStyle} labelFormatter={(t) => fmtTime(String(t))} formatter={(v: number, n: string) => [`${fmt(v)} MW`, n]} />
            <Legend />
            <Line isAnimationActive={false} dataKey="actual" name="Actual" stroke={MODEL_COLORS.actual} dot={false} strokeWidth={2} />
            {models.map((k) => (
              <Line isAnimationActive={false} key={k} dataKey={k} name={LABEL[k]} stroke={MODEL_COLORS[k as keyof typeof MODEL_COLORS]} dot={false} strokeWidth={1.4} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {peak && <Stat label="Peak in this window" value={fmt(peak.actual)} unit="MW" sub={fmtTime(peak.t)} />}
        {models.map((k) => (
          <Stat key={k} label={`${LABEL[k]} MAE (this window)`} value={fmt(stats[k], 1)} unit="MW" sub={m ? `whole test set: ${fmt(m.horizons[hz][k as ModelKey].all.MAE, 1)} MW` : undefined} />
        ))}
      </div>
    </div>
  );
}

function HistoryExplorer({ hist }: { hist: HistoryRow[] }) {
  const [days, setDays] = useState<number>(30);
  const data = useMemo(() => {
    const rows = days === 0 ? hist : hist.slice(-days * 24);
    if (rows.length <= 24 * 92) return rows;
    // aggregate to daily means for long ranges so the chart stays responsive
    const by = new Map<string, { t: string; load: number[]; temp: number[]; rh: number[] }>();
    for (const r of rows) {
      const d = r.t.slice(0, 10);
      if (!by.has(d)) by.set(d, { t: `${d}T00:00`, load: [], temp: [], rh: [] });
      const b = by.get(d)!;
      b.load.push(r.load);
      if (r.temp !== null) b.temp.push(r.temp);
      if (r.rh !== null) b.rh.push(r.rh);
    }
    const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
    return [...by.values()].map((b) => ({ t: b.t, load: avg(b.load), temp: avg(b.temp), rh: avg(b.rh) }));
  }, [hist, days]);
  const daily = days === 0 || days > 92;
  return (
    <div className="grid gap-4">
      <div className="card">
        <Toggle label="Range" value={days} onChange={setDays} options={[{ v: 7, l: "7 days" }, { v: 30, l: "30 days" }, { v: 90, l: "90 days" }, { v: 365, l: "1 year" }, { v: 0, l: "All" }]} />
        <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
          <Gauge className="h-3.5 w-3.5" /> {daily ? "Daily means shown for long ranges." : "Hourly values."} All values are historical observations.
        </p>
      </div>
      <ChartCard title="BRPL load" caption={daily ? "Daily mean load (MW)" : "Hourly load (MW)"} height={300}>
        <ResponsiveContainer>
          <LineChart data={data} syncId="hist">
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="t" tickFormatter={(t) => (daily ? new Date(t).toLocaleDateString("en-IN", { month: "short", year: "2-digit" }) : fmtShort(t))} minTickGap={60} />
            <YAxis unit=" MW" width={70} domain={["auto", "auto"]} />
            <Tooltip {...tooltipStyle} labelFormatter={(t) => fmtTime(String(t))} formatter={(v: number) => `${fmt(v)} MW`} />
            <Line isAnimationActive={false} dataKey="load" name="Load" stroke="#38bdf8" dot={false} strokeWidth={1.4} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard title="Temperature and humidity" caption="Open-Meteo hourly reanalysis for BRPL's service area" height={240}>
        <ResponsiveContainer>
          <LineChart data={data} syncId="hist">
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="t" tickFormatter={(t) => (daily ? new Date(t).toLocaleDateString("en-IN", { month: "short", year: "2-digit" }) : fmtShort(t))} minTickGap={60} />
            <YAxis yAxisId="t" unit="°C" width={50} />
            <YAxis yAxisId="h" orientation="right" unit="%" width={45} />
            <Tooltip {...tooltipStyle} labelFormatter={(t) => fmtTime(String(t))} formatter={(v: number, n: string) => [fmt(v, 1), n]} />
            <Legend />
            <Line isAnimationActive={false} yAxisId="t" dataKey="temp" name="Temperature (°C)" stroke="#f97316" dot={false} strokeWidth={1.3} />
            <Line isAnimationActive={false} yAxisId="h" dataKey="rh" name="Humidity (%)" stroke="#a78bfa" dot={false} strokeWidth={1.1} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <TrendingUp className="h-3.5 w-3.5" /> Load tracks temperature closely in summer, peaking late at night with air-conditioning; in winter it peaks around 10 am and is lowest overnight.
      </p>
    </div>
  );
}
