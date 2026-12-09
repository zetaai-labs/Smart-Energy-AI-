"""SHAP "Why?" reasons: the 3 features that pushed a machine's failure risk up most,
in plain words ("vibration up 22% in 6 h")."""
from __future__ import annotations

from functools import lru_cache

import numpy as np

from ml.features import FEATURES, describe, to_frame

MIN_IMPACT = 0.05   # log-odds; smaller pushes are noise
MIN_CHANGE = 0.02   # a 2% change from normal is not worth showing


@lru_cache(maxsize=4)
def _explainer(model_id: int, model):
    import shap

    return shap.TreeExplainer(model)


def top_reasons(model, row: dict, now: dict, asset_id: str, k: int = 3) -> list[dict]:
    x = to_frame([row])
    contributions = _explainer(id(model), model).shap_values(x)[0]
    order = np.argsort(contributions)[::-1]
    reasons = []
    for i in order:
        feature, impact, value = FEATURES[i], float(contributions[i]), row[FEATURES[i]]
        if impact < MIN_IMPACT or feature.startswith("type_") or np.isnan(value) or abs(value) < MIN_CHANGE:
            continue
        reasons.append({"feature": feature, "impact": round(impact, 3),
                        "text": describe(feature, value, now, asset_id)})
        if len(reasons) == k:
            break
    return reasons
