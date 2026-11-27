"""Central configuration: paths, split dates, feature lists, horizons."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
PROCESSED = ROOT / "data" / "processed"
MODELS = ROOT / "models"
RESULTS = ROOT / "results"
FIGURES = RESULTS / "figures"
WEB_DATA = ROOT / "web" / "frontend" / "public" / "data"

SLDC_FILE = RAW / "sldc_load_5min.csv"
WEATHER_FILE = RAW / "openmeteo_delhi_hourly.csv"
HOURLY_FILE = PROCESSED / "brpl_hourly.csv"

TARGET = "load_mw"
TZ_NOTE = "All timestamps are Indian Standard Time (UTC+05:30, no daylight saving)."

# Chronological split fractions (by forecast origin).
TRAIN_FRAC, VAL_FRAC = 0.70, 0.15

# The model forecasts the next 24 hours from each origin; we report 1, 6, 24 h ahead.
MAX_H = 24
REPORT_HORIZONS = [1, 6, 24]

WEATHER_COLS = ["temp_c", "rh_pct", "precip_mm", "wind_kmh", "radiation_wm2", "cloud_pct"]
CALENDAR_COLS = ["hour_sin", "hour_cos", "dow_sin", "dow_cos", "doy_sin", "doy_cos", "is_weekend", "is_holiday"]
DERIVED_COLS = ["cdh", "hdh"]
# Per-timestep inputs to the LSTM (all known at or before the forecast origin).
SEQ_FEATURES = [TARGET] + WEATHER_COLS + DERIVED_COLS + CALENDAR_COLS

SEED = 42

for p in (PROCESSED, MODELS, RESULTS, FIGURES, WEB_DATA):
    p.mkdir(parents=True, exist_ok=True)


def clean_json(o):
    """Replace NaN/inf with None so browsers can parse the JSON."""
    import math
    if isinstance(o, float):
        return None if (math.isnan(o) or math.isinf(o)) else o
    if isinstance(o, dict):
        return {k: clean_json(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean_json(v) for v in o]
    return o
