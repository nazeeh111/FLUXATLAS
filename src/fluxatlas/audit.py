"""Numerical replay of the retained study. Never launches a transport solver."""
from __future__ import annotations

from hashlib import sha256
from io import BytesIO
import json
import math
from pathlib import Path

import numpy as np

from .artifacts import SHAPE, UNITS
from .config import Experiment, X_EDGES, Y_EDGES
from .model import FrozenSurrogate

# The audit describes only the published snapshot. Recomputed experiments
# remain useful with the normal predict and compare workflows.
RETAINED = {
    "data/fields.npz": "d61f0b85ae6a366fc8de23904f975c91243c94654539d9e0bc561320f247a3a6",
    "data/model.npz": "a5af41901998e85cff727de7d6ee051a8026d3558f69c22f0894a43d398f58cd",
    "data/design.json": "0fb8ccd22ee4a5bec11fcae1df905cc0d05001b9f2c599b019d46acc90071b66",
    "data/reference-metadata.json": "f730c454a0986dbf63074f3e4f3adf28b440aed3cdc4b4c2eee156e2ba75a0fd",
    "data/dataset-info.json": "55f16d325c779cd1a37d0fbe04bb3d58e71995413637b57dbdcf88beea0ba230",
    "web/atlas.json": "61fb3a81f319351f3d576280e23649edd6bb5ff90455373ab2767b532646fd9f",
}


def _match(condition, label):
    if not condition:
        raise ValueError(f"Retained study mismatch in {label}. Restore the archived files or use compare for new data.")


def _close(actual, expected, label):
    _match(np.shape(actual) == np.shape(expected)
           and np.allclose(actual, expected, rtol=1e-9, atol=1e-13), label)


def _summary(prediction, reference, halfwidth):
    """Count individual values and whole fields separately, without pooling splits."""
    inside = abs(prediction - reference) <= halfwidth
    norm = np.linalg.norm(reference, axis=1)
    _match(np.all(norm > 0), "nonzero reference norms")
    return {
        "fields_inside": int(inside.all(axis=1).sum()), "fields": len(inside),
        "cells_inside": int(inside.sum()), "cells": inside.size,
        "misses_by_group": dict(zip(("slow", "fast"),
                                    (~inside).reshape(-1, 2, 480).sum(axis=(0, 2)).tolist(), strict=True)),
        "mean_relative_l2": float(np.mean(np.linalg.norm(prediction-reference, axis=1) / norm)),
        "mean_halfwidth_over_mean_reference": float(halfwidth.mean() / reference.mean()),
    }


def audit_archive(root):
    """Check six source identities, replay calibration and compare all 36 archived cases."""
    root = Path(root)

    def read(name):
        payload = (root / name).read_bytes()
        _match(sha256(payload).hexdigest() == RETAINED[name], name)
        return payload

    atlas = json.loads(read("web/atlas.json"))
    design = json.loads(read("data/design.json"))
    sources = json.loads(read("data/reference-metadata.json"))
    info = json.loads(read("data/dataset-info.json"))
    with np.load(BytesIO(read("data/fields.npz")), allow_pickle=False) as fields:
        x, high, stderr = fields["x"], fields["high"], fields["stderr"]
    model = FrozenSurrogate(root / "data/model.npz")
    _match(model.sha256 == RETAINED["data/model.npz"], "data/model.npz")
    _match(atlas["grid"]["shape"] == list(SHAPE) and atlas["units"] == UNITS
           and atlas["grid"]["x_edges"] == X_EDGES.tolist()
           and atlas["grid"]["y_edges"] == Y_EDGES.tolist(), "display grid or units")

    splits = {name: [i for i, row in enumerate(design) if row["split"] == name]
              for name in ("pool", "calibration", "test", "ood")}
    _match(all(len(ids) == info[name] for name, ids in splits.items()), "split sizes")
    _match(len({item["high_seed"] for item in design}) == len(design), "reference seeds")
    for i, (item, source) in enumerate(zip(design, sources, strict=True)):
        _match(source["config"] == item["config"] and source["seed"] == item["high_seed"]
               and source["histories"] == info["high_histories_each"], item["id"])
        _match(np.array_equal(Experiment(**item["config"]).vector(), x[i]), item["id"])
    _match(np.array_equal(model.state["x_train"], x[splits["pool"]]), "training pool")
    _match(np.array_equal(model.state["low_x"], x[splits["pool"]]), "low-fidelity pool")

    calibration = atlas["benchmark"]["calibration"]
    reserved = splits["calibration"]
    prediction, raw_scale = model.predict(x[reserved], calibrated=False)
    _match(np.all(raw_scale > 0), "calibration scales")
    scores = (abs(high[reserved] - prediction) / raw_scale).max(axis=1)
    _close(scores, calibration["scores"], "reserved scores")
    target = 1 - float(model.state["alpha"])
    rank = math.ceil((len(scores) + 1) * target)
    _match(calibration["n"] == len(scores) and calibration["target_simultaneous_coverage"] == target
           and 1 <= rank <= len(scores), "calibration rank")
    factor = float(np.sort(scores)[rank - 1])
    _close(factor, model.calibration_factor, "loaded interval multiplier")
    _close(factor, calibration["factor"], "published interval multiplier")

    cases = atlas["cases"]
    indices = splits["test"] + splits["ood"]
    estimates, widths = model.predict(x[indices])
    for j, (index, case) in enumerate(zip(indices, cases, strict=True)):
        record = design[index]
        _match(case["id"] == record["id"] and case["config"] == record["config"]
               and case["split"] == record["split"] and case["seed"] == record["high_seed"]
               and case["histories"] == info["high_histories_each"], record["id"])
        for key, actual in (("reference", high[index]), ("stderr", stderr[index]),
                            ("prediction", estimates[j]), ("uncertainty", widths[j])):
            _close(actual.reshape(2, -1), case[key], f"{case['id']} {key}")

    result = {
        "schema": "fluxatlas-archive-audit-1", "source_sha256": RETAINED.copy(),
        "calibration": {"reserved_fields": len(scores), "target": target, "rank_one_based": rank,
                        "factor": factor, "max_score_difference": float(max(abs(scores-calibration["scores"])))},
        "checks": {"cases": len(cases), "rtol": 1e-9, "atol": 1e-13},
        "scope": "Frozen-weight replay against finite-history synthetic estimates. No new transport, "
                 "physical measurement, safety bound or coverage claim outside the calibration family.",
    }
    n = len(splits["test"])
    for key, rows in (("test", slice(0, n)), ("ood", slice(n, None))):
        summary = _summary(estimates[rows], high[splits[key]], widths[rows])
        recorded = atlas["benchmark"]["models"][0] if key == "test" else atlas["benchmark"]["ood"]
        for actual, name in ((summary["mean_relative_l2"], "relative_l2"),
                             (summary["fields_inside"]/summary["fields"], "simultaneous_field_coverage"),
                             (summary["cells_inside"]/summary["cells"], "coverage"),
                             (summary["mean_halfwidth_over_mean_reference"], "mean_interval_halfwidth_over_mean_flux")):
            _close(actual, recorded[name], f"{key} {name}")
        result[key] = {**summary, "within_calibration_family": key == "test"}
    return result
