"use client";
import { ArrowDown, ArrowRight } from "lucide-react";
import { ErrorBox, Loading, PageHeader, Section } from "@/components/ui";
import { fmt, fmtDate, Metrics, useJson } from "@/lib/data";

const STEPS = [
  ["Data collection", "SLDC 5-min load + Open-Meteo hourly weather"],
  ["Data cleaning", "Fault removal, hourly aggregation, gap flags"],
  ["Feature engineering", "Calendar, holidays, degree-hours, lags"],
  ["Sequence generation", "Sliding windows of L past hours → next 24 h"],
  ["LSTM training", "Chronological split, early stopping"],
  ["Evaluation", "MAE, RMSE, MAPE, R² vs 5 baselines"],
  ["Forecasting", "24-hour forecast from the latest window"],
];

type Exp = { lookback: number; u1: number; u2: number; dropout: number; lr: number; batch: number; stage: string; val_mae_mw_mean: number; val_mae_mw_h1: number; val_mae_mw_h24: number; best_epoch: number; epochs_run: number };

export default function Methodology() {
  const m = useJson<Metrics>("metrics");
  const x = useJson<Exp[]>("lstm_experiments");
  const cfg = m.data?.lstm_config as Record<string, number> | undefined;

  return (
    <>
      <PageHeader kicker="Methodology" title="From raw telemetry to a 24-hour forecast">
        Every step is a script in <code className="font-mono text-volt-300">src/</code> and can be re-run end to end.
      </PageHeader>

      <Section title="Pipeline">
        <ol className="flex flex-col items-stretch gap-2 lg:flex-row lg:items-center">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="flex flex-col items-center gap-2 lg:flex-1 lg:flex-row">
              <div className="card w-full p-4 text-center lg:min-h-[120px]">
                <p className="text-xs text-volt-400">Step {i + 1}</p>
                <p className="mt-1 font-medium text-white">{t}</p>
                <p className="mt-1 text-xs text-slate-400">{d}</p>
              </div>
              {i < STEPS.length - 1 && (
                <>
                  <ArrowDown className="h-4 w-4 shrink-0 text-slate-500 lg:hidden" aria-hidden />
                  <ArrowRight className="hidden h-4 w-4 shrink-0 text-slate-500 lg:block" aria-hidden />
                </>
              )}
            </li>
          ))}
        </ol>
      </Section>

      <Section title="LSTM architecture" intro="A two-layer stacked LSTM that reads a window of past hours and outputs all 24 future hours at once (direct multi-horizon forecasting).">
        <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          <div className="flex flex-col items-center gap-1.5">
            {[
              ["Input", `${cfg?.lookback ?? "L"} hours × 17 features`, "bg-ink-700"],
              ["LSTM", `${cfg?.u1 ?? 64} units, returns sequence`, "bg-sky-900/60"],
              ["Dropout", `rate ${cfg?.dropout ?? 0.2}`, "bg-ink-800"],
              ["LSTM", `${cfg?.u2 ?? 32} units`, "bg-sky-900/60"],
              ["Dropout", `rate ${cfg?.dropout ?? 0.2}`, "bg-ink-800"],
              ["Dense", "64 units, ReLU", "bg-indigo-900/50"],
              ["Output", "24 values: load at t+1 … t+24 (MW)", "bg-emerald-900/50"],
            ].map(([a, b, c], i, arr) => (
              <div key={i} className="flex w-full max-w-sm flex-col items-center">
                <div className={`w-full rounded-lg border border-ink-600 px-4 py-3 text-center ${c}`}>
                  <p className="font-medium text-white">{a}</p>
                  <p className="text-xs text-slate-300">{b}</p>
                </div>
                {i < arr.length - 1 && <ArrowDown className="my-0.5 h-4 w-4 text-slate-500" aria-hidden />}
              </div>
            ))}
            {!cfg && !m.loading && <p className="mt-2 text-xs text-slate-500">Final configuration loads from evaluation results.</p>}
          </div>
          <div className="prose-body">
            <p>
              <strong>Inputs (per hour in the window):</strong> BRPL load, temperature, humidity, rain, wind, solar radiation, cloud cover,
              cooling and heating degree-hours, sine/cosine of hour, weekday and day-of-year, weekend flag and holiday flag — 17
              features, each standardised using training-period statistics only.
            </p>
            <p>
              <strong>Output:</strong> the next 24 hourly loads. We report the 1-, 6- and 24-hour-ahead values, but the dashboard shows the
              whole 24-hour curve.
            </p>
            <p>
              <strong>Why an LSTM?</strong> Its gated memory lets it combine the very recent trend (the last few hours) with longer
              daily and weekly cycles without hand-crafting every lag.
            </p>
            <p>
              <strong>No future leakage:</strong> the model only sees weather that had already been observed by the forecast time. In real
              use, adding a weather <em>forecast</em> for the target hours would likely help the 24-hour horizon; that is a proposed
              extension, not something tested here.
            </p>
          </div>
        </div>
      </Section>

      <Section title="Training & model selection">
        {m.loading ? (
          <Loading />
        ) : m.error ? (
          <ErrorBox message={m.error} />
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            <div className="card">
              <p className="label">Train</p>
              <p className="mt-2 text-white">until {fmtDate(m.data!.split.val_start)}</p>
              <p className="text-sm text-slate-400">{fmt(m.data!.split.n_train_sequences)} windows</p>
            </div>
            <div className="card">
              <p className="label">Validation</p>
              <p className="mt-2 text-white">
                {fmtDate(m.data!.split.val_start)} – {fmtDate(m.data!.split.test_start)}
              </p>
              <p className="text-sm text-slate-400">{fmt(m.data!.split.n_val_sequences)} windows · model selection, early stopping</p>
            </div>
            <div className="card">
              <p className="label">Test (held out)</p>
              <p className="mt-2 text-white">
                {fmtDate(m.data!.split.test_start)} – {fmtDate(m.data!.split.test_end)}
              </p>
              <p className="text-sm text-slate-400">{fmt(m.data!.split.n_test_sequences)} windows · scored once, at the end</p>
            </div>
          </div>
        )}
        <ul className="prose-body mt-5">
          <li>Split is strictly chronological (70 / 15 / 15 %). Windows whose 24-hour target crosses a split boundary are dropped.</li>
          <li>Loss: mean squared error on standardised load. Optimiser: Adam. Early stopping (patience 6) restores the best validation epoch; learning rate halves after 3 epochs without improvement.</li>
          <li>Training windows are shuffled <em>within</em> the training period only — the train/validation/test periods themselves are never mixed.</li>
          <li>Search: lookback of 24, 48 and 168 hours with the 64→32 architecture, then three variants (larger, smaller, more dropout) at the best lookback. Selection by mean validation MAE in MW.</li>
        </ul>
        {x.data && (
          <div className="card mt-5 overflow-x-auto p-0">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-ink-700 text-left text-slate-400">
                  {["Stage", "Lookback (h)", "LSTM units", "Dropout", "LR", "Best epoch", "Val MAE mean", "Val MAE 1 h", "Val MAE 24 h"].map((h) => (
                    <th key={h} className="px-3 py-2.5 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {x.data.map((r, i) => {
                  const best = Math.min(...x.data!.map((z) => z.val_mae_mw_mean)) === r.val_mae_mw_mean;
                  return (
                    <tr key={i} className={`border-b border-ink-800 tabular-nums ${best ? "bg-sky-950/30 text-volt-300" : ""}`}>
                      <td className="px-3 py-2">{r.stage}{best ? " ✓ selected" : ""}</td>
                      <td className="px-3 py-2">{r.lookback}</td>
                      <td className="px-3 py-2">{r.u1}→{r.u2}</td>
                      <td className="px-3 py-2">{r.dropout}</td>
                      <td className="px-3 py-2">{r.lr}</td>
                      <td className="px-3 py-2">{r.best_epoch} / {r.epochs_run}</td>
                      <td className="px-3 py-2">{fmt(r.val_mae_mw_mean, 1)} MW</td>
                      <td className="px-3 py-2">{fmt(r.val_mae_mw_h1, 1)}</td>
                      <td className="px-3 py-2">{fmt(r.val_mae_mw_h24, 1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Baselines and evaluation">
        <div className="grid gap-4 md:grid-cols-2">
          <ul className="prose-body">
            <li><strong>Persistence:</strong> the load right now is the forecast for every future hour.</li>
            <li><strong>Seasonal naive (24 h / 168 h):</strong> same hour yesterday / same hour last week.</li>
            <li><strong>Linear regression</strong> and <strong>XGBoost:</strong> one model per horizon on lagged load, rolling statistics, current weather and target-hour calendar features.</li>
          </ul>
          <ul className="prose-body">
            <li><strong>MAE</strong> — average miss in MW; directly relates to the volume of energy over/under-procured.</li>
            <li><strong>RMSE</strong> — penalises large misses more; large misses are the costly ones for a utility.</li>
            <li><strong>MAPE</strong> — average miss as a % of actual load (BRPL load never approaches zero, so it is well defined).</li>
            <li><strong>R²</strong> — share of load variance explained by the forecast.</li>
          </ul>
        </div>
        <p className="mt-2 text-sm text-slate-400">
          All models are scored on exactly the same test hours, and only on hours with genuinely observed (not imputed) load.
        </p>
      </Section>
    </>
  );
}
