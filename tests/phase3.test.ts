import { describe, expect, it } from 'vitest';
import { EPISTEMIC_META, getEquationMathML } from '../src/ontology/catalog';
import {
    DoublePendulumSystem,
    LorenzTwinSystem,
    ThreeBodySystem,
    generateLogisticCloud,
} from '../src/physics/chaos';
import {
    hawkingTemperatureK,
    kerrProgradeIscoM,
    kerrRadiativeEfficiency,
    schwarzschildRadiusKm,
    shadowDiameterRs,
} from '../src/physics/relativity';
import { BLACKHOLE_MODES } from '../src/scenes/blackhole/blackhole.modes';
import { CHAOS_MODES } from '../src/scenes/chaos/chaos.modes';

describe('General Relativity Physics Kernel', () => {
    it('computes exact Schwarzschild & Kerr prograde ISCO and radiative efficiencies', () => {
        expect(kerrProgradeIscoM(0)).toBeCloseTo(6.0, 9);
        expect(kerrProgradeIscoM(0.998)).toBeLessThan(1.25);

        let prev = kerrProgradeIscoM(0);
        for (let a = 0.1; a <= 0.998; a += 0.1) {
            const curr = kerrProgradeIscoM(a);
            expect(curr).toBeLessThan(prev);
            prev = curr;
        }

        expect(kerrRadiativeEfficiency(0)).toBeCloseTo(0.05719, 4);
        expect(kerrRadiativeEfficiency(0.998)).toBeGreaterThan(0.32);
        expect(schwarzschildRadiusKm(1)).toBeCloseTo(2.95325, 4);
        expect(shadowDiameterRs()).toBeCloseTo(5.19615, 4);
    });

    it('computes Hawking temperature inversely proportional to mass and below CMB at 10 M_sun', () => {
        const t10 = hawkingTemperatureK(10);
        const t20 = hawkingTemperatureK(20);
        expect(t10).toBeLessThan(2.725);
        expect(t10 / t20).toBeCloseTo(2.0, 9);
    });
});

describe('Chaos & Symplectic Physics Kernels', () => {
    it('conserves momentum (P_tot = 0) and energy across 2000 Yoshida 4th-order 3-body steps', () => {
        for (const m3 of [1.0, 3.5, 6.0]) {
            const sys = new ThreeBodySystem(m3);
            for (let i = 0; i < 2000; i++) {
                sys.step(0.005, 6);
            }
            expect(sys.totalMomentumNorm()).toBeLessThan(1e-10);
            expect(sys.relativeEnergyError()).toBeLessThan(1e-4);
        }
    });

    it('conserves energy and exact rigid arm lengths across 2000 RK4 double-pendulum steps', () => {
        const pend = new DoublePendulumSystem(0.5);
        for (let i = 0; i < 2000; i++) {
            pend.step(0.005, 6);
            const { x1, y1, x2, y2 } = pend.positions();
            expect(Math.hypot(x1, y1)).toBeCloseTo(10, 9);
            expect(Math.hypot(x2 - x1, y2 - y1)).toBeCloseTo(10, 9);
        }
        expect(pend.relativeEnergyError()).toBeLessThan(1e-4);
    });

    it('exhibits positive Lyapunov divergence (>100x growth) on twin Lorenz trajectories', () => {
        const lor = new LorenzTwinSystem(1e-4);
        const d0 = lor.separation();
        for (let i = 0; i < 2500; i++) {
            lor.step(0.01, 4);
        }
        const dFinal = lor.separation();
        expect(Number.isFinite(dFinal)).toBe(true);
        expect(dFinal / d0).toBeGreaterThan(100);
    });

    it('generates >30k finite Logistic Map points directly into Float32Array', () => {
        const cloud = generateLogisticCloud(2.8, 4.0, 0.002);
        expect(cloud.count).toBeGreaterThan(30000);
        for (let i = 0; i < cloud.positions.length; i++) {
            expect(Number.isFinite(cloud.positions[i])).toBe(true);
            expect(Number.isFinite(cloud.colors[i])).toBe(true);
        }
    });
});

describe('Phase 3 Mode Specs, MathML & Slider Bounds Fuzzer', () => {
    it('validates compiled MathML, epistemic tiers, caveats, and slider bounds for blackhole and chaos', () => {
        const allModes = [...BLACKHOLE_MODES, ...CHAOS_MODES];
        expect(allModes).toHaveLength(10);

        for (const mode of allModes) {
            expect(EPISTEMIC_META[mode.epistemicTier]).toBeDefined();
            expect(mode.caveat.length).toBeGreaterThan(15);
            expect(mode.waveismBridge.length).toBeGreaterThan(15);

            const mathml = getEquationMathML(mode.equationKey);
            expect(mathml).toContain('<math');
            expect(mathml).toContain('</math>');

            const { min, defaultValue, max } = mode.slider;
            expect(min).toBeLessThanOrEqual(defaultValue);
            expect(defaultValue).toBeLessThanOrEqual(max);
            expect(Number.isFinite(min) && Number.isFinite(defaultValue) && Number.isFinite(max)).toBe(true);
        }
    });
});
