"""Probability transforms for input parameters.

All functions are pure and vectorised over a NumPy array of quantiles.
"""

from __future__ import annotations

import numpy as np
from scipy.stats import beta as beta_dist
from scipy.stats import norm
from scipy.stats import triang as triang_dist

from engine.models import Parameter

_EPS = 1e-12


def _bounded(values: np.ndarray, param: Parameter) -> np.ndarray:
    if param.min_value is not None:
        values = np.maximum(values, param.min_value)
    if param.max_value is not None:
        values = np.minimum(values, param.max_value)
    return values


def beta_parameters(param: Parameter) -> tuple[float, float]:
    if param.beta_alpha is not None and param.beta_beta is not None:
        return param.beta_alpha, param.beta_beta
    mean = param.mean
    sd = param.sd
    if mean is None or sd is None or sd <= 0:
        raise ValueError("beta distribution requires positive sd or explicit alpha/beta")
    if not 0 < mean < 1:
        raise ValueError("beta mean must lie strictly between 0 and 1")
    concentration = mean * (1 - mean) / (sd**2) - 1
    if concentration <= 0:
        raise ValueError("beta sd is too large for the given mean")
    return mean * concentration, (1 - mean) * concentration


def quantile(param: Parameter, q: float | np.ndarray) -> np.ndarray:
    """Return the quantile(s) of a parameter distribution."""
    q_arr = np.clip(np.asarray(q, dtype=float), _EPS, 1 - _EPS)
    kind = param.kind
    if kind == "fixed":
        assert param.value is not None
        return np.full_like(q_arr, param.value, dtype=float)
    if kind == "lognormal":
        assert param.median is not None and param.sigma_log is not None
        values = param.median * np.exp(param.sigma_log * norm.ppf(q_arr))
    elif kind == "normal":
        assert param.mean is not None and param.sd is not None
        values = norm.ppf(q_arr, loc=param.mean, scale=param.sd)
    elif kind == "triangular":
        assert param.low is not None and param.mode is not None and param.high is not None
        if param.high == param.low:
            values = np.full_like(q_arr, param.low, dtype=float)
        else:
            c = (param.mode - param.low) / (param.high - param.low)
            values = triang_dist.ppf(q_arr, c=c, loc=param.low, scale=param.high - param.low)
    elif kind == "beta":
        alpha, beta = beta_parameters(param)
        values = beta_dist.ppf(q_arr, alpha, beta)
    else:  # pragma: no cover
        raise ValueError(f"unsupported distribution {kind}")
    return _bounded(np.asarray(values, dtype=float), param)


def from_standard_normal(param: Parameter, z: np.ndarray) -> np.ndarray:
    """Apply a lognormal transform using already-correlated standard normals."""
    if param.kind != "lognormal":
        raise ValueError("standard-normal transform requires a lognormal parameter")
    assert param.median is not None and param.sigma_log is not None
    values = param.median * np.exp(param.sigma_log * z)
    return _bounded(values, param)


def cdf(param: Parameter, value: float) -> float:
    """CDF evaluated at a value. Fixed parameters are degenerate."""
    kind = param.kind
    if kind == "fixed":
        assert param.value is not None
        return 1.0 if value >= param.value else 0.0
    if kind == "lognormal":
        assert param.median is not None and param.sigma_log is not None
        if value <= 0:
            return 0.0
        mu = np.log(param.median)
        return float(norm.cdf((np.log(value) - mu) / param.sigma_log))
    if kind == "normal":
        assert param.mean is not None and param.sd is not None
        if param.sd == 0:
            return 1.0 if value >= param.mean else 0.0
        return float(norm.cdf((value - param.mean) / param.sd))
    if kind == "triangular":
        assert param.low is not None and param.mode is not None and param.high is not None
        return float(triang_dist.cdf(value, c=(param.mode - param.low) / (param.high - param.low),
                                     loc=param.low, scale=param.high - param.low))
    if kind == "beta":
        alpha, beta = beta_parameters(param)
        return float(beta_dist.cdf(value, alpha, beta))
    raise ValueError(f"unsupported distribution {kind}")


def p10_p90(param: Parameter) -> tuple[float, float]:
    return float(quantile(param, 0.1)), float(quantile(param, 0.9))


def median(param: Parameter) -> float:
    return float(quantile(param, 0.5))
