# Contributing to PlanarLinkModelAnalysis

## Report
Open an issue with version, browser or Node version, minimal assembly JSON, reproducible steps, expected and actual solver behavior, and units. Remove confidential geometry and data. Do not attach credentials, private data or generated binaries.

## Develop
Clone the repo and serve its root using `python -m http.server 8080`. No build step is needed for the workbench. Use a feature branch; preserve script order and model schema compatibility. The solver is shared by browser, worker and terminal execution; change equations only in the numerical core, not in the UI.

## Verification
- Run the built-in Results → Verify gate and the smallest reproducible example before/after.
- For a numerical patch, supply independent analytic or numerical reference data, residuals, units, tolerances and failure cases. Do not treat a missing reaction as zero.
- For interaction patches, check pointer picking, overlays, typed fields, cancellation, history, keyboard navigation, and file-origin fallback.
- For documentation, update the Markdown source then regenerate the static manual with `python tools/build_docs.py` (requires Pandoc only at build time).
- Run the headless command for the same model and compare browser output when applicable; do not claim validation for systems not exercised.

Submit focused changes and state limitations. Public source contains runtime code, reproducible tooling and public documentation, not private models, user data, generated archives or internal agent files.

By contributing, you agree your contribution is distributed under the repository's MIT license.
