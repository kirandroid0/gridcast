"use client";
import { useEffect, useState } from "react";

export type Metric = { MAE: number; RMSE: number; MAPE: number; R2: number; n: number };
export type ModelKey =
  | "persistence"
  | "seasonal_naive_daily"
  | "seasonal_naive_weekly"
  | "linear_regression"
  | "xgboost"
  | "lstm";

export type Metrics = {
  split: {
    val_start: string;
    test_start: string;
    test_end: string;
    n_train_sequences: number;
    n_val_sequences: number;
    n_test_sequences: number;
  };
  lstm_config: Record<string, number | string>;
  horizons: Record<string, Record<ModelKey, { all: Metric; peak: Metric; off_peak: Metric }> & { peak_threshold_mw: number }>;
  lstm_mae_by_horizon: number[];
  persistence_mae_by_horizon: number[];
  xgboost_top_features: Record<string, Record<string, number>>;
  model_names: Record<ModelKey, string>;
};

export type HistoryRow = { t: string; load: number; temp: number | null; rh: number | null; rain: number | null; imp: number };
export type TestPredRow = {
  t: string;
  actual: number;
  lstm: number;
  xgboost: number;
  linear_regression: number;
  persistence: number;
  seasonal_naive_daily: number;
};
export type Forecast = {
  origin: string;
  note: string;
  window_has_missing: boolean;
  forecast: { t: string; load: number }[];
  peak: { t: string; load: number };
  expected_mae_by_horizon: number[];
  latest_weather: { t: string; temp: number | null; rh: number | null; rain: number | null; wind: number | null };
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Eda = any;

const cache = new Map<string, Promise<unknown>>();

export function useJson<T>(name: string): { data: T | null; error: string | null; loading: boolean } {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null,
    error: null,
    loading: true,
  });
  useEffect(() => {
    let alive = true;
    if (!cache.has(name)) {
      cache.set(
        name,
        fetch(`/data/${name}.json`).then((r) => {
          if (!r.ok) throw new Error(`Could not load ${name}.json (HTTP ${r.status})`);
          return r.json();
        }),
      );
    }
    (cache.get(name) as Promise<T>)
      .then((d) => alive && setState({ data: d, error: null, loading: false }))
      .catch((e: Error) => {
        cache.delete(name);
        if (alive) setState({ data: null, error: e.message, loading: false });
      });
    return () => {
      alive = false;
    };
  }, [name]);
  return state;
}

export const fmt = (v: number | null | undefined, d = 0) =>
  v === null || v === undefined || Number.isNaN(v) ? "—" : v.toLocaleString("en-IN", { maximumFractionDigits: d, minimumFractionDigits: d });

export const fmtTime = (t: string) => {
  const d = new Date(t);
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
};
export const fmtDate = (t: string) => new Date(t).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
export const fmtShort = (t: string) => {
  const d = new Date(t);
  return `${d.getDate()} ${d.toLocaleString("en-IN", { month: "short" })} ${String(d.getHours()).padStart(2, "0")}:00`;
};

export const MODEL_COLORS: Record<ModelKey | "actual", string> = {
  actual: "#e2e8f0",
  lstm: "#38bdf8",
  xgboost: "#f59e0b",
  linear_regression: "#a78bfa",
  persistence: "#64748b",
  seasonal_naive_daily: "#34d399",
  seasonal_naive_weekly: "#f472b6",
};

export const MODEL_ORDER: ModelKey[] = [
  "persistence",
  "seasonal_naive_daily",
  "seasonal_naive_weekly",
  "linear_regression",
  "xgboost",
  "lstm",
];

export const SITE = {
  repo: "https://github.com/kirandroid0/gridcast",
};
