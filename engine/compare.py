"""Side-by-side comparisons that stay explicitly conditional."""

from __future__ import annotations

import math

from engine.cashflow import evaluate_deterministic
from engine.models import Case
from engine.resolve import ResolvedCase, resolve_case


def _item(
    key: str,
    label_en: str,
    label_it: str,
    metrics: dict[str, float],
    *,
    tag: str,
    detail_en: str | None = None,
    detail_it: str | None = None,
) -> dict[str, object]:
    irr = metrics["irr"]
    return {
        "key": key,
        "label": {"en": label_en, "it": label_it},
        "lcoe_eur_mwh": metrics["lcoe"],
        "npv_eur_m": metrics["npv"],
        "irr": irr if math.isfinite(irr) else None,
        "peak_funding_eur_m": metrics["peak"],
        "wacc": metrics["wacc"],
        "tag": tag,
        "detail": (
            {"en": detail_en, "it": detail_it}
            if detail_en is not None and detail_it is not None
            else None
        ),
    }


def _metrics(resolved: ResolvedCase) -> dict[str, float]:
    batch = evaluate_deterministic(resolved, compute_irr=True)
    return {
        "lcoe": float(batch.lcoe_eur_mwh[0]),
        "npv": float(batch.npv_eur[0] / 1e6),
        "irr": float(batch.irr[0]),
        "peak": float(batch.peak_funding_eur[0] / 1e6),
        "wacc": resolved.discount_rate,
    }


def calculate_comparisons(resolved: ResolvedCase) -> dict[str, object]:
    bundle = resolved.bundle
    current = _metrics(resolved)

    financing_items: list[dict[str, object]] = []
    for preset in bundle.financings:
        comparison_case = Case(
            preset=resolved.case.preset,
            financing=preset.id,
            price_scenario=resolved.case.price_scenario,
            target_price_eur_mwh=resolved.case.target_price_eur_mwh,
        )
        try:
            other = resolve_case(bundle, comparison_case, resolved.overrides)
            metrics = _metrics(other)
        except Exception:
            continue
        financing_items.append(
            _item(
                preset.id,
                preset.name.en,
                preset.name.it,
                metrics,
                tag=preset.debt_share.tag.value,
                detail_en=f"{preset.debt_share.central:.0%} debt; WACC {metrics['wacc']:.2%}.",
                detail_it=f"Debito {preset.debt_share.central:.0%}; WACC {metrics['wacc']:.2%}.",
            )
        )

    technology_items: list[dict[str, object]] = []
    for technology_preset in bundle.technologies:
        comparison_case = Case(
            preset=technology_preset.id,
            financing=resolved.case.financing,
            price_scenario=resolved.case.price_scenario,
            target_price_eur_mwh=None,
        )
        try:
            other = resolve_case(bundle, comparison_case, {})
            metrics = _metrics(other)
        except Exception:
            continue
        technology_items.append(
            _item(
                technology_preset.id,
                technology_preset.short_name.en,
                technology_preset.short_name.it,
                metrics,
                tag=technology_preset.overnight_cost_eur_kw.tag.value,
                detail_en=(
                    f"Reference class n={technology_preset.reference_class.sample_size}; preset "
                    "defaults, same financing and price scenario."
                ),
                detail_it=(
                    f"Classe di riferimento n={technology_preset.reference_class.sample_size}; "
                    "default del preset, stesso finanziamento e scenario di prezzo."
                ),
            )
        )

    alternative = bundle.alternative
    alt_lcoe = alternative.lcoe_eur_mwh.central
    firming = alternative.firming_adder_eur_mwh.central
    alt_total = alt_lcoe + firming
    emissions_avoided = (
        alternative.emission_factor_t_per_mwh.central
        - alternative.nuclear_emission_factor_t_per_mwh.central
    )
    abatement = (
        (current["lcoe"] - alt_total) / emissions_avoided
        if emissions_avoided > 0
        else float("nan")
    )
    nuclear_item = _item(
        "nuclear",
        "Nuclear case (median)",
        "Caso nucleare (mediana)",
        current,
        tag=resolved.technology.overnight_cost_eur_kw.tag.value,
        detail_en="Current case, deterministic median inputs.",
        detail_it="Caso corrente, input mediani deterministici.",
    )
    alternative_item = _item(
        "alternative",
        alternative.label.en,
        alternative.label.it,
        {
            # Base LCOE only: the UI stacks the firming adder explicitly. Total
            # alternative LCOE (base + adder) is used for the abatement calculation.
            "lcoe": alt_lcoe,
            "npv": 0.0,
            "irr": float("nan"),
            "peak": 0.0,
            "wacc": resolved.discount_rate,
        },
        tag=alternative.lcoe_eur_mwh.tag.value,
        detail_en=(
            "Simplified LCOE plus firming adder; no project cash-flow, NPV or IRR is "
            "modelled for the alternative portfolio."
        ),
        detail_it=(
            "LCOE semplificato più addizionale di firming; per il portafoglio "
            "alternativo non sono modellati cash flow, VAN o IRR."
        ),
    )

    return {
        "financing": financing_items,
        "technology": technology_items,
        "alternative": {
            "nuclear": nuclear_item,
            "alternative": alternative_item,
            "firming_adder_eur_mwh": firming,
            "emissions_avoided_t_per_mwh": emissions_avoided,
            "abatement_cost_eur_t": (
                float(abatement) if math.isfinite(abatement) else None
            ),
            "note": {
                "en": alternative.note.en,
                "it": alternative.note.it,
            },
        },
    }
