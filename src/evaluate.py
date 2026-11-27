"""
Fit baselines, evaluate every model on the same held-out test origins, and write
results/metrics.json, results/predictions.csv, figures, and the website JSON files.

    python src/evaluate.py
"""
import json
import os
import pickle

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from tensorflow import keras
from xgboost import XGBRegressor

from config import FIGURES, MAX_H, MODELS, REPORT_HORIZONS, RESULTS, SEED, TARGET, WEB_DATA, clean_json
from feature_engineering import build_frame, tabular_features
from sequences import build_sequences, inverse_load, to_mw

def dump(o, f, **k):
    json.dump(clean_json(o), f, **k)


MODEL_NAMES = {
    "persistence": "Persistence",
    "seasonal_naive_daily": "Seasonal naive (24 h)",
    "seasonal_naive_weekly": "Seasonal naive (168 h)",
    "linear_regression": "Linear regression",
    "xgboost": "XGBoost",
    "lstm": "LSTM",
}


def metrics(y, p):
    mask = np.abs(y) > 1.0  # MAPE guard: BRPL load is never near zero, but keep the guard explicit
    return {
        "MAE": float(mean_absolute_error(y, p)),
        "RMSE": float(np.sqrt(mean_squared_error(y, p))),
        "MAPE": float(np.mean(np.abs((y[mask] - p[mask]) / y[mask])) * 100),
        "R2": float(r2_score(y, p)),
        "n": int(len(y)),
    }


def main():
    df = build_frame()
    cfg = json.load(open(MODELS / "lstm_model" / "config.json"))
    L = cfg["best"]["lookback"]
    scaler = pickle.load(open(MODELS / "scalers" / "feature_scaler.pkl", "rb"))
    model = keras.models.load_model(MODELS / "lstm_model" / "model.keras")

    d = build_sequences(df, L, scaler)
    split = pd.Series(d["split"], index=d["origins"])
    test_origins = d["origins"][d["split"] == "test"]
    te_mask = d["split"] == "test"
    lstm_all = to_mw(model.predict(d["X"][te_mask], verbose=0), d["base"][te_mask], scaler)
    lstm_df = pd.DataFrame(lstm_all, index=test_origins, columns=[f"h{h}" for h in range(1, MAX_H + 1)])
    obs = pd.DataFrame(d["target_observed"][d["split"] == "test"], index=test_origins)

    y = df[TARGET]
    rows, results, xgb_importance = [], {}, {}
    for h in REPORT_HORIZONS:
        X = tabular_features(df, h)
        target = y.shift(-h).rename("actual")
        tab = X.join(target).dropna()
        tr = tab[split.reindex(tab.index) == "train"]
        va = tab[split.reindex(tab.index) == "val"]
        te_idx = test_origins[obs[h - 1].values]          # only hours with genuinely observed actuals
        te = tab.reindex(te_idx).dropna()
        feats = [c for c in tab.columns if c != "actual"]

        lr = make_pipeline(StandardScaler(), LinearRegression()).fit(tr[feats], tr["actual"])
        xgb = XGBRegressor(n_estimators=1500, learning_rate=0.03, max_depth=6, subsample=0.8,
                           colsample_bytree=0.8, random_state=SEED, early_stopping_rounds=50, n_jobs=-1)
        xgb.fit(tr[feats], tr["actual"], eval_set=[(va[feats], va["actual"])], verbose=False)
        xgb_importance[h] = dict(sorted(zip(feats, map(float, xgb.feature_importances_)),
                                        key=lambda kv: -kv[1])[:10])

        P = pd.DataFrame(index=te.index)
        P["actual"] = te["actual"]
        P["persistence"] = y.reindex(te.index).values
        P["seasonal_naive_daily"] = y.shift(24 - h).reindex(te.index).values
        P["seasonal_naive_weekly"] = y.shift(168 - h).reindex(te.index).values
        P["linear_regression"] = lr.predict(te[feats])
        P["xgboost"] = xgb.predict(te[feats])
        P["lstm"] = lstm_df.loc[te.index, f"h{h}"].values
        P = P.dropna()
        P["horizon_h"] = h
        P["target_time"] = P.index + pd.Timedelta(hours=h)
        rows.append(P)

        peak_thr = P["actual"].quantile(0.75)
        results[h] = {}
        for m in MODEL_NAMES:
            results[h][m] = {
                "all": metrics(P["actual"].values, P[m].values),
                "peak": metrics(P.loc[P["actual"] >= peak_thr, "actual"].values, P.loc[P["actual"] >= peak_thr, m].values),
                "off_peak": metrics(P.loc[P["actual"] < peak_thr, "actual"].values, P.loc[P["actual"] < peak_thr, m].values),
            }
        results[h]["peak_threshold_mw"] = float(peak_thr)

    preds = pd.concat(rows)
    preds.index.name = "origin"
    preds.reset_index().to_csv(RESULTS / "predictions.csv", index=False)

    # LSTM error by every horizon 1..24 (observed targets only)
    act = np.stack([y.shift(-h).reindex(test_origins).values for h in range(1, MAX_H + 1)], axis=1)
    mask = obs.values & ~np.isnan(act)
    lstm_by_h = [float(np.abs(lstm_all[:, k][mask[:, k]] - act[:, k][mask[:, k]]).mean()) for k in range(MAX_H)]
    pers_by_h = [float(np.abs(y.reindex(test_origins).values[mask[:, k]] - act[:, k][mask[:, k]]).mean()) for k in range(MAX_H)]

    out = {
        "split": {
            "val_start": str(d["val_start"]), "test_start": str(d["test_start"]),
            "test_end": str(test_origins.max() + pd.Timedelta(hours=MAX_H)),
            "n_train_sequences": int((d["split"] == "train").sum()),
            "n_val_sequences": int((d["split"] == "val").sum()),
            "n_test_sequences": int((d["split"] == "test").sum()),
        },
        "lstm_config": cfg["best"],
        "horizons": {str(h): v for h, v in results.items()},
        "lstm_mae_by_horizon": lstm_by_h,
        "persistence_mae_by_horizon": pers_by_h,
        "xgboost_top_features": {str(k): v for k, v in xgb_importance.items()},
        "model_names": MODEL_NAMES,
    }
    dump(out, open(RESULTS / "metrics.json", "w"), indent=2)
    make_figures(preds, out)
    export_web(df, preds, out, model, scaler, L)
    print(json.dumps({h: {m: round(results[h][m]["all"]["MAE"], 1) for m in MODEL_NAMES} for h in results}, indent=2))


