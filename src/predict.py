"""
Produce a 24-hour BRPL load forecast from the most recent `lookback` hours in data/processed/brpl_hourly.csv.

    python src/predict.py

To forecast from newer data: re-run data_collection.py with a later --end date, then preprocessing.py, then this.
Only observed history is used (no weather forecast), matching how the model was trained and evaluated.
"""
import json
import os
import pickle

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
import numpy as np
import pandas as pd
from tensorflow import keras

from config import MODELS, SEQ_FEATURES
from feature_engineering import build_frame
from sequences import to_mw


def forecast() -> pd.Series:
    cfg = json.load(open(MODELS / "lstm_model" / "config.json"))
    L = cfg["best"]["lookback"]
    scaler = pickle.load(open(MODELS / "scalers" / "feature_scaler.pkl", "rb"))
    model = keras.models.load_model(MODELS / "lstm_model" / "model.keras")
    df = build_frame()
    window = scaler.transform(df[SEQ_FEATURES].to_numpy(dtype=np.float32))[-L:]
    if np.isnan(window).any():
        raise ValueError("The last lookback window contains missing values; cannot forecast.")
    pred = to_mw(model.predict(window[None], verbose=0), window[-1:, 0], scaler)[0]
    origin = df.index[-1]
    return pd.Series(pred, index=pd.date_range(origin + pd.Timedelta(hours=1), periods=len(pred), freq="h"), name="forecast_mw")


if __name__ == "__main__":
    fc = forecast()
    print(f"Forecast issued from {fc.index[0] - pd.Timedelta(hours=1)} (IST)")
    print(fc.round(1).to_string())
    print(f"Peak: {fc.max():.0f} MW at {fc.idxmax()}")
