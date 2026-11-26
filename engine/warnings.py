"""Warnings surfaced beside results. Warnings never change the underlying numbers."""

from __future__ import annotations

from engine.models import LocalizedText
from engine.resolve import ResolvedCase


def _warning(
    code: str,
    severity: str,
    en: str,
    it: str,
) -> dict[str, object]:
    return {
        "code": code,
        "severity": severity,
        "message": LocalizedText(en=en, it=it).model_dump(),
    }


def build_warnings(
    resolved: ResolvedCase,
    *,
    a_share: float,
    confidence_threshold: float,
) -> list[dict[str, object]]:
    warnings: list[dict[str, object]] = []
    placeholders = [
        key
        for key, parameter in resolved.parameters.items()
        if parameter.status.value == "placeholder"
    ]
    if placeholders:
        warnings.append(
            _warning(
                "development_placeholder",
                "critical",
                "This case contains development-only placeholder inputs: "
                + ", ".join(sorted(placeholders))
                + ". Release is blocked until every value is sourced.",
                "Questo caso contiene input segnaposto solo per sviluppo: "
                + ", ".join(sorted(placeholders))
                + ". Il rilascio è bloccato finché ogni valore non è documentato.",
            )
        )

    reference = resolved.technology.reference_class
    if reference.sample_size < 8:
        warnings.append(
            _warning(
                "small_reference_sample",
                "warning",
                f"The {reference.name.en.lower()} reference class has only "
                f"{reference.sample_size} completed projects. Treat the distribution as "
                "indicative; small-sample risk cannot be fully captured.",
                f"La classe di riferimento {reference.name.it.lower()} ha solo "
                f"{reference.sample_size} progetti completati. Trattare la distribuzione "
                "come indicativa; il rischio di piccolo campione non è catturato del tutto.",
            )
        )

    for index, warning in enumerate(resolved.technology.warnings):
        warnings.append(
            _warning(
                f"technology_{resolved.technology.id}_{index}",
                "info",
                warning.en,
                warning.it,
            )
        )

    if a_share > confidence_threshold:
        warnings.append(
            _warning(
                "low_data_confidence",
                "warning",
                f"Assumed inputs account for {a_share:.0%} of modelled NPV variance "
                f"(threshold {confidence_threshold:.0%}). The result depends mostly on "
                "assumptions rather than measured evidence.",
                f"Gli input assunti spiegano il {a_share:.0%} della varianza del VAN "
                f"modellato (soglia {confidence_threshold:.0%}). Il risultato dipende "
                "soprattutto da ipotesi, non da evidenza misurata.",
            )
        )

    warnings.append(
        _warning(
            "scope_boundary",
            "info",
            "Excluded from v1: political, referendum and regulatory-design risk; "
            "site-specific engineering; grid dispatch; tax; cancellation hazard.",
            "Esclusi dalla v1: rischio politico, referendum e disegno regolatorio; "
            "ingegneria specifica di sito; dispacciamento di rete; imposte; rischio di "
            "cancellazione.",
        )
    )
    return warnings
