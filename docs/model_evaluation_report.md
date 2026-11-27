# Model evaluation report

All numbers below were produced by `python src/evaluate.py` and are copied from `results/metrics.json`. They are measured on the **held-out test period**, which was not used for training, model selection or early stopping.

## Setup

| | |
|---|---|
| Target | BRPL hourly load (MW), Delhi SLDC |
| Data | 2024-11-01 – 2026-10-31, 17,513 hourly rows |
| Train | until 2026-03-27 02:00 (11,548 windows) |
| Validation | 2026-03-27 02:00 – 2026-07-14 13:00 (2,603 windows) |
| Test | 2026-07-14 13:00 – 2026-10-31 23:00 (2,153 windows) |
| Selected LSTM | lookback 24 h, LSTM 128→64, dropout 0.2, Adam lr 0.001, batch 64, best epoch 5 of 11 |

## Hyper-parameter search (validation MAE, MW)

| Stage | Lookback | Units | Dropout | LR | Best epoch | Mean MAE | 1 h | 6 h | 24 h |
|---|---|---|---|---|---|---|---|---|---|
| lookback | 24 | 64→32 | 0.2 | 0.001 | 4/10 | 133.3 | 50.4 | 122.4 | 150.9 |
| lookback | 48 | 64→32 | 0.2 | 0.001 | 4/10 | 134.0 | 52.0 | 120.9 | 152.0 |
| lookback | 168 | 64→32 | 0.2 | 0.001 | 8/14 | 135.1 | 47.2 | 123.6 | 145.0 |
| architecture | 24 | 128→64 | 0.2 | 0.001 | 5/11 | 129.5 | 50.5 | 114.9 | 137.7 |
| architecture | 24 | 32→16 | 0.1 | 0.001 | 6/12 | 140.3 | 51.0 | 126.0 | 156.4 |
| architecture | 24 | 64→32 | 0.3 | 0.0005 | 7/13 | 140.5 | 51.4 | 126.6 | 154.9 |

An earlier first configuration that predicted absolute load (instead of the change from the origin load) reached only 133 MW validation MAE at 1 h; switching to change-from-origin targets reduced it to 50 MW. That earlier run was discarded before any test evaluation.

## Test results

### 1 hour ahead (n = 2,146 hours)

| Model | MAE (MW) | RMSE (MW) | MAPE | R² | Peak MAE | Off-peak MAE |
|---|---|---|---|---|---|---|
| Persistence | 75.9 | 94.7 | 3.14% | 0.959 | 108.3 | 65.1 |
| Seasonal naive (24 h) | 136.1 | 185.8 | 5.92% | 0.843 | 135.2 | 136.5 |
| Seasonal naive (168 h) | 284.7 | 362.9 | 12.47% | 0.402 | 316.5 | 274.1 |
| Linear regression | 43.1 | 57.6 | 1.80% | 0.985 | 60.4 | 37.3 |
| XGBoost | 45.6 | 64.7 | 1.87% | 0.981 | 74.2 | 36.0 |
| **LSTM** | 42.8 | 58.6 | 1.76% | 0.984 | 62.3 | 36.2 |

Peak = actual ≥ 2728 MW (top 25% of test hours).

### 6 hours ahead (n = 2,146 hours)

| Model | MAE (MW) | RMSE (MW) | MAPE | R² | Peak MAE | Off-peak MAE |
|---|---|---|---|---|---|---|
| Persistence | 294.1 | 364.5 | 12.71% | 0.399 | 308.0 | 289.5 |
| Seasonal naive (24 h) | 134.9 | 183.9 | 5.85% | 0.847 | 135.4 | 134.8 |
| Seasonal naive (168 h) | 285.2 | 362.9 | 12.52% | 0.405 | 312.7 | 276.0 |
| Linear regression | 108.9 | 144.5 | 4.60% | 0.906 | 143.5 | 97.4 |
| XGBoost | 117.4 | 151.8 | 4.88% | 0.896 | 187.7 | 93.9 |
| **LSTM** | 106.3 | 136.4 | 4.51% | 0.916 | 126.3 | 99.6 |

Peak = actual ≥ 2724 MW (top 25% of test hours).

### 24 hours ahead (n = 2,145 hours)

| Model | MAE (MW) | RMSE (MW) | MAPE | R² | Peak MAE | Off-peak MAE |
|---|---|---|---|---|---|---|
| Persistence | 130.4 | 176.8 | 5.60% | 0.859 | 134.4 | 129.0 |
| Seasonal naive (24 h) | 130.4 | 176.8 | 5.60% | 0.859 | 134.4 | 129.0 |
| Seasonal naive (168 h) | 283.3 | 361.3 | 12.46% | 0.409 | 308.4 | 274.9 |
| **Linear regression** | 128.8 | 163.7 | 5.40% | 0.879 | 159.3 | 118.6 |
| XGBoost | 196.8 | 261.3 | 7.67% | 0.691 | 411.3 | 125.1 |
| LSTM | 134.4 | 174.6 | 5.56% | 0.862 | 199.6 | 112.6 |

Peak = actual ≥ 2718 MW (top 25% of test hours).

LSTM test MAE by horizon (MW): 1h 43, 2h 62, 3h 78, 4h 91, 5h 98, 6h 106, 7h 110, 8h 112, 9h 117, 10h 117, 11h 118, 12h 121, 13h 121, 14h 129, 15h 135, 16h 143, 17h 144, 18h 147, 19h 150, 20h 149, 21h 148, 22h 141, 23h 137, 24h 134

## Interpretation

* **MAE** is the average absolute miss in MW — roughly the energy (MWh) mis-forecast per hour. **RMSE** weights large misses more, which matter most for deviation penalties. **MAPE** expresses the miss relative to demand (BRPL load is always > 700 MW, so it is well defined). **R²** is the share of load variance explained.
* **1 h ahead:** the LSTM has the lowest MAE (42.8 MW, 1.76 %), but linear regression is essentially tied (43.1 MW) and has a slightly lower RMSE (57.6 vs 58.6). Both roughly halve the persistence error.
* **6 h ahead:** the LSTM is best on every metric (MAE 106.3 MW, RMSE 136.4 MW) and on peak hours (126.3 MW vs 143.5 MW for linear regression).
* **24 h ahead:** the LSTM is **not** the best model. Linear regression (128.8 MW) and the 24-hour seasonal naive forecast (130.4 MW) beat it (134.4 MW), and the LSTM under-forecasts peak hours by ≈170 MW on average. Without a weather forecast for the next day, "same hour yesterday" is a strong benchmark.
* **XGBoost at 24 h** (196.8 MW) under-forecasts systematically (≈ −300 MW in July 2026): demand in summer 2026 was ≈10 % higher than at the same time in 2025, and tree models cannot extrapolate that growth.
* **Overfitting:** the selected LSTM reached its best validation loss at epoch 5; validation loss rose afterwards while training loss kept falling. Early stopping restored the epoch-5 weights.
* **Scope:** the test period covers only monsoon and post-monsoon 2026. Winter and peak-summer performance on unseen data was not measured.

## Figures

`results/figures/`: `actual_vs_pred_h{1,6,24}.png`, `error_h{1,6,24}.png`, `mae_by_horizon.png`, `training_loss.png`, and the EDA figures `eda_01` … `eda_10`.
