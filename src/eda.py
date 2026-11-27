"""
Exploratory data analysis: writes results/figures/eda_*.png, results/eda_summary.json and the
website copy web/frontend/public/data/eda.json.

    python src/eda.py
"""
import json

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns

from config import FIGURES, RESULTS, TARGET, WEB_DATA, clean_json


def dump(o, f, **k):
    json.dump(clean_json(o), f, **k)
from feature_engineering import build_frame

DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
SEASON = {12: "Winter", 1: "Winter", 2: "Winter", 3: "Spring", 4: "Summer", 5: "Summer", 6: "Summer",
          7: "Monsoon", 8: "Monsoon", 9: "Monsoon", 10: "Post-monsoon", 11: "Post-monsoon"}


def save(fig, name):
    fig.tight_layout(); fig.savefig(FIGURES / f"eda_{name}.png", dpi=120); plt.close(fig)


def main():
    full = build_frame()
    df = full.dropna(subset=[TARGET]).copy()
    df["season"] = df["month"].map(SEASON)
    y = df[TARGET]
    q = json.load(open(RESULTS / "data_quality.json"))

    # 1 overall
    daily = y.resample("D").agg(["mean", "max", "min"])
    fig, ax = plt.subplots(figsize=(13, 4))
    ax.plot(y.index, y, lw=0.3, alpha=0.5, label="hourly")
    ax.plot(daily.index, daily["mean"], lw=1.4, label="daily mean")
    ax.set_ylabel("MW"); ax.set_title("BRPL hourly load"); ax.legend(); save(fig, "01_overall")

    # 2 hourly profile, 3 weekly
    hourly = df.groupby("hour")[TARGET].agg(["mean", "std"])
    hour_season = df.pivot_table(index="hour", columns="season", values=TARGET, aggfunc="mean")
    fig, ax = plt.subplots(figsize=(9, 4)); hour_season.plot(ax=ax)
    ax.set_title("Average hourly profile by season"); ax.set_ylabel("MW"); save(fig, "02_hourly_profile")
    weekly = df.groupby("dow")[TARGET].mean()
    heat = df.pivot_table(index="dow", columns="hour", values=TARGET, aggfunc="mean")
    fig, ax = plt.subplots(figsize=(12, 3.6)); sns.heatmap(heat, cmap="viridis", ax=ax, yticklabels=DOW)
    ax.set_title("Mean load (MW) by weekday and hour"); save(fig, "03_weekly_heatmap")

    # 4 monthly
    monthly = df.groupby("month")[TARGET].agg(["mean", "max"])
    fig, ax = plt.subplots(figsize=(9, 4)); monthly.plot(kind="bar", ax=ax)
    ax.set_xticklabels([MONTHS[m - 1] for m in monthly.index], rotation=0); ax.set_title("Monthly mean and peak"); save(fig, "04_monthly")

    # 5/6 temp & humidity scatter
    smp = df.sample(min(3000, len(df)), random_state=0)
    for col, name in [("temp_c", "05_temperature"), ("rh_pct", "06_humidity")]:
        fig, ax = plt.subplots(figsize=(6, 4.5))
        sc = ax.scatter(smp[col], smp[TARGET], s=4, c=smp["hour"], cmap="twilight", alpha=0.6)
        fig.colorbar(sc, label="hour"); ax.set_xlabel(col); ax.set_ylabel("MW"); ax.set_title(f"Load vs {col}"); save(fig, name)

    # 7 distribution
    fig, ax = plt.subplots(figsize=(7, 4)); ax.hist(y, bins=60); ax.set_xlabel("MW"); ax.set_title("Load distribution"); save(fig, "07_distribution")

    # 8 correlation
    cols = [TARGET, "temp_c", "rh_pct", "precip_mm", "wind_kmh", "radiation_wm2", "cloud_pct", "cdh", "hdh", "is_weekend", "is_holiday"]
    corr = df[cols].corr()
    fig, ax = plt.subplots(figsize=(8, 6.5)); sns.heatmap(corr, annot=True, fmt=".2f", cmap="coolwarm", center=0, ax=ax)
    ax.set_title("Correlation matrix"); save(fig, "08_correlation")

    # 9 missing data by month
    miss = full[TARGET].isna().groupby(full.index.to_period("M")).mean() * 100
    imp = full["imputed"].fillna(0).gt(0).groupby(full.index.to_period("M")).mean() * 100
    fig, ax = plt.subplots(figsize=(11, 3.6))
    pd.DataFrame({"missing %": miss, "imputed %": imp}).plot(kind="bar", ax=ax); ax.set_title("Missing / imputed hours by month"); save(fig, "09_missing")

    # 10 peak demand
    dpk = df.groupby(df.index.date)[TARGET].idxmax()
    peak_hours = pd.Series([t.hour for t in dpk]).value_counts().sort_index()
    top = y.nlargest(10)
    fig, ax = plt.subplots(figsize=(8, 4)); peak_hours.reindex(range(24), fill_value=0).plot(kind="bar", ax=ax)
    ax.set_title("Hour at which the daily peak occurs"); ax.set_xlabel("hour"); save(fig, "10_peak_hour")

    # temperature bins (for a clean web chart)
    bins = pd.cut(df["temp_c"], np.arange(np.floor(df["temp_c"].min()), np.ceil(df["temp_c"].max()) + 2, 2))
    tbin = df.groupby(bins, observed=True)[TARGET].agg(["mean", "count"])

    hist_counts, edges = np.histogram(y, bins=40)
    eda = {
        "quality": q,
        "summary": {
            "start": str(df.index.min()), "end": str(df.index.max()), "hours": int(len(df)),
            "mean_mw": float(y.mean()), "median_mw": float(y.median()), "min_mw": float(y.min()), "max_mw": float(y.max()),
            "max_time": str(y.idxmax()), "min_time": str(y.idxmin()),
            "corr_temp": float(corr.loc[TARGET, "temp_c"]), "corr_rh": float(corr.loc[TARGET, "rh_pct"]),
            "corr_cdh": float(corr.loc[TARGET, "cdh"]),
            "weekend_mean": float(y[df["is_weekend"] == 1].mean()), "weekday_mean": float(y[df["is_weekend"] == 0].mean()),
            "holiday_mean": float(y[df["is_holiday"] == 1].mean()) if df["is_holiday"].sum() else None,
            "holiday_days": int(df.loc[df["is_holiday"] == 1].index.normalize().nunique()),
        },
        "hourly_profile": [{"hour": int(h), **{s: round(float(v), 1) for s, v in row.items() if pd.notna(v)}}
                           for h, row in hour_season.iterrows()],
        "hourly_overall": [{"hour": int(h), "mean": round(float(r["mean"]), 1), "std": round(float(r["std"]), 1)} for h, r in hourly.iterrows()],
        "weekly": [{"day": DOW[int(d)], "mean": round(float(v), 1)} for d, v in weekly.items()],
        "weekday_hour": [{"day": DOW[int(d)], "hour": int(h), "mean": round(float(heat.loc[d, h]), 1)} for d in heat.index for h in heat.columns],
        "monthly": [{"month": MONTHS[int(m) - 1], "mean": round(float(r["mean"]), 1), "max": round(float(r["max"]), 1)} for m, r in monthly.iterrows()],
        "daily": [{"date": str(d.date()), "mean": round(float(r["mean"]), 1), "max": round(float(r["max"]), 1), "min": round(float(r["min"]), 1)}
                  for d, r in daily.dropna().iterrows()],
        "temp_scatter": [{"temp": round(float(a), 1), "rh": round(float(b), 0), "load": round(float(c), 0), "hour": int(h)}
                         for a, b, c, h in zip(smp["temp_c"], smp["rh_pct"], smp[TARGET], smp["hour"])][:1500],
        "temp_bins": [{"temp": f"{iv.left:.0f}–{iv.right:.0f}", "mid": float(iv.mid), "mean": round(float(r["mean"]), 1), "count": int(r["count"])}
                      for iv, r in tbin.iterrows()],
        "distribution": [{"bin": round(float((edges[i] + edges[i + 1]) / 2), 0), "count": int(c)} for i, c in enumerate(hist_counts)],
        "correlation": {"cols": cols, "matrix": [[round(float(v), 3) for v in row] for row in corr.values]},
        "missing_by_month": [{"month": str(p), "missing": round(float(m), 2), "imputed": round(float(imp[p]), 2)} for p, m in miss.items()],
        "peak_hour_counts": [{"hour": int(h), "days": int(peak_hours.get(h, 0))} for h in range(24)],
        "top_peaks": [{"t": str(t), "load": round(float(v), 1)} for t, v in top.items()],
        "season_mean": {s: round(float(v), 1) for s, v in df.groupby("season")[TARGET].mean().items()},
    }
    dump(eda, open(RESULTS / "eda_summary.json", "w"), indent=2)
    dump(eda, open(WEB_DATA / "eda.json", "w"))
    print(json.dumps(eda["summary"], indent=2))


if __name__ == "__main__":
    main()
