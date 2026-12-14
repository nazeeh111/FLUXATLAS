<p align="left"><img src="web/mark.svg" width="58" alt="FluxAtlas mark"></p>

# FluxAtlas

**Compare particle-transport simulations with learned radiation fields.**

Inspect saved OpenMC results beside a trained spatial surrogate, including their errors and uncertainty. The educational shielding examples use synthetic materials; new transport calculations run in the local OpenMC environment.

<picture>
  <source media="(max-width: 600px)" srcset="docs/presentation/group-error-mobile.png">
  <img src="docs/presentation/group-error.png" alt="All slow and fast field cells: retained OpenMC reference, fresh frozen-weight prediction and signed difference. Combined error 5.56% hides 21.66% slow-group error; fields and signed errors use shared scales." width="100%">
</picture>

**5.56% overall. 21.66% in the slow group.** The first archived case exposes why one aggregate is not enough. Export its configuration, query the retained weights and reopen the numerical comparison. Wide intervals cover this field; that alone does not make them useful. [Follow the actual workflow and inspect every cell](docs/presentation/README.md).

<details>
<summary>Recorded observatory overview</summary>

![Recorded FluxAtlas observatory showing retained archive case test-120](media/observatory-current.png)

[Capture provenance](media/observatory-current.md) · Retained independent reference, educational synthetic data; no new OpenMC execution.

</details>

