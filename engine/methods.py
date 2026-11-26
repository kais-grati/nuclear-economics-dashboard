"""Single source for the equations and assumptions rendered on the Methods screen."""

from __future__ import annotations

from typing import cast

from engine.models import LocalizedText

BANNER = LocalizedText(
    en=(
        "Assumes unrestricted authorization and political stability. Results are "
        "conditional screening estimates, not forecasts."
    ),
    it=(
        "Assume autorizzazione senza vincoli e stabilità politica. I risultati sono "
        "stime condizionali di screening, non previsioni."
    ),
)

EQUATIONS: list[dict[str, object]] = [
    {
        "id": "wacc",
        "title": LocalizedText(en="Real WACC", it="WACC reale"),
        "equation": "r = w_d · r_d · (1 − τ) + w_e · r_e",
        "note": LocalizedText(
            en="τ = 0 in v1 (pre-tax screen). All rates are real and all money is constant 2026 EUR.",
            it="τ = 0 nella v1 (screening pre-imposte). Tutti i tassi sono reali e gli importi sono in EUR costanti 2026.",
        ),
    },
    {
        "id": "energy",
        "title": LocalizedText(en="Annual output", it="Produzione annua"),
        "equation": "E_y = P_MW · 8760 · CF_y",
        "note": LocalizedText(
            en="CF ramps from a start value to the steady-state value over the ramp period.",
            it="Il fattore di carico cresce dal valore iniziale a quello a regime nel periodo di ramp-up.",
        ),
    },
    {
        "id": "lcoe",
        "title": LocalizedText(en="Levelised cost", it="Costo livellato"),
        "equation": (
            "LCOE = Σ_t (K_t + D_t + M_t + F_t + W_t)(1+r)^−t\n"
            "       / Σ_t E_t (1+r)^−t"
        ),
        "note": LocalizedText(
            en="Capital, development, O&M, fuel and decommissioning provisions are in the numerator. The denominator is discounted output.",
            it="Capitale, sviluppo, O&M, combustibile e accantonamenti sono al numeratore. Il denominatore è la produzione attualizzata.",
        ),
    },
    {
        "id": "linearity",
        "title": LocalizedText(en="Exact cost break-even", it="Break-even esatto del costo"),
        "equation": "LCOE = a + b · C_ovn      C* = (P_target − a) / b",
        "note": LocalizedText(
            en="For fixed schedule, discount rate and capacity factor, LCOE is linear in overnight cost. No root-finding is used for this driver.",
            it="A parità di calendario, tasso di sconto e fattore di carico, il LCOE è lineare nel costo overnight. Per questo driver non si usa ricerca numerica.",
        ),
    },
    {
        "id": "npv",
        "title": LocalizedText(en="Net present value", it="Valore attuale netto"),
        "equation": (
            "NPV = Σ_t [ E_t · κ · p_t + V_cap − M_t − F_t − W_t − K_t − D_t ] (1+r)^−t"
        ),
        "note": LocalizedText(
            en="Capacity value is optional. Tax and debt service are excluded from project cash flow; financing enters through the WACC.",
            it="Il valore della capacità è opzionale. Imposte e servizio del debito sono esclusi dal cash flow di progetto; il finanziamento entra tramite il WACC.",
        ),
    },
    {
        "id": "irr",
        "title": LocalizedText(en="Internal rate of return", it="Tasso interno di rendimento"),
        "equation": "find irr such that NPV(irr) = 0",
        "note": LocalizedText(
            en="The engine uses annual net cash-flow buckets. If there is no sign change, IRR is reported as undefined and excluded from the reported median; the undefined share is shown.",
            it="Il motore usa flussi netti annuali. Se non c'è cambio di segno, l'IRR è indefinito ed escluso dalla mediana; la quota di casi indefiniti è mostrata.",
        ),
    },
    {
        "id": "peak",
        "title": LocalizedText(en="Peak funding need", it="Fabbisogno massimo di cassa"),
        "equation": "Peak = max(0, −min_t Σ_{s≤t} NCF_s)",
        "note": LocalizedText(
            en="This is the deepest cumulative project cash outflow before the position improves. It excludes financing receipts.",
            it="È il massimo deficit cumulato di cassa di progetto prima del miglioramento. Esclude gli incassi da finanziamento.",
        ),
    },
    {
        "id": "abatement",
        "title": LocalizedText(en="Abatement cost", it="Costo di abbattimento"),
        "equation": (
            "AC = (LCOE_nuclear − (LCOE_alt + firming_adder))\n"
            "     / (EF_alt − EF_nuclear)"
        ),
        "note": LocalizedText(
            en="The alternative is a simplified parameterised LCOE, not a dispatch or portfolio model.",
            it="L'alternativa è un LCOE parametrico semplificato, non un modello di dispacciamento o di portafoglio.",
        ),
    },
    {
        "id": "correlation",
        "title": LocalizedText(en="Correlated sampling", it="Campionamento correlato"),
        "equation": "ln C, ln T_build, ln T_lic ~ N(0, Σ),  z = L · ε,  L Lᵀ = Σ",
        "note": LocalizedText(
            en="A Cholesky factor imposes the declared correlations. Scrambled Sobol points are transformed and the seed is fixed for reproducibility.",
            it="Un fattore di Cholesky impone le correlazioni dichiarate. I punti Sobol scramblati sono trasformati e il seed è fisso per la riproducibilità.",
        ),
    },
    {
        "id": "discounting",
        "title": LocalizedText(en="Discounting convention", it="Convenzione di attualizzazione"),
        "equation": "r_m = (1+r)^(1/12) − 1",
        "note": LocalizedText(
            en="Cash flows are bucketed annually for performance; discounting is monthly-compounded at each payment window. This is disclosed as a v1 implementation decision.",
            it="I flussi sono aggregati annualmente per efficienza; l'attualizzazione è composta mensilmente su ogni finestra di pagamento. È una scelta implementativa v1 dichiarata.",
        ),
    },
]

