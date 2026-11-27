"""
Train the multivariate LSTM with a small, documented hyper-parameter search.

    python src/train.py            # full search (lookback 24/48/168, then architecture variants)
    python src/train.py --quick    # one configuration, for a smoke test

Model selection uses validation MAE (MW, averaged over the 24 horizons). The test split is
never touched here.
"""
import argparse
import json
import os
import pickle
import time

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
import numpy as np
import tensorflow as tf
from tensorflow import keras

from config import MAX_H, MODELS, RESULTS, SEED, SEQ_FEATURES
from feature_engineering import build_frame
from sequences import build_sequences, to_mw


def make_model(lookback, n_feat, u1=64, u2=32, dropout=0.2, lr=1e-3):
    keras.utils.set_random_seed(SEED)
    m = keras.Sequential([
        keras.layers.Input((lookback, n_feat)),
        keras.layers.LSTM(u1, return_sequences=True),
        keras.layers.Dropout(dropout),
        keras.layers.LSTM(u2),
        keras.layers.Dropout(dropout),
        keras.layers.Dense(64, activation="relu"),
        keras.layers.Dense(MAX_H),
    ])
    m.compile(optimizer=keras.optimizers.Adam(lr), loss="mse", metrics=["mae"])
    return m


def run(df, cfg, max_epochs):
    d = build_sequences(df, cfg["lookback"])
    tr, va = d["split"] == "train", d["split"] == "val"
    model = make_model(cfg["lookback"], len(SEQ_FEATURES), cfg["u1"], cfg["u2"], cfg["dropout"], cfg["lr"])
    cbs = [
        keras.callbacks.EarlyStopping(monitor="val_loss", patience=6, restore_best_weights=True),
        keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=3, min_lr=1e-5),
    ]
    t0 = time.time()
    hist = model.fit(d["X"][tr], d["Y"][tr], validation_data=(d["X"][va], d["Y"][va]),
                     epochs=max_epochs, batch_size=cfg["batch"], callbacks=cbs, verbose=2, shuffle=True)
    # shuffling *training windows* is fine: each window is already a fixed chronological slice,
    # and the train/val/test split itself is strictly chronological.
    pred = to_mw(model.predict(d["X"][va], verbose=0), d["base"][va], d["scaler"])
    true = to_mw(d["Y"][va], d["base"][va], d["scaler"])
    val_mae_by_h = np.abs(pred - true).mean(axis=0)
    out = {
        **cfg,
        "epochs_run": len(hist.history["loss"]),
        "best_epoch": int(np.argmin(hist.history["val_loss"]) + 1),
        "val_mae_mw_mean": float(val_mae_by_h.mean()),
        "val_mae_mw_h1": float(val_mae_by_h[0]),
        "val_mae_mw_h6": float(val_mae_by_h[5]),
        "val_mae_mw_h24": float(val_mae_by_h[23]),
        "n_train": int(tr.sum()), "n_val": int(va.sum()),
        "seconds": round(time.time() - t0, 1),
    }
    print(json.dumps(out))
    return out, model, d["scaler"], hist.history


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--quick", action="store_true")
    ap.add_argument("--epochs", type=int, default=50)
    a = ap.parse_args()
    tf.config.threading.set_inter_op_parallelism_threads(0)
    df = build_frame()

    base = dict(u1=64, u2=32, dropout=0.2, lr=1e-3, batch=64)
    lookbacks = [24] if a.quick else [24, 48, 168]
    runs, best = [], None

    def consider(res, model, scaler, history):
        nonlocal best
        runs.append(res)
        if best is None or res["val_mae_mw_mean"] < best[0]["val_mae_mw_mean"]:
            best = (res, model, scaler, history)

    for L in lookbacks:
        consider(*run(df, {**base, "lookback": L, "stage": "lookback"}, 3 if a.quick else a.epochs))

    if not a.quick:
        L = best[0]["lookback"]
        for variant in [dict(u1=128, u2=64, dropout=0.2), dict(u1=32, u2=16, dropout=0.1),
                        dict(u1=64, u2=32, dropout=0.3, lr=5e-4)]:
            consider(*run(df, {**base, **variant, "lookback": L, "stage": "architecture"}, a.epochs))

    res, model, scaler, history = best
    (MODELS / "lstm_model").mkdir(parents=True, exist_ok=True)
    (MODELS / "scalers").mkdir(parents=True, exist_ok=True)
    model.save(MODELS / "lstm_model" / "model.keras")
    pickle.dump(scaler, open(MODELS / "scalers" / "feature_scaler.pkl", "wb"))
    json.dump({"best": res, "features": SEQ_FEATURES, "horizon_steps": MAX_H},
              open(MODELS / "lstm_model" / "config.json", "w"), indent=2)
    json.dump(runs, open(RESULTS / "lstm_experiments.json", "w"), indent=2)
    json.dump({k: [float(v) for v in vals] for k, vals in history.items()},
              open(RESULTS / "training_history.json", "w"), indent=2)
    print("BEST:", json.dumps(res))


if __name__ == "__main__":
    main()