def make_figures(preds, out):
    for h in REPORT_HORIZONS:
        P = preds[preds["horizon_h"] == h].set_index("target_time").sort_index()
        win = P.iloc[-24 * 14:]
        fig, ax = plt.subplots(figsize=(13, 4))
        ax.plot(win.index, win["actual"], label="Actual", lw=1.6, color="black")
        ax.plot(win.index, win["lstm"], label="LSTM", lw=1.2)
        ax.plot(win.index, win["xgboost"], label="XGBoost", lw=1.0, alpha=0.8)
        ax.set_title(f"Actual vs predicted BRPL load, {h} h ahead (last 14 days of test set)")
        ax.set_ylabel("MW"); ax.legend(); fig.tight_layout()
        fig.savefig(FIGURES / f"actual_vs_pred_h{h}.png", dpi=120); plt.close(fig)

        err = P["lstm"] - P["actual"]
        fig, ax = plt.subplots(1, 2, figsize=(13, 3.6))
        ax[0].plot(err.index, err.values, lw=0.6); ax[0].axhline(0, color="k", lw=0.8)
        ax[0].set_title(f"LSTM error over time ({h} h ahead)"); ax[0].set_ylabel("MW")
        ax[1].hist(err.values, bins=60); ax[1].set_title("Error distribution"); ax[1].set_xlabel("MW")
        fig.tight_layout(); fig.savefig(FIGURES / f"error_h{h}.png", dpi=120); plt.close(fig)

    fig, ax = plt.subplots(figsize=(8, 4))
    ax.plot(range(1, MAX_H + 1), out["lstm_mae_by_horizon"], marker="o", label="LSTM")
    ax.plot(range(1, MAX_H + 1), out["persistence_mae_by_horizon"], marker=".", label="Persistence")
    ax.set_xlabel("Horizon (h)"); ax.set_ylabel("Test MAE (MW)"); ax.legend(); ax.set_title("Error vs forecast horizon")
    fig.tight_layout(); fig.savefig(FIGURES / "mae_by_horizon.png", dpi=120); plt.close(fig)

    hist = json.load(open(RESULTS / "training_history.json"))
    fig, ax = plt.subplots(figsize=(7, 4))
    ax.plot(hist["loss"], label="train"); ax.plot(hist["val_loss"], label="validation")
    ax.set_xlabel("Epoch"); ax.set_ylabel("MSE (scaled)"); ax.legend(); ax.set_title("LSTM training curve")
    fig.tight_layout(); fig.savefig(FIGURES / "training_loss.png", dpi=120); plt.close(fig)