ASSUMPTIONS: list[dict[str, object]] = [
    {
        "id": "scope",
        "text": LocalizedText(
            en="Unrestricted authorization and political stability are assumed. Political, referendum and regulatory-design risk are outside v1.",
            it="Si assume autorizzazione senza vincoli e stabilità politica. Rischio politico, referendum e disegno regolatorio sono fuori dalla v1.",
        ),
    },
    {
        "id": "real",
        "text": LocalizedText(
            en="All values are real 2026 EUR. The project is screened before tax and before financing cash-flow effects.",
            it="Tutti i valori sono EUR reali 2026. Il progetto è valutato prima delle imposte e degli effetti di cassa del finanziamento.",
        ),
    },
    {
        "id": "site",
        "text": LocalizedText(
            en="Site scores frame context only. They do not change costs; the explicit siting multiplier is the only siting cost lever.",
            it="I punteggi di sito sono solo contesto. Non modificano i costi; il moltiplicatore esplicito è l'unica leva di costo di sito.",
        ),
    },
    {
        "id": "not-forecast",
        "text": LocalizedText(
            en="No ML model is trained. Every output is traceable to the equations above, the data version and the seed.",
            it="Nessun modello ML è addestrato. Ogni risultato è riconducibile alle equazioni, alla versione dati e al seed.",
        ),
    },
    {
        "id": "lambda",
        "text": LocalizedText(
            en="A cancellation hazard λ (default 0) is reserved for v2 and is not exposed. In v1 every post-decision cash flow is modelled unconditionally.",
            it="Un rischio di cancellazione λ (default 0) è riservato alla v2 e non è esposto. Nella v1 tutti i flussi successivi alla decisione sono modellati senza condizionamenti.",
        ),
    },
]


def methods_payload() -> dict[str, object]:
    return {
        "banner": BANNER.model_dump(),
        "equations": [
            {
                "id": item["id"],
                "title": cast(LocalizedText, item["title"]).model_dump(),
                "equation": item["equation"],
                "note": cast(LocalizedText, item["note"]).model_dump(),
            }
            for item in EQUATIONS
        ],
        "assumptions": [
            {"id": item["id"], "text": cast(LocalizedText, item["text"]).model_dump()}
            for item in ASSUMPTIONS
        ],
    }
