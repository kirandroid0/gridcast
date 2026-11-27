# Data dictionary

All timestamps are **Indian Standard Time (UTC+05:30)**. India does not observe daylight saving time.

## `data/raw/sldc_load_5min.csv`

| Column | Type | Unit | Description |
|---|---|---|---|
| DATE | date | — | Calendar date (YYYY-MM-DD) of the SLDC page |
| TIMESLOT | HH:MM | — | 5-minute time slot |
| DELHI | float | MW | Total Delhi load |
| BRPL | float | MW | BSES Rajdhani Power Ltd. load (**target**) |
| BYPL | float | MW | BSES Yamuna Power Ltd. load |
| NDPL | float | MW | Tata Power-DDL (formerly NDPL) load |
| NDMC | float | MW | New Delhi Municipal Council load |
| MES | float | MW | Military Engineer Services load |

## `data/raw/openmeteo_delhi_hourly.csv`

Three metadata lines, a blank line, then hourly rows: `time`, `temperature_2m (°C)`, `relative_humidity_2m (%)`,
`dew_point_2m (°C)`, `apparent_temperature (°C)`, `precipitation (mm)`, `wind_speed_10m (km/h)`,
`shortwave_radiation (W/m²)`, `cloud_cover (%)`.

## `data/processed/brpl_hourly.csv`

| Column | Unit | Description |
|---|---|---|
| timestamp | — | Hour-beginning label: `13:00` = 13:00–13:59 |
| load_mw | MW (= MWh in the hour) | Mean of valid 5-min BRPL readings in the hour (≥ 6 required) |
| imputed | 0/1/2 | 0 = observed; 1 = linearly interpolated (gap ≤ 3 h); 2 = filled from same hour one week earlier |
| delhi_load_mw | MW | Mean total Delhi load (context only; not used as a model input) |
| temp_c | °C | 2 m air temperature |
| rh_pct | % | Relative humidity |
| dewpoint_c | °C | Dew point |
| apparent_temp_c | °C | Feels-like temperature |
| precip_mm | mm | Precipitation in the hour |
| wind_kmh | km/h | 10 m wind speed |
| radiation_wm2 | W/m² | Shortwave solar radiation |
| cloud_pct | % | Cloud cover |

## Engineered features (`src/feature_engineering.py`)

| Feature | Definition |
|---|---|
| hour_sin, hour_cos | sin/cos(2π·hour/24) |
| dow_sin, dow_cos | sin/cos(2π·weekday/7), Monday = 0 |
| doy_sin, doy_cos | sin/cos(2π·day-of-year/365.25) |
| is_weekend | Saturday or Sunday |
| is_holiday | Delhi public holiday (python-holidays, IN-DL) |
| cdh | Cooling degree-hours: max(temp − 24 °C, 0) |
| hdh | Heating degree-hours: max(18 °C − temp, 0) |
| lag_0, lag_1, lag_2 | Load at origin t, t−1, t−2 (tabular baselines) |
| same_hour_yesterday / last_week | Load at (t+h)−24 h / (t+h)−168 h, both ≤ t |
| roll_mean_24, roll_std_24, roll_mean_168 | Rolling load statistics ending at t |
| temp_mean_24 | Mean temperature over the 24 h ending at t |
| tgt_* | Calendar features of the target hour t+h (known in advance) |
| cdh_x_hour_sin/cos | Temperature × time-of-day interaction |

## Outputs

| File | Content |
|---|---|
| `results/metrics.json` | Test metrics for every model × horizon (all / peak / off-peak hours) |
| `results/predictions.csv` | Every test forecast: origin, target_time, horizon_h, actual and each model's prediction (MW) |
| `results/lstm_experiments.json` | Hyper-parameter search runs with validation MAE |
| `results/training_history.json` | Loss per epoch of the selected LSTM |
| `results/data_quality.json` | Cleaning statistics |
| `results/eda_summary.json` | EDA aggregates |
