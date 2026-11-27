# Dataset sources

All data used in this project is public. **No data was obtained from BSES Rajdhani Power Ltd. (BRPL) directly**, and no
confidential BSES data (smart-meter, feeder, consumer or billing records) was used.

## 1. Electricity demand — Delhi SLDC load data (used)

| Item | Detail |
|---|---|
| Publisher | State Load Despatch Centre (SLDC), Delhi — a unit of Delhi Transco Ltd. |
| URL | `https://www.delhisldc.org/Loaddata.aspx?mode=DD/MM/YYYY` (one page per day) |
| Content | Real-time SCADA load in MW for all of Delhi and for each distribution licensee: **BRPL**, BYPL, NDPL (TPDDL), NDMC, MES |
| Resolution | 5 minutes (288 readings/day) |
| Period downloaded | 1 Nov 2024 – 31 Oct 2026 (730 days) |
| Rows downloaded | 203,938 |
| Days that failed to download | 10 (listed in `data/raw/sldc_failed_dates.txt`) |
| Collection script | `src/data_collection.py` |
| Licence / terms | Published publicly by a government body; the site states real-time data is "only for monitoring purpose and have no commercial impact". No explicit open licence is stated, so we cite the source and redistribute only derived hourly data for academic use. |

**Relevance:** BRPL is the distribution licensee for South and West Delhi (~30 lakh customers, 22 divisions). The `BRPL`
column is the licensee's total demand at the transmission–distribution interface — exactly the quantity BRPL forecasts
for power procurement and scheduling. It is **actual BRPL demand**, not a proxy.

## 2. Weather — Open-Meteo Historical Weather API (used)

| Item | Detail |
|---|---|
| Publisher | Open-Meteo.com |
| URL | `https://archive-api.open-meteo.com/v1/archive` |
| Location | 28.56 °N, 77.12 °E (approx. centre of BRPL's service area); API snapped to 28.576 °N, 77.084 °E |
| Variables | temperature_2m, relative_humidity_2m, dew_point_2m, apparent_temperature, precipitation, wind_speed_10m, shortwave_radiation, cloud_cover |
| Resolution | Hourly, timezone Asia/Kolkata |
| Underlying data | Reanalysis models (ECMWF ERA5 / ERA5-Land and others) — gridded estimates, not a single weather station |
| Licence | CC BY 4.0 (attribution required) |

## 3. Holiday calendar (used)

`python-holidays` package (`holidays.country_holidays("IN", subdiv="DL")`): Indian national and Delhi public holidays
(e.g. Republic Day, Holi, Diwali, Eid). Regional/restricted holidays and festival-season shopping days are not included.

## 4. Sources reviewed but not used

| Source | Why not used |
|---|---|
| UCI *Individual Household Electric Power Consumption* | One household in Sceaux, France, 2006–2010. Wrong country, climate and scale; discom-level Delhi data was available instead. |
| Kaggle smart-meter datasets (e.g. London Smart Meters) | Not Indian; household-level. |
| Grid-India (POSOCO) daily reports | State-level daily energy/peak, not hourly discom load. |
| CEA reports | Monthly/annual aggregates. |
| IMD historical data | Station data requires a paid/registered request; not available within the project timeline. |
| NASA POWER | Hourly data is available, but Open-Meteo offers the same reanalysis variables with an easier API; NASA POWER could serve as a cross-check. |
