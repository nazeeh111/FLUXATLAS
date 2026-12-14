"""Replay saved arrays only. No OpenMC runtime, new histories or fitting."""
import json
import shutil

import numpy as np
import pytest

from fluxatlas.artifacts import SHAPE, compare_fields, save_prediction
from fluxatlas.audit import RETAINED, _summary, audit_archive
from fluxatlas.cli import project_root
from fluxatlas.config import Experiment
from fluxatlas.model import FrozenSurrogate


def test_frozen_study_reconciles_all_cases_and_counts():
    result = audit_archive(project_root())
    assert result["checks"]["cases"] == 36
    assert result["calibration"]["rank_one_based"] == 23
    assert result["calibration"]["factor"] == pytest.approx(16.06325717545)
    assert result["calibration"]["max_score_difference"] < 1e-8
    inside, shifted = result["test"], result["ood"]
    assert inside["fields_inside"] == inside["fields"] == 24
    assert inside["cells_inside"] == inside["cells"] == 23040
    assert inside["mean_halfwidth_over_mean_reference"] == pytest.approx(1.94877723)
    assert shifted["within_calibration_family"] is False
    assert (shifted["fields_inside"], shifted["fields"]) == (4, 12)
    assert (shifted["cells_inside"], shifted["cells"]) == (11136, 11520)
    assert shifted["misses_by_group"] == {"slow": 173, "fast": 211}
    json.dumps(result, allow_nan=False)


def test_changed_display_is_refused_even_if_numbers_are_plausible(tmp_path):
    source = project_root()
    (tmp_path / "web").mkdir()
    atlas = json.loads((source / "web/atlas.json").read_text())
    atlas["cases"][0]["metrics"]["relative_l2"] = 0.
    (tmp_path / "web/atlas.json").write_text(json.dumps(atlas))
    with pytest.raises(ValueError, match="atlas.json"):
        audit_archive(tmp_path)


def test_fresh_calibration_is_checked_independent_of_file_hashes(monkeypatch):
    predict = FrozenSurrogate.predict
    def changed(self, x, calibrated=True):
        mean, scale = predict(self, x, calibrated)
        return mean, scale if calibrated else scale * 2
    monkeypatch.setattr(FrozenSurrogate, "predict", changed)
    with pytest.raises(ValueError, match="reserved scores"):
        audit_archive(project_root())


def test_only_one_of_960_values_can_defeat_the_simultaneous_interval():
    reference = np.ones((1, 960))
    prediction = np.ones_like(reference)
    prediction[0, 500] += .25
    result = _summary(prediction, reference, np.full_like(reference, .1))
    assert result["cells_inside"] == 959 and result["fields_inside"] == 0
    assert result["misses_by_group"] == {"slow": 0, "fast": 1}


def test_summed_map_cancellation_does_not_erase_group_misses(tmp_path):
    reference = tmp_path / "field.npz"
    source = project_root() / "examples/reference/018aaf1e873bfacdc6f5"
    shutil.copyfile(source / "metadata.json", tmp_path / "metadata.json")
    np.savez_compressed(reference, mean=np.ones(SHAPE), stderr=np.zeros(SHAPE))
    prediction = np.ones(SHAPE)
    prediction[0, 0, 0] += .25
    prediction[1, 0, 0] -= .25
    path = tmp_path / "prediction.npz"
    save_prediction(path, Experiment(), prediction, np.full(SHAPE, .125), RETAINED["data/model.npz"], False)
    result = compare_fields(path, reference)
    assert result["sum_map_relative_l2"] == 0 and result["relative_l2"] > 0
    assert result["interval_counts"]["cells_inside"] == 958
    assert result["interval_counts"]["mean_halfwidth_over_mean_reference"] == .125
    assert all(group["misses"] == 1 for group in result["interval_counts_by_group"].values())
    assert not result["whole_field_interval_covered"]
