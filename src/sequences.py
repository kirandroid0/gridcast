"""Sliding-window sequence construction for the LSTM (direct 24-step multi-output)."""
import numpy as np
import pandas as pd
from numpy.lib.stride_tricks import sliding_window_view

from config import MAX_H, SEQ_FEATURES, TARGET
from feature_engineering import origin_split, split_bounds


class Standardiser:
    """Per-column standardisation fitted on training rows only."""

    def fit(self, X: np.ndarray):
        self.mean_ = np.nanmean(X, axis=0)
        self.std_ = np.nanstd(X, axis=0)
        self.std_[self.std_ == 0] = 1.0
        return self

    def transform(self, X):
        return (X - self.mean_) / self.std_


def build_sequences(df: pd.DataFrame, lookback: int, scaler: Standardiser | None = None):
    """
    Returns dict with X (N, L, F), Y (N, 24) = scaled change in load vs the origin hour, base (N,) = scaled origin load, origins (N,), split (N,),
    target_observed (N, 24) bool, and the fitted scaler.
    Origin t = the last hour inside the input window; targets are t+1 .. t+24.
    """
    val_start, test_start = split_bounds(df.dropna(subset=[TARGET]))
    F = df[SEQ_FEATURES].to_numpy(dtype=np.float32)
    if scaler is None:
        scaler = Standardiser().fit(F[df.index < val_start])
    Fs = scaler.transform(F).astype(np.float32)
    y = Fs[:, 0]                                  # scaled load (first SEQ feature)
    imputed = df["imputed"].fillna(9).to_numpy()

    n = len(df)
    # Start every lookback at the same first origin (index 167) so validation/test sets are identical
    # across lookback lengths and comparable with the weekly baselines.
    origins_idx = np.arange(max(lookback - 1, 167), n - MAX_H)
    Xw = sliding_window_view(Fs, (lookback, Fs.shape[1]))[:, 0]   # (n-L+1, L, F) ; row k ends at k+L-1
    Yw = sliding_window_view(y, MAX_H)                              # row k covers k..k+23
    Iw = sliding_window_view(imputed, MAX_H)
    X = Xw[origins_idx - lookback + 1]
    base = y[origins_idx]                       # scaled load at the origin
    Y = Yw[origins_idx + 1] - base[:, None]     # target = change from the current load (level-invariant)
    I = Iw[origins_idx + 1]

    ok = ~np.isnan(X).any(axis=(1, 2)) & ~np.isnan(Y).any(axis=1) & (I <= 1).all(axis=1) & ~np.isnan(base)
    origins = df.index[origins_idx]
    split = origin_split(origins, val_start, test_start)
    keep = ok & (split != "")
    return {
        "X": X[keep], "Y": Y[keep], "base": base[keep], "origins": origins[keep], "split": split[keep],
        "target_observed": (I[keep] == 0), "scaler": scaler,
        "val_start": val_start, "test_start": test_start,
    }


def inverse_load(y_scaled: np.ndarray, scaler: Standardiser) -> np.ndarray:
    return y_scaled * scaler.std_[0] + scaler.mean_[0]


def to_mw(delta_scaled: np.ndarray, base_scaled: np.ndarray, scaler: Standardiser) -> np.ndarray:
    """Convert predicted scaled deltas back to absolute MW."""
    return inverse_load(delta_scaled + base_scaled[:, None], scaler)
