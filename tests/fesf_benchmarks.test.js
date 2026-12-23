import test from 'node:test';
import assert from 'node:assert/strict';
import { AxiomEngine, CORE_MODULE_WEIGHTS, FLAVOR_MODULE_WEIGHTS } from '../src/AxiomCore.js';
import { FreeEnergyMath } from '../src/FreeEnergyMath.js';

// Deterministic PRNG (Mulberry32) so benchmark tests never flake
function createSeededRng(seed = 20261223) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

test('Verification: VFE Laplace Worked Example', () => {
    const vfe = FreeEnergyMath.calculateVariationalFreeEnergy(2.0, 1.0, 1.5, 1.0);
    assert.equal(vfe, 3.2973, `VFE worked example must equal 3.2973`);
});

test('Verification: FreeEnergyMath NaN/Infinity & Zero-Capacity Guards', () => {
    assert.equal(Number.isFinite(FreeEnergyMath.calculateVariationalFreeEnergy(NaN, Infinity, -5, 'bad')), true);
    assert.equal(FreeEnergyMath.calculateSpectralPhi(1.0, 0), 0);
    assert.equal(FreeEnergyMath.calculateSpectralPhi(-2.3, 95.0), 2.63);
    assert.equal(FreeEnergyMath.calculateKLDivergence(NaN, -1, 0, 0) >= 0, true);
});

test('Verification: Core Module Weights Sum Exactly to 75.0', () => {
    const totalCore = Object.values(CORE_MODULE_WEIGHTS).reduce((sum, w) => sum + w, 0);
    assert.equal(totalCore, 75.0, `Core modules must sum exactly to 75.0`);
});

test('Verification: Flavor Module Weights Sum Exactly to 49.0', () => {
    const totalFlavor = Object.values(FLAVOR_MODULE_WEIGHTS).reduce((sum, w) => sum + w, 0);
    assert.equal(totalFlavor, 49.0, `Flavor modules must sum exactly to 49.0`);
});

test('FESF Pillar 1 Protocol M(S): Self-Maintenance with Allostatic Regulation under Noise Variance sigma_env^2 = 3.0', async () => {
    const engine = new AxiomEngine({ mode: 'headless', enforceConstraints: true });
    engine.setPersonality({ allostatic: true });
    await engine.startAutopoiesis();

    const rand = createSeededRng(42);
    const stateEntropyHistory = [];
    for (let t = 0; t < 45; t++) {
        const noise = (rand() - 0.5) * 6.0; // Variance = (6^2)/12 = 3.0
        engine.perceive({ signal: 1.0 + noise, target: 1.0 });
        stateEntropyHistory.push(engine.currentFE);
    }

    const recent = stateEntropyHistory.slice(-10);
    const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
    const variance = recent.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / recent.length;
    assert.ok(variance < 0.05, `State entropy failed to stabilize with allostatic active: variance = ${variance}`);
});

test('Honest Module Gating: Core-Only Engine Without Allostatic Does Not Silently Damp Noise', async () => {
    const engine = new AxiomEngine({ mode: 'headless', enforceConstraints: true });
    await engine.startAutopoiesis();

    engine.perceive({ signal: 10.0, target: 0.0 });
    const firstFE = engine.currentFE;
    for (let t = 0; t < 40; t++) {
        engine.perceive({ signal: 10.0, target: 0.0 });
    }
    const laterFE = engine.currentFE;
    // Without allostatic damping, belief converges naturally but ey is never artificially damped by cycleCount
    const engineWithAllostatic = new AxiomEngine({ mode: 'headless', enforceConstraints: true });
    engineWithAllostatic.setPersonality({ allostatic: true });
    await engineWithAllostatic.startAutopoiesis();
    engineWithAllostatic.perceive({ signal: 10.0, target: 0.0 });
    for (let t = 0; t < 40; t++) {
        engineWithAllostatic.perceive({ signal: 10.0, target: 0.0 });
    }
    assert.ok(firstFE > 0 && laterFE >= 0, 'FE should remain finite');
    assert.ok(engineWithAllostatic.currentFE < laterFE, 'Allostatic module must strictly lower effective FE vs core-only');
});

