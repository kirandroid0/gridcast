"""
Feature engineering. Every feature for a forecast issued at origin t uses only data
observed at or before t; calendar features of the *target* hour are known in advance.
"""
import numpy as np
import pandas as pd

from config import HOURLY_FILE, MAX_H, TARGET, TRAIN_FRAC, VAL_FRAC

try:
    import holidays
except ImportError:  # pragma: no cover
    holidays = None


def load_hourly() -> pd.DataFrame:
    df = pd.read_csv(HOURLY_FILE, parse_dates=["timestamp"], index_col="timestamp")
    return df.asfreq("1h")  # make the hourly grid explicit (missing rows -> NaN)


def holiday_flags(idx: pd.DatetimeIndex) -> pd.Series:
    if holidays is None:
        return pd.Series(0, index=idx)
    years = range(idx.year.min(), idx.year.max() + 1)
    cal = holidays.country_holidays("IN", subdiv="DL", years=years) if hasattr(holidays, "country_holidays") \
        else holidays.India(years=years)
    days = set(cal.keys())
    return pd.Series([int(d.date() in days) for d in idx], index=idx)


def add_calendar(df: pd.DataFrame) -> pd.DataFrame:
    idx = df.index
    df["hour"] = idx.hour
    df["dow"] = idx.dayofweek
    df["month"] = idx.month
    df["day_of_month"] = idx.day
    df["hour_sin"], df["hour_cos"] = np.sin(2 * np.pi * idx.hour / 24), np.cos(2 * np.pi * idx.hour / 24)
    df["dow_sin"], df["dow_cos"] = np.sin(2 * np.pi * idx.dayofweek / 7), np.cos(2 * np.pi * idx.dayofweek / 7)
    doy = idx.dayofyear
    df["doy_sin"], df["doy_cos"] = np.sin(2 * np.pi * doy / 365.25), np.cos(2 * np.pi * doy / 365.25)
    df["is_weekend"] = (idx.dayofweek >= 5).astype(int)
    df["is_holiday"] = holiday_flags(idx).values
    return df


def add_weather_derived(df: pd.DataFrame) -> pd.DataFrame:
    # Cooling / heating degree-hours: Delhi demand rises with AC use above ~24 C and heater use below ~18 C.
    df["cdh"] = (df["temp_c"] - 24).clip(lower=0)
    df["hdh"] = (18 - df["temp_c"]).clip(lower=0)
    return df


def build_frame() -> pd.DataFrame:
    df = load_hourly()
    df = add_calendar(df)
    df = add_weather_derived(df)
    return df


def split_bounds(df: pd.DataFrame) -> tuple[pd.Timestamp, pd.Timestamp]:
    n = len(df)
    val_start = df.index[int(n * TRAIN_FRAC)]
    test_start = df.index[int(n * (TRAIN_FRAC + VAL_FRAC))]
    return val_start, test_start


def origin_split(origins: pd.DatetimeIndex, val_start, test_start) -> np.ndarray:
    """Assign each origin to a split; drop origins whose 24-h target window crosses a boundary."""
    last_target = origins + pd.Timedelta(hours=MAX_H)
    split = np.full(len(origins), "", dtype=object)
    split[(last_target < val_start)] = "train"
    split[(origins >= val_start) & (last_target < test_start)] = "val"
    split[(origins >= test_start)] = "test"
    return split


def tabular_features(df: pd.DataFrame, h: int) -> pd.DataFrame:
    """Features for predicting load at t+h from origin t (row index = origin t)."""
    y = df[TARGET]
    X = pd.DataFrame(index=df.index)
    X["lag_0"] = y
    X["lag_1"] = y.shift(1)
    X["lag_2"] = y.shift(2)
    X["same_hour_yesterday"] = y.shift(24 - h)        # load at (t+h) - 24h, known at t
    X["same_hour_last_week"] = y.shift(168 - h)       # load at (t+h) - 168h
    X["roll_mean_24"] = y.rolling(24).mean()
    X["roll_std_24"] = y.rolling(24).std()
    X["roll_mean_168"] = y.rolling(168).mean()
    for c in ["temp_c", "rh_pct", "precip_mm", "cdh", "hdh"]:
        X[c] = df[c]                                  # observed at origin only (no future weather)
    X["temp_mean_24"] = df["temp_c"].rolling(24).mean()
    tgt = df.shift(-h)                                # calendar of the target hour (known in advance)
    for c in ["hour_sin", "hour_cos", "dow_sin", "dow_cos", "doy_sin", "doy_cos", "is_weekend", "is_holiday"]:
        X[f"tgt_{c}"] = tgt[c]
    X["cdh_x_hour_sin"] = df["cdh"] * tgt["hour_sin"]  # temperature-time interaction
    X["cdh_x_hour_cos"] = df["cdh"] * tgt["hour_cos"]
    return X
