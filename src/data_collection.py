"""
Data collection for the BRPL short-term load forecasting project.

Run this on your own machine (it needs normal internet access):

    pip install requests pandas lxml
    python data_collection.py                     # default: 2024-11-01 .. 2026-10-31
    python data_collection.py --start 2024-11-01 --end 2026-10-31

Outputs (in ./data/raw/):
    sldc_load_5min.csv      - Delhi SLDC published load (MW) for Delhi + each DISCOM, incl. BRPL
    sldc_failed_dates.txt   - dates that could not be fetched (if any)
    openmeteo_delhi_hourly.csv - hourly weather for south/west Delhi (BRPL area) from Open-Meteo archive

Sources:
    Delhi SLDC load data page: https://www.delhisldc.org/Loaddata.aspx?mode=DD/MM/YYYY
    Open-Meteo Historical Weather API: https://open-meteo.com/en/docs/historical-weather-api
"""
import argparse
import io
import os
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, timedelta

import pandas as pd
import requests

SLDC_URL = "https://www.delhisldc.org/Loaddata.aspx?mode={d}"
HEADERS = {"User-Agent": "Mozilla/5.0 (academic research; BRPL load forecasting student project)"}

# Approx. centroid of BRPL's service area (South & West Delhi)
LAT, LON = 28.56, 77.12
METEO_URL = (
    "https://archive-api.open-meteo.com/v1/archive"
    "?latitude={lat}&longitude={lon}&start_date={s}&end_date={e}"
    "&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,"
    "precipitation,wind_speed_10m,shortwave_radiation,cloud_cover"
    "&timezone=Asia%2FKolkata&format=csv"
)


SLDC_URLS = [
    "https://www.delhisldc.org/Loaddata.aspx?mode={d}",
    "http://www.delhisldc.org/Loaddata.aspx?mode={d}",
    "https://delhisldc.org/Loaddata.aspx?mode={d}",
]
_session = requests.Session()
_session.headers.update(HEADERS)
LAST_ERROR: dict = {}


def parse_load_table(html: str) -> pd.DataFrame | None:
    """Find the table that mentions BRPL, whether BRPL is in <th> headers or in the first data row."""
    try:
        tables = pd.read_html(io.StringIO(html))
    except ValueError:
        return None
    for t in tables:
        cols = [str(c).strip().upper() for c in t.columns]
        if any("BRPL" in c for c in cols):
            t.columns = cols
            return t.dropna(how="all")
        # header may be a normal row inside the table
        for i in range(min(5, len(t))):
            row = [str(v).strip().upper() for v in t.iloc[i].tolist()]
            if any(v == "BRPL" for v in row):
                body = t.iloc[i + 1 :].copy()
                body.columns = row
                return body.dropna(how="all")
    return None


def fetch_day(d: date, retries: int = 3) -> pd.DataFrame | None:
    ds = d.strftime("%d/%m/%Y")
    for attempt in range(retries):
        for tmpl in SLDC_URLS:
            try:
                r = _session.get(tmpl.format(d=ds), timeout=40)
                r.raise_for_status()
                t = parse_load_table(r.text)
                if t is not None and len(t):
                    t.insert(0, "DATE", d.isoformat())
                    return t
                LAST_ERROR["msg"] = f"page loaded from {tmpl[:30]}... but no table with a BRPL column"
                LAST_ERROR["html"] = r.text
            except Exception as ex:  # noqa: BLE001
                LAST_ERROR["msg"] = f"{type(ex).__name__}: {ex}"
        time.sleep(2 * (attempt + 1))
    return None


def debug_one(d: date, out_dir: str) -> None:
    print(f"Debug: fetching {d} ...")
    df = fetch_day(d, retries=1)
    if df is not None:
        print(f"OK - parsed {len(df)} rows. Columns: {list(df.columns)}")
        print(df.head())
        return
    print("FAILED:", LAST_ERROR.get("msg"))
    if "html" in LAST_ERROR:
        p = os.path.join(out_dir, "sldc_debug_page.html")
        with open(p, "w", encoding="utf-8") as fh:
            fh.write(LAST_ERROR["html"])
        print(f"Saved the page to {p} - upload it so the parser can be fixed.")


def collect_sldc(start: date, end: date, out_dir: str, workers: int = 6) -> None:
    days = [start + timedelta(n) for n in range((end - start).days + 1)]
    frames, failed = [], []
    with ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {ex.submit(fetch_day, d): d for d in days}
        for i, f in enumerate(as_completed(futs), 1):
            d = futs[f]
            df = f.result()
            (frames.append(df) if df is not None else failed.append(d.isoformat()))
            if i % 25 == 0:
                print(f"  SLDC: {i}/{len(days)} days done, {len(failed)} failed")
    if not frames:
        raise SystemExit(f"No SLDC data fetched. Last error: {LAST_ERROR.get('msg')}\n"
                         "Run:  python data_collection.py --debug   and send the output.")
    out = pd.concat(frames, ignore_index=True).sort_values(["DATE"]).reset_index(drop=True)
    out.to_csv(os.path.join(out_dir, "sldc_load_5min.csv"), index=False)
    with open(os.path.join(out_dir, "sldc_failed_dates.txt"), "w") as fh:
        fh.write("\n".join(sorted(failed)))
    print(f"SLDC: saved {len(out):,} rows; {len(failed)} days failed (see sldc_failed_dates.txt)")


def collect_weather(start: date, end: date, out_dir: str) -> None:
    url = METEO_URL.format(lat=LAT, lon=LON, s=start.isoformat(), e=end.isoformat())
    r = requests.get(url, headers=HEADERS, timeout=120)
    r.raise_for_status()
    path = os.path.join(out_dir, "openmeteo_delhi_hourly.csv")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(r.text)
    print(f"Open-Meteo: saved {path}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", default="2024-11-01")
    ap.add_argument("--end", default="2026-10-31")
    ap.add_argument("--out", default="data/raw")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--debug", action="store_true", help="fetch one day, print the real error, save the page")
    ap.add_argument("--skip-weather", action="store_true")
    a = ap.parse_args()
    s, e = date.fromisoformat(a.start), date.fromisoformat(a.end)
    os.makedirs(a.out, exist_ok=True)
    if a.debug:
        debug_one(s, a.out)
        raise SystemExit
    if not a.skip_weather:
        collect_weather(s, e, a.out)
    collect_sldc(s, e, a.out, a.workers)