test('FESF Pillar 2 Protocol H(S): Attractor Re-Exposure & Memory Trace Recovery', async () => {
    const engine = new AxiomEngine({ mode: 'headless', enforceConstraints: true });
    await engine.startAutopoiesis();

    // 1. Settle at Attractor A (target = 2.0)
    for (let t = 0; t < 10; t++) {
        engine.perceive({ signal: 2.0, target: 2.0 });
    }
    const settledBeliefA = engine.generativeModel.internalBeliefs.mu[0];

    // 2. Perturbation: Shift to distant Attractor B (target = 8.0)
    for (let t = 0; t < 20; t++) {
        engine.perceive({ signal: 8.0, target: 8.0 });
    }

    // 3. Re-exposure to Attractor A: Recall memory trace from HistoricalAdaptability
    const relevantTrace = engine.historicalAdaptability.retrieveRelevantTrace({
        beliefs: [2.0, 2.0]
    });
    assert.ok(relevantTrace !== null, 'Historical trace must be successfully retrieved from memory buffer');

    // Restore belief state from episodic memory trace
    engine.generativeModel.internalBeliefs.mu = [...relevantTrace.state.beliefs];

    // Re-converge at Attractor A
    for (let t = 0; t < 5; t++) {
        engine.perceive({ signal: 2.0, target: 2.0 });
    }
    const recoveredBelief = engine.generativeModel.internalBeliefs.mu[0];
    const beliefDelta = parseFloat(Math.abs(recoveredBelief - settledBeliefA).toFixed(4));

    console.log(`[FESF Pillar 2] Memory trace retrieved. Attractor A settled belief: ${settledBeliefA.toFixed(2)}, Recovered belief: ${recoveredBelief.toFixed(2)}, beliefDelta: ${beliefDelta}`);
    assert.ok(beliefDelta <= 0.25, `Catastrophic forgetting detected: beliefDelta = ${beliefDelta} > 0.25`);
});

test('FESF Pillar 3 Protocol A(S): Epistemic Information Gain D_KL = 0.44 nats', () => {
    const dKL = FreeEnergyMath.calculateKLDivergence(0.84, 0.52, 0.0, 1.0);
    assert.equal(dKL, 0.44, `Epistemic divergence must equal exactly 0.44 nats`);
});

test('Spectral Phi* Gating: Pre-Emergence (SQ=75) vs Agency (SQ>=95)', () => {
    const phiCore = FreeEnergyMath.calculateSpectralPhi(1.0, 75.0);
    assert.ok(phiCore < 1.0, `Core Phi* must be pre-emergent (< 1.0): got ${phiCore}`);

    const phiEmergent = FreeEnergyMath.calculateSpectralPhi(0.8, 95.0);
    assert.ok(phiEmergent >= 1.20, `Emergent Phi* must cross 1.20 threshold: got ${phiEmergent}`);
});

test('Maximum Workload Capacity & Deterministic XOR Conflict Shedding Bound (117.0 pts)', () => {
    const engine = new AxiomEngine({ mode: 'headless', enforceConstraints: true });
    // Pre-add lower-weight sides of XOR pairs to verify deterministic resolution
    engine.setPersonality({ foraging: true, schema_assim: true, subgoal: true });
    engine.enableAllFlavorModules();
    assert.equal(engine.activeCapacityScore, 117.0, `Max capacity must equal 117.0 after deterministic XOR shedding`);

    const unconstrained = new AxiomEngine({ mode: 'headless', enforceConstraints: false });
    unconstrained.enableAllFlavorModules();
    assert.equal(unconstrained.activeCapacityScore, 124.0, `Unconstrained engine must reach nominal 124.0 pts`);
});

test('Core Module Collapse Drops Capacity Score to 0 and Flags CRITICAL', async () => {
    const engine = new AxiomEngine({ mode: 'headless', enforceConstraints: true });
    await engine.startAutopoiesis();
    engine.activeModules.delete('perceive');
    engine.recalculateCapacity();
    assert.equal(engine.activeCapacityScore, 0);
    assert.equal(engine.coreCollapsed, true);
    assert.equal(engine.spectralPhi, 0);

    const step17 = engine.perceive({ signal: 1.0, target: 1.0 }).state.trace.find(s => s.step === 17);
    assert.equal(step17.integrity.status, 'CRITICAL');
    assert.equal(step17.integrity.reason, 'CORE_MODULE_COLLAPSE');
});