[Open the observatory](https://nazeeh111.github.io/FLUXATLAS/) · [Technical report](docs/technical-report.md) · [Reproduce the experiments](docs/reproducibility.md) · [Research foundations](docs/research-foundations.md) · [Launch film](media/brag.mp4) · [Versioned release](https://github.com/nazeeh111/FLUXATLAS/releases/tag/v0.1.0)

This checkout is **0.1.1.dev0**, an unreleased product successor. The versioned
release link retains the original 0.1.0 downloads and scientific record. Model
weights, reference fields, calibration and study results retain their original
identities; the CLI reports the installed software generation separately.

## Explore without a solver

Inspect the saved archive in the [public observatory](https://nazeeh111.github.io/FLUXATLAS/),
or serve the same files from a complete checkout with Python alone:

```bash
git clone https://github.com/nazeeh111/FLUXATLAS.git
cd FLUXATLAS
python3 -m http.server 8765 --bind 127.0.0.1 --directory web
# Open http://127.0.0.1:8765
```

Archive replay displays retained results. Moving geometry controls previews a
configuration; the field maps remain attached to the prior computation until a
new model query or reference run succeeds. Static replay produces neither.
The plotted field is volume-mean scalar flux per source particle, not dose;
geometry uses synthetic materials.

## Which interval covered the whole field?

Use **Total** for the summed map. The two-group error keeps all 960
values separate, so opposing group errors cannot cancel. On `test-120`
the sum-map error is **6.67%**, compared with **5.56%** across both
groups and **21.66%** in Slow. Select **Slow** or **Fast** to inspect a
single group and its 480 cells. **Inspect cell** supports arrow keys.
**Next interval miss** moves to an exception in the selected view.

| Archived split | Cells inside | Entire fields inside | Mean half-width / mean reference |
|---|---:|---:|---:|
| Held out within the calibration family | 23,040 / 23,040 | 24 / 24 | 1.95 |
| Outside calibration | 11,136 / 11,520 | 4 / 12 | 1.36 |

A field counts as inside only if **every** cell in **both** groups
lies inside. The broad intervals matter when interpreting 24/24.
Outside calibration, 96.67% cell inclusion coexists with eight missed
fields. Those probes carry no coverage guarantee.
[Reproduce the archived counts](docs/reproducibility.md#replay-the-retained-calibration).

## Query the retained weights and compare saved fields

Install from a complete checkout with `python3 -m pip install .`, or install a built wheel with
`python3 -m pip install /path/to/fluxatlas.whl` (use the actual wheel filename).
Then run the following commands from any directory:

```bash
fluxatlas --version
fluxatlas audit --output archived-study.json
fluxatlas predict --output my-prediction.npz
fluxatlas compare --prediction my-prediction.npz \
  --example-reference \
  --output comparison.json
fluxatlas serve
```

The wheel includes
the default experiment’s reference field and its metadata alongside the model
and observatory. To compare a different experiment, pass `--reference PATH`
and keep its `metadata.json` alongside the field. The comparison checks the
configuration, grid and units for either input.

The observatory's **Export configuration** JSON can be passed directly to
`fluxatlas predict --config exported-configuration.json --output new-field.npz`.
The existing schema-1 envelope must contain its complete experiment configuration;
unknown versions and malformed envelopes are refused. Bare parameter objects
remain supported, including partial CLI configurations with documented defaults.
Only the experiment parameters become model inputs. Prior reference seeds,
history counts and provenance stay in the original JSON; importing them does not
replay an OpenMC run or authenticate a reference. The original file is untouched.

Open the exact URL printed by `serve`, normally http://127.0.0.1:8765. It opens no
browser automatically. `--port 0` selects an available port; Ctrl-C stops that
server. The interface distinguishes trained-model queries from OpenMC
availability, and disables unavailable computation controls. `/api/status` reports
the software version and loaded weight hash. Those hashes identify bytes; they
do not authenticate an artifact or identify every implementation dependency.

Prediction creates a numeric-only NPZ with complete configuration, fixed grid,
energy order, units, interval scope and the hash of the exact loaded weights.
Comparison checks those contracts against the saved field and adjacent metadata
before reporting errors and interval diagnostics. Neither command retrains a
model or executes a solver. Choose fresh output paths: existing predictions and
comparison files are refused. A single saved-field comparison is not a new
uncertainty-calibration study.

## New transport calculations and expert workflows

New independent references require the separate OpenMC executable and Python
module. The complete local laboratory environment remains:

```bash
micromamba create -f environment.yml
micromamba activate fluxatlas
pip install -e .
fluxatlas serve
```

Only an OpenMC-supported environment can run a new reference. The examples use
synthetic multigroup materials and need no external nuclear-data download.
Existing explicit commands remain available:

```bash
fluxatlas example --output my-reference --particles 1000
fluxatlas validate --output benchmarks/physics --cache .cache/fluxatlas
```

Generate, train and validation commands are expert study workflows, separate
from frozen-weight inference. Reproduction details and the original environment
are in [the reproducibility guide](docs/reproducibility.md). The recorded
0.1.0 release remains a historical generation rather than a package of these
new development changes.

## The scientific record

The final protocol uses a 96-configuration training pool, 24 fresh calibration configurations, 24 fresh in-domain tests and 12 held-out window geometries. High/low precision runs use independent seeds and 40,000/8,000 histories. A five-member optimized neural residual ensemble is compared against interpolation, POD/kernel regression, raw and hybrid high-only networks, the analytical beam and a low-fidelity ablation. Acquisition is repeated over three seeds at equal charged history budgets; separately recorded computational caps expose wall-time costs.

The technical report includes actual errors, calibrated interval coverage and width, runtime, energy-group results, convergence, baselines and failure cases. The initial direct-field model failed on the narrow moving beam; its genuine data and results are retained. A fresh final test design was generated after the hybrid revision. The release makes no general claim that neural models or active selection always win.

![Independent physics validation](docs/figures/physics-checks.png)

![Held-out model comparison](docs/figures/baselines.png)

![Active versus random acquisition](docs/figures/active-learning.png)

## Inside the laboratory

- **Independent transport:** validated geometry, original two-group macroscopic data, track-length mesh tallies, batch standard errors, exact seeds and source normalization.
- **Trained spatial surrogate:** analytical uncollided component, training-only POD basis, low-precision field map and bootstrapped neural corrections. Numeric-only model weights load without pickle.
- **Uncertainty study:** reserved-geometry 90% simultaneous field intervals against independent Monte Carlo estimates, plus explicit geometry-family OOD gates.
- **Observatory:** spatial/energy maps, paired reference/model fields, masked error/SE diagnostics, interval maps, interactive 3D geometry, acquisition sequences and CSV/JSON downloads.
- **Reproduction:** Python package/CLI/local API, original datasets, scripts, tests, CI, technical report, editable diagrams and an authentic product film.

![Architecture](docs/architecture.svg)

## Scope and limits

The supported experiment is a fixed 24×20 mesh with one simplified non-fissioning shield family and a collimated two-energy neutron source. Lengths are cm; the displayed field is volume-mean scalar flux in **cm⁻² per source particle**. Synthetic coefficients do not represent concrete, lead, water or another real engineering material. Reflective z boundaries make this an educational extruded problem.

The model is a fixed-grid spatial surrogate, not a demonstrated resolution-independent neural operator. Intervals describe coverage of finite-history simulation estimates within the supported domain. Window geometry is a labeled failure probe. There is no dose or dose-rate output, physical measurement, CAD execution, continuous-energy validation, professional certification, or suitability claim for reactor operation, regulatory calculations or safety analysis.

## Source map

| Location | Purpose |
|---|---|
| `src/fluxatlas/transport.py` | Synthetic MG data and independent OpenMC adapter |
| `src/fluxatlas/ballistic.py` | Exact supported-family uncollided beam |
| `src/fluxatlas/model.py` | Neural/POD models, calibration, safe numeric weight export |
| `src/fluxatlas/study.py` | Fixed comparison and acquisition protocol |
| `data/` | Final split, fields, uncertainty, metadata and trained weights |
| `benchmarks/` | Actual physics/model results and exploratory failure archive |
| `web/` | Dependency-free observatory |
| `docs/` | Methods, reproducibility, limitations and generated figures |
| `media/` | Genuine screenshots, film and editable composition |

## License

Original code, synthetic data and branding use [MIT](LICENSE). See [dependency terms and data provenance](docs/licensing.md).
