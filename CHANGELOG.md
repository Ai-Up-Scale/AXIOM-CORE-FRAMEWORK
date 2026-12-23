# Changelog — Axiom Core Framework

All notable changes to the headless **Axiom Core Framework** (`axiom-core-framework`) are documented in this file.

## [1.2.0-alpha] — 2026-12-23
### Fixed
- **Honest Allostatic Module Gating (`src/AxiomCore.js`)**: Removed the hidden shortcut in `_step3_Think` that silently enabled allostatic damping whenever `mode === 'headless' && enforceConstraints && activeCapacityScore <= 75.0` even when `allostatic` was disabled.
- **Core Module Collapse (`src/AxiomCore.js`, `axioms/SelfMaintenance.js`)**: Missing any of the 11 core invariant modules now collapses `activeCapacityScore` and `spectralPhi` to `0`, sets `coreCollapsed = true`, and triggers `CRITICAL` (`CORE_MODULE_COLLAPSE`) in Step 17.
- **Deterministic XOR Shedding (`src/AxiomCore.js`)**: `enableAllFlavorModules()` now respects `enforceConstraints` (`124.0` pts when `false`) and deterministically resolves XOR pairs toward the higher-weight module (`117.0` pts when `true`) regardless of pre-existing insertion order.
- **Full Belief Vector Recovery (`src/AxiomCore.js`)**: Step 4 (`episodic_sim`) now restores the entire `internalBeliefs.mu` vector instead of only `mu[0]`.
- **Context & Empathy Integration (`src/AxiomCore.js`, `axioms/GlobalDistress.js`)**: `tick(sensorData, context)` now applies `coordinates`, `collisionDensity`, `goalDistance`, and evaluates `GlobalDistress` over `context.neighborhood`. Default `distressThreshold` lowered from `80.0` to `2.5` to match realistic FE deltas.
- **Stigmergy Snapshot Immutability & Decay (`axioms/Stigmergy.js`, `src/AxiomCore.js`)**: `dropBreadcrumb()` now clones coordinates so later position updates cannot mutate historical breadcrumbs, and Step 11 now invokes `decayTrails()`.
- **Numerical Guards (`src/FreeEnergyMath.js`, `src/GenerativeModel.js`, `axioms/HistoricalAdaptability.js`)**: Guarded against `NaN`, `Infinity`, non-numeric inputs, and zero-capacity divisions; clamped `calculateKLDivergence` at `>= 0`; used `structuredClone` in `HistoricalAdaptability.storeTrace()`.
- **HSML Payload Parity (`src/AxiomCore.js`)**: `toSpatialWebPayload()` now includes `version: "1.2.0-alpha"`, `coreCollapsed`, and `activeModules` (`{ core, flavor }`), matching `docs/architecture.md`.

### Changed
- **Test Suite (`tests/fesf_benchmarks.test.js`)**: Expanded from 12 to 16 tests with a deterministic Mulberry32 PRNG for Pillar 1, explicit `allostatic: true` enabling, and regression coverage for every fix above.
- **Docs (`README.md`, `docs/architecture.md`)**: Updated version to `1.2.0-alpha` (`v1.2.0-ALPHA`), clean demo URLs (`/demo`), exact test count (16), and HSML schema docs.

## [1.1.0-alpha] — Prior Release
- Aligned web prototype badges and documentation with `v1.1-ALPHA` release cycle.
- Added automated FESF benchmarks and spectral $\Phi^*$ gating.

## [1.0.0-alpha] — Initial Release
- Initial headless release of `AxiomCore.js`, `GenerativeModel.js`, `FreeEnergyMath.js`, and the 5 axiom modules.