test('tick() Context Integration: Coordinates, Stigmergy Snapshot/Decay & GlobalDistress Empathy', async () => {
    const engine = new AxiomEngine({ mode: 'headless' });
    engine.setPersonality({ anchor: true });
    await engine.startAutopoiesis();

    const out = engine.tick([1.0, 1.0], {
        coordinates: { x: 10, y: 20 },
        collisionDensity: 0.2,
        goalDistance: 15.0,
        neighborhood: [{ id: 'peer-1', distance: 50, freeEnergy: 12.0 }]
    });

    assert.deepEqual(engine.position, { x: 10, y: 20 });
    assert.ok(out.empathy !== null && out.empathy.status === 'EMPATHIC_OVERRIDE');
    assert.equal(out.empathy.targetId, 'peer-1');

    // Mutate engine position via next tick and ensure prior breadcrumb stayed immutable and decayed
    engine.tick([1.0, 1.0], { coordinates: { x: 99, y: 88 } });
    assert.deepEqual(engine.stigmergy.breadcrumbs[0].coordinates, { x: 10, y: 20 });
    assert.ok(engine.stigmergy.breadcrumbs[0].intensity < 1.0, 'Stigmergy trails must decay on each tick');
});

test('Integrity Check: Step 17 Autopoietic Evolution with Correct Arguments', async () => {
    const engine = new AxiomEngine({ mode: 'headless' });
    await engine.startAutopoiesis();
    const result = engine.perceive({ signal: 1.0, target: 1.0 });
    const step17 = result.state.trace.find(s => s.step === 17);
    assert.equal(step17.integrity.status, 'STABLE', `Step 17 integrity must report STABLE under normal conditions`);
});

test('IEEE P2874 HSML Schema Validation Includes Version & Active Modules', () => {
    const engine = new AxiomEngine({ mode: 'headless' });
    const payload = engine.toSpatialWebPayload();
    assert.equal(payload["@context"], "https://standards.ieee.org/ieee/2874/HSML");
    assert.equal(payload.version, "1.2.0-alpha");
    assert.equal(typeof payload.markovBlanket.variationalFreeEnergy, "number");
    assert.ok(Array.isArray(payload.activeModules.core));
    assert.ok(Array.isArray(payload.activeModules.flavor));
});

test('AutonomousAgency: Epistemic Surge Drives Exploratory Policy under Volitional Drive', async () => {
    const engine = new AxiomEngine({ mode: 'headless' });
    engine.setPersonality({ volitional: true });
    await engine.startAutopoiesis();

    // Settle in a predictable state where EFE approaches 0 (< boredomThreshold 0.5)
    engine.currentEFE = 0.05;
    const result = engine.perceive({ signal: 1.0, target: 1.0 });
    const step12 = result.state.trace.find(s => s.step === 12);

    assert.ok(step12 !== undefined, 'Step 12 must be present in autopoietic trace');
    assert.equal(step12.epistemicDrive, 2.5, `AutonomousAgency must generate an epistemic surge multiplier of 2.5 when EFE is below boredom threshold`);
    assert.notDeepEqual(step12.actionVector, [0, 0], `Epistemic surge must force exploratory action policy away from stagnant [0, 0]`);
});

test('HistoricalAdaptability: Endogenous Trace Recovery Restores Full Belief Vector (mu[0] & mu[1])', async () => {
    const engine = new AxiomEngine({ mode: 'headless' });
    engine.setPersonality({ episodic_sim: true });
    await engine.startAutopoiesis();

    // Settle at Attractor A (target = 2.0)
    for (let t = 0; t < 10; t++) {
        engine.perceive({ signal: 2.0, target: 2.0 });
    }
    const settledA = [...engine.generativeModel.internalBeliefs.mu];

    // Perturbation: Shift to Attractor B (target = 8.0)
    for (let t = 0; t < 20; t++) {
        engine.perceive({ signal: 8.0, target: 8.0 });
    }

    // Re-expose to Attractor A: Step 4 endogenous trace recovery fires automatically
    engine.perceive({ signal: 2.0, target: 2.0 });
    const recovered = engine.generativeModel.internalBeliefs.mu;
    const delta0 = Math.abs(recovered[0] - settledA[0]);
    const delta1 = Math.abs(recovered[1] - settledA[1]);

    assert.ok(delta0 < 0.1, `mu[0] must recover near Attractor A (delta0 = ${delta0.toFixed(4)} < 0.1)`);
    assert.ok(delta1 < 0.1, `mu[1] must recover near Attractor A (delta1 = ${delta1.toFixed(4)} < 0.1)`);
});
