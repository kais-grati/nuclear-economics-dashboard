"""Seeded, correlated sampling for Monte Carlo and Sobol designs."""

from __future__ import annotations

import warnings

import numpy as np
from scipy.stats import norm, qmc

from engine.distributions import quantile
from engine.labels import SAMPLED_KEYS
from engine.models import Parameter
from engine.resolve import ResolvedCase

_CORR_KEYS = ("overnight_cost_eur_kw", "build_time_years", "licensing_time_years")


def correlation_matrix(resolved: ResolvedCase) -> np.ndarray:
    settings = resolved.bundle.simulation
    r_cost_build = settings.rho_cost_build.central
    r_lic_build = settings.rho_licensing_build.central
    r_cost_lic = settings.rho_cost_licensing.central
    matrix = np.array(
        [
            [1.0, r_cost_build, r_cost_lic],
            [r_cost_build, 1.0, r_lic_build],
            [r_cost_lic, r_lic_build, 1.0],
        ],
        dtype=float,
    )
    eigenvalues = np.linalg.eigvalsh(matrix)
    if eigenvalues.min() <= 1e-10:
        raise ValueError(
            "Cost/build/licensing correlations are not positive definite; "
            f"smallest eigenvalue is {eigenvalues.min():.4g}"
        )
    return matrix


def _uniform_design(n_samples: int, dimensions: int, seed: int) -> np.ndarray:
    engine = qmc.Sobol(d=dimensions, scramble=True, seed=seed)
    with warnings.catch_warnings():
        warnings.filterwarnings("ignore", message=".*balance properties of Sobol.*")
        draw = engine.random(n=n_samples)
    return np.asarray(np.clip(draw, 1e-10, 1 - 1e-10), dtype=float)


def _transform_design(
    uniforms: np.ndarray,
    parameters: dict[str, Parameter],
    cholesky: np.ndarray | None,
    *,
    correlated: bool,
) -> dict[str, np.ndarray]:
    """Map uniforms to input samples, optionally correlating the first three."""
    params = [parameters[key] for key in SAMPLED_KEYS]
    samples: dict[str, np.ndarray] = {}

    if correlated:
        # Gaussian copula: correlate latent normals, then apply each parameter's own
        # quantile function. For lognormal marginals this is exactly the correlated
        # lognormal draw specified in the model; it also supports triangular licensing
        # durations without forcing a different marginal shape.
        z_raw = norm.ppf(uniforms[:, :3])
        assert cholesky is not None
        z_corr = z_raw @ cholesky.T
        latent_uniforms = norm.cdf(z_corr)
        for index, key in enumerate(_CORR_KEYS):
            samples[key] = quantile(parameters[key], latent_uniforms[:, index])
        offset = 3
    else:
        offset = 0

    for index, key in enumerate(SAMPLED_KEYS[offset:], start=offset):
        samples[key] = quantile(params[index], uniforms[:, index])
    return samples


def sample_inputs(
    resolved: ResolvedCase,
    n_samples: int,
    seed: int,
) -> dict[str, np.ndarray]:
    """Draw correlated Sobol samples for the eight uncertain technology inputs."""
    uniforms = _uniform_design(n_samples, dimensions=len(SAMPLED_KEYS), seed=seed)
    return _transform_design(
        uniforms,
        resolved.sampled_parameters,
        np.linalg.cholesky(correlation_matrix(resolved)),
        correlated=True,
    )


def sample_independent_design(
    parameters: dict[str, Parameter],
    design: np.ndarray,
) -> dict[str, np.ndarray]:
    """Transform an externally supplied (for example Saltelli) uniform design."""
    uniforms = np.clip(np.asarray(design, dtype=float), 1e-10, 1 - 1e-10)
    if uniforms.shape[1] != len(parameters):
        raise ValueError("sensitivity design has the wrong number of columns")
    return {
        key: quantile(parameters[key], uniforms[:, index])
        for index, key in enumerate(SAMPLED_KEYS)
    }


def deterministic_inputs(resolved: ResolvedCase) -> dict[str, np.ndarray]:
    return {
        key: np.array([resolved.parameters[key].central], dtype=float)
        for key in SAMPLED_KEYS
    }