def r(x, n=1):
    return None if x is None or (isinstance(x, float) and np.isnan(x)) else round(float(x), n)


def export_web(df, preds, out, model, scaler, L):
    dump(out, open(WEB_DATA / "metrics.json", "w"))
    dump(json.load(open(RESULTS / "training_history.json")), open(WEB_DATA / "training_history.json", "w"))
    dump(json.load(open(RESULTS / "lstm_experiments.json")), open(WEB_DATA / "lstm_experiments.json", "w"))

    # Test-set predictions, per horizon
    tp = {}
    for h in REPORT_HORIZONS:
        P = preds[preds["horizon_h"] == h].sort_values("target_time")
        tp[str(h)] = [
            {"t": ts.strftime("%Y-%m-%dT%H:%M"), "actual": r(a), "lstm": r(l), "xgboost": r(x),
             "linear_regression": r(lr), "persistence": r(p), "seasonal_naive_daily": r(s)}
            for ts, a, l, x, lr, p, s in zip(P["target_time"], P["actual"], P["lstm"], P["xgboost"],
                                            P["linear_regression"], P["persistence"], P["seasonal_naive_daily"])
        ]
    dump(tp, open(WEB_DATA / "test_predictions.json", "w"))

    # Full hourly history (load + weather) for the dashboard
    hist = df[[TARGET, "temp_c", "rh_pct", "precip_mm", "imputed"]].dropna(subset=[TARGET])
    dump([{"t": ts.strftime("%Y-%m-%dT%H:%M"), "load": r(v.load_mw), "temp": r(v.temp_c),
                "rh": r(v.rh_pct, 0), "rain": r(v.precip_mm), "imp": int(v.imputed)}
               for ts, v in hist.iterrows()], open(WEB_DATA / "history.json", "w"))

    # Genuine next-24-hour forecast from the last available window (demonstration).
    from config import SEQ_FEATURES
    Fs = scaler.transform(df[SEQ_FEATURES].to_numpy(dtype=np.float32))
    window = Fs[-L:]
    origin = df.index[-1]
    fc = to_mw(model.predict(window[None], verbose=0), window[-1:, 0], scaler)[0]
    last = df.iloc[-1]
    dump({
        "origin": origin.strftime("%Y-%m-%dT%H:%M"),
        "note": "Forecast issued from the last hour in the downloaded dataset; not live data.",
        "window_has_missing": bool(np.isnan(window).any()),
        "forecast": [{"t": (origin + pd.Timedelta(hours=k + 1)).strftime("%Y-%m-%dT%H:%M"), "load": r(v)}
                     for k, v in enumerate(fc)],
        "peak": {"t": (origin + pd.Timedelta(hours=int(np.argmax(fc)) + 1)).strftime("%Y-%m-%dT%H:%M"),
                 "load": r(fc.max())},
        "expected_mae_by_horizon": out["lstm_mae_by_horizon"],
        "latest_weather": {"t": origin.strftime("%Y-%m-%dT%H:%M"), "temp": r(last.temp_c),
                           "rh": r(last.rh_pct, 0), "rain": r(last.precip_mm), "wind": r(last.wind_kmh)},
    }, open(WEB_DATA / "forecast.json", "w"))


if __name__ == "__main__":
    main()
