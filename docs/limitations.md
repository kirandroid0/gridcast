# Limitations

1. **Not validated on BRPL's operational data.** The target is SLDC real-time SCADA telemetry, which SLDC publishes "only
   for monitoring purpose". Settlement-grade meter data, feeder-level data and BRPL's own forecasts were not available,
   so this system is **not** shown to be operationally ready.
2. **Aggregate, not household, data.** The problem statement mentions household consumption. We used discom-level
   demand instead, because it is the quantity BRPL actually forecasts and is public. The model therefore cannot say
   anything about individual consumers, feeders or divisions.
3. **Two years of history.** Each season appears only twice. Long-term load growth (summer 2026 demand is clearly
   higher than summer 2025) is only partly captured, which is why the LSTM predicts the *change* from current load
   rather than the absolute level.
4. **Weather is reanalysis at one grid point.** BRPL covers ~690 km²; local temperature and rainfall vary.
   Reanalysis is smoothed and can miss short convective storms that cause sudden load drops.
5. **No weather forecasts.** For honest backtesting, models only use weather observed up to the forecast origin.
   Real day-ahead forecasting would add numerical weather forecasts for the target hours, which would likely improve
   the 24-hour horizon, especially on rapid weather changes. This is untested here.
6. **Telemetry faults and gaps.** 10 days failed to download, a 5-day frozen-meter episode (June 2025) and several
   shorter faults were removed. Filled hours are flagged and never used as targets, but they appear in model inputs.
7. **Holiday calendar** covers gazetted national/Delhi holidays only — not festival weeks, elections, lockdown-style
   events or load-shedding.
8. **Single test window.** The test period (mid-July – October 2026) covers monsoon and post-monsoon only. Winter and
   peak-summer performance on unseen data was not measured; rolling-origin evaluation across a full year would be
   more robust.
9. **Limited hyper-parameter search** (6 LSTM configurations) because of the project time limit.
10. **Point forecasts only.** The ± MAE band on the dashboard is a rough guide, not a calibrated prediction interval.
