"""
Clean the raw SLDC 5-minute BRPL load and the Open-Meteo hourly weather, aggregate load to
hourly, and align both on an hourly IST index.

    python src/preprocessing.py

Writes data/processed/brpl_hourly.csv and results/data_quality.json.
"""
import io
import json

import numpy as np
import pandas as pd

from config import HOURLY_FILE, RESULTS, SLDC_FILE, TARGET, WEATHER_FILE


def load_sldc() -> tuple[pd.DataFrame, dict]:
    raw = pd.read_csv(SLDC_FILE, dtype=str)
    q = {"raw_rows": int(len(raw))}
    df = pd.DataFrame()
    df["ts"] = pd.to_datetime(raw["DATE"].str.strip() + " " + raw["TIMESLOT"].str.strip(),
                              format="%Y-%m-%d %H:%M", errors="coerce")
    for c in ["DELHI", "BRPL"]:
        df[c.lower()] = pd.to_numeric(raw[c], errors="coerce")
    q["unparseable_rows"] = int(df["ts"].isna().sum() + df["brpl"].isna().sum())
    df = df.dropna(subset=["ts", "brpl"])
    q["duplicate_timestamps"] = int(df["ts"].duplicated().sum())
    df = df.drop_duplicates("ts").sort_values("ts").set_index("ts")

    # Regularise to a 5-min grid so gaps become explicit NaNs.
    full = pd.date_range(df.index.min().floor("D"), df.index.max().ceil("D") - pd.Timedelta("5min"), freq="5min")
    df = df.reindex(full)
    q["expected_5min_slots"] = int(len(full))
    q["missing_5min_slots"] = int(df["brpl"].isna().sum())

    s = df["brpl"].copy()
    # 1) physically impossible readings (SCADA dropouts show as 0 / negative)
    bad_zero = s <= 0
    # 2) spikes: deviation from 1-hour centred rolling median > 20 %
    med = s.rolling(13, center=True, min_periods=5).median()
    bad_spike = (s - med).abs() > 0.20 * med
    # 3) frozen telemetry: identical value for >= 12 consecutive readings (1 hour)
    run_id = (s != s.shift()).cumsum()
    run_len = s.groupby(run_id).transform("size")
    bad_flat = (run_len >= 12) & s.notna()
    q["outliers_zero_or_negative"] = int(bad_zero.sum())
    q["outliers_spike"] = int((bad_spike & ~bad_zero).sum())
    q["outliers_frozen"] = int((bad_flat & ~bad_zero & ~bad_spike).sum())
    s[bad_zero | bad_spike | bad_flat] = np.nan
    df["brpl"] = s
    return df, q


def to_hourly(df: pd.DataFrame, q: dict) -> pd.DataFrame:
    # Hour-beginning label: 13:00 = mean MW over 13:00-13:55 (= MWh in that hour).
    g = df["brpl"].resample("1h")
    h = pd.DataFrame({TARGET: g.mean(), "n_readings": g.count()})
    h.loc[h["n_readings"] < 6, TARGET] = np.nan  # need >= 30 min of valid readings
    h["delhi_load_mw"] = df["delhi"].resample("1h").mean()
    q["hours_total"] = int(len(h))
    q["hours_missing_before_fill"] = int(h[TARGET].isna().sum())

    # Short gaps (<= 3 h): time interpolation. Longer gaps: same hour one week earlier.
    # Every filled hour is flagged and never used as a training/evaluation target.
    observed = h[TARGET].notna()
    interp = h[TARGET].interpolate("time", limit=3, limit_area="inside")
    gap_id = observed.cumsum()
    gap_len = (~observed).groupby(gap_id).transform("sum")
    short = (~observed) & (gap_len <= 3)
    h["imputed"] = 0
    h.loc[short, TARGET] = interp[short]
    h.loc[short & h[TARGET].notna(), "imputed"] = 1
    still = h[TARGET].isna()
    for _ in range(4):  # walk back up to 4 weeks if needed
        fill = h[TARGET].shift(168)
        m = h[TARGET].isna() & fill.notna()
        h.loc[m, TARGET] = fill[m]
    h.loc[still & h[TARGET].notna(), "imputed"] = 2
    q["hours_interpolated_short_gap"] = int((h["imputed"] == 1).sum())
    q["hours_filled_weekly_seasonal"] = int((h["imputed"] == 2).sum())
    q["hours_unfillable_dropped"] = int(h[TARGET].isna().sum())
    return h.drop(columns="n_readings")


def load_weather() -> pd.DataFrame:
    text = open(WEATHER_FILE, encoding="utf-8").read().splitlines()
    start = next(i for i, line in enumerate(text) if line.startswith("time"))
    w = pd.read_csv(io.StringIO("\n".join(text[start:])))
    ren = {}
    for c in w.columns:
        k = c.split(" (")[0]
        ren[c] = {
            "time": "ts", "temperature_2m": "temp_c", "relative_humidity_2m": "rh_pct",
            "dew_point_2m": "dewpoint_c", "apparent_temperature": "apparent_temp_c",
            "precipitation": "precip_mm", "wind_speed_10m": "wind_kmh",
            "shortwave_radiation": "radiation_wm2", "cloud_cover": "cloud_pct",
        }.get(k, k)
    w = w.rename(columns=ren)
    w["ts"] = pd.to_datetime(w["ts"])
    w = w.set_index("ts").sort_index()
    w = w[~w.index.duplicated()]
    return w.interpolate("time", limit=3)


def main() -> None:
    sldc, q = load_sldc()
    hourly = to_hourly(sldc, q)
    weather = load_weather()
    df = hourly.join(weather, how="inner")
    q["weather_hours_missing"] = int(df[["temp_c", "rh_pct"]].isna().any(axis=1).sum())
    df = df.dropna(subset=[TARGET, "temp_c", "rh_pct"])
    q["final_hourly_rows"] = int(len(df))
    q["start"] = str(df.index.min())
    q["end"] = str(df.index.max())
    df.index.name = "timestamp"
    df.to_csv(HOURLY_FILE)
    json.dump(q, open(RESULTS / "data_quality.json", "w"), indent=2)
    print(json.dumps(q, indent=2))


if __name__ == "__main__":
    main()
