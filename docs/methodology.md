# Methodology

## Pipeline

```
data_collection.py → preprocessing.py → feature_engineering.py → eda.py
                                    ↘ sequences.py → train.py → evaluate.py → web JSON
```

## 1. Cleaning (`src/preprocessing.py`)

1. Parse `DATE + TIMESLOT` as IST timestamps; drop duplicates; reindex to a full 5-minute grid.
2. Remove telemetry faults: readings ≤ 0; spikes > 20 % from the centred 1-hour rolling median; values frozen for ≥ 12
   consecutive readings (1 h).
3. Hourly mean (hour-beginning label). An hour needs ≥ 6 valid readings.
4. Gaps ≤ 3 h → time interpolation (`imputed = 1`); longer gaps → same hour one week earlier (`imputed = 2`).
   Hours with `imputed > 0` are never used as targets for training or evaluation.
5. Inner join with hourly Open-Meteo weather (same IST hour).

Measured statistics are in `results/data_quality.json`.

## 2. Features (`src/feature_engineering.py`)

Calendar (cyclical hour / weekday / day-of-year, weekend, Delhi holiday), weather (temperature, humidity, rain, wind,
radiation, cloud), and cooling/heating degree-hours. Tabular baselines additionally get lags, rolling statistics and
target-hour calendar features. See `docs/data_dictionary.md`.

**Leakage rules:** every input to a forecast made at origin *t* is observed at or before *t*. Calendar features of the
target hour are deterministic and therefore known in advance. Scalers are fitted on training rows only.

## 3. Splits

Chronological 70 / 15 / 15 % by time. A forecast window is assigned to a split by its origin and dropped if its 24-hour
target window crosses a split boundary. All lookback lengths share the same set of origins, so validation scores are
comparable.

## 4. LSTM (`src/train.py`, `src/sequences.py`)

* Input: the last *L* hours × 17 standardised features.
* Output: 24 values — the change in load from the origin hour for t+1 … t+24 (direct multi-horizon). Predicting the
  change instead of the absolute level made the model robust to year-on-year load growth: validation MAE at 1 h fell
  from 133 MW to 50 MW in the first configuration.
* Architecture (starting point from the brief): LSTM(64, return sequences) → Dropout → LSTM(32) → Dropout →
  Dense(64, ReLU) → Dense(24).
* Adam, MSE loss, batch 64, max 50 epochs, early stopping (patience 6, best weights restored), LR halved on plateau.
* Search: lookback 24 / 48 / 168 h, then 128→64, 32→16 and dropout 0.3 / LR 5e-4 variants at the best lookback.
  Selection by mean validation MAE (MW) over all 24 horizons. The test set is not used for any decision.

## 5. Baselines (`src/evaluate.py`)

| Model | Forecast of load at t+h |
|---|---|
| Persistence | load at t |
| Seasonal naive (24 h) | load at t+h−24 |
| Seasonal naive (168 h) | load at t+h−168 |
| Linear regression | one model per horizon, standardised tabular features |
| XGBoost | one model per horizon, early-stopped on the validation set |

## 6. Evaluation

All models are scored on identical test origins, and only on target hours with observed (not imputed) load.
Metrics: MAE, RMSE, MAPE (actual > 1 MW guard; BRPL load is always > 700 MW) and R². Peak hours = actual load ≥ 75th
percentile of the test period at that horizon.
