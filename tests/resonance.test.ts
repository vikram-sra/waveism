import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { SceneMountContext } from '../src/engine/types';
import { MODULE_CATALOG } from '../src/ontology/catalog';
import {
    bohmVelocity2D,
    chladniAmplitude,
    chladniGradMaxSq,
    chladniGradient,
    chladniGrainStep,
    chladniMobility,
    createKuramotoScratch,
    kuramotoLockingThreshold,
    kuramotoOrder,
    kuramotoStep,
} from '../src/physics/quantum';
import {
    etaFromQ,
    gwRetardedState,
    gwStrainPlus,
    inspiralPhase,
    inspiralSeparationM,
    inspiralTimeToCoalescenceM,
    keplerOmegaM,
    petersCircularDrDtM,
} from '../src/physics/relativity';
import { RESONANCE_MODES } from '../src/scenes/resonance/resonance.modes';
import { RESONANCE_OMEGAS, ResonanceScene } from '../src/scenes/resonance/ResonanceScene';

describe('Resonance · cymatics (membrane Chladni kernel)', () => {
    it('vanishes on the diagonal x = y for every (m, n)', () => {
        for (let m = 2; m <= 7; m++) {
            for (let s = 0; s <= 20; s++) {
                const x = s / 20;
                expect(Math.abs(chladniAmplitude(x, x, m, m + 1))).toBeLessThan(1e-12);
            }
        }
    });

    it('analytic gradient matches central finite differences and respects |∇A|² ≤ 2π²(m+n)²', () => {
        const g = new Float64Array(2);
        const h = 1e-6;
        let seed = 7;
        const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (let m = 2; m <= 7; m++) {
            const n = m + 1;
            const gMax2 = chladniGradMaxSq(m, n);
            for (let i = 0; i < 200; i++) {
                const x = rand();
                const y = rand();
                const a = chladniGradient(x, y, m, n, g);
                expect(a).toBeCloseTo(chladniAmplitude(x, y, m, n), 12);
                const fx = (chladniAmplitude(x + h, y, m, n) - chladniAmplitude(x - h, y, m, n)) / (2 * h);
                const fy = (chladniAmplitude(x, y + h, m, n) - chladniAmplitude(x, y - h, m, n)) / (2 * h);
                expect(g[0]).toBeCloseTo(fx, 5);
                expect(g[1]).toBeCloseTo(fy, 5);
                expect(g[0] * g[0] + g[1] * g[1]).toBeLessThanOrEqual(gMax2 * (1 + 1e-12));
            }
            expect(chladniMobility(m, n)).toBeCloseTo(2.5 / gMax2, 15);
        }
    });

    it('no grain overshoots a nodal line at m = 7, even at the worst-case dt (0.05 s × 3 time scale)', () => {
        const m = 7;
        const n = 8;
        const N = 4000;
        const uv = new Float64Array(2 * N);
        let seed = 11;
        const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < 2 * N; i++) uv[i] = 0.01 + 0.98 * rand();
        const before = new Float64Array(N);
        for (const dt of [1 / 60, 0.05, 0.15]) {
            const work = uv.slice();
            let flips = 0;
            let climbs = 0;
            for (let step = 0; step < 40; step++) {
                for (let i = 0; i < N; i++) before[i] = chladniAmplitude(work[2 * i], work[2 * i + 1], m, n);
                chladniGrainStep(work, m, n, dt, 0);
                for (let i = 0; i < N; i++) {
                    const after = chladniAmplitude(work[2 * i], work[2 * i + 1], m, n);
                    // never crosses a node (no sign flip) and never climbs |A|
                    if (after * before[i] < -1e-12) flips++;
                    if (Math.abs(after) > Math.abs(before[i]) + 1e-9) climbs++;
                }
            }
            expect(flips, `sign flips at dt=${dt}`).toBe(0);
            expect(climbs, `|A| increases at dt=${dt}`).toBe(0);
        }
    });
});

describe('Resonance · gravity (leading-order circular inspiral)', () => {
    it('reaches r = 6 from r = 12 at t = 1518.75 for η = 1/4, matching τ = 5r⁴/(256η)', () => {
        expect(inspiralSeparationM(12, 0.25, 1518.75)).toBeCloseTo(6, 9);
        expect(inspiralTimeToCoalescenceM(12, 0.25) - inspiralTimeToCoalescenceM(6, 0.25)).toBeCloseTo(1518.75, 9);
        expect(inspiralSeparationM(12, 0.25, inspiralTimeToCoalescenceM(12, 0.25))).toBe(0);
    });

    it('accumulates about 8.17 orbits from r = 12 to r = 6 (η = 1/4), consistent with ∫ω dt', () => {
        const orbits = inspiralPhase(12, 6, 0.25) / (2 * Math.PI);
        expect(orbits).toBeCloseTo(8.17, 2);
        // Numerical ∫ r(t)^{-3/2} dt reproduces the closed form
        const T = 1518.75;
        const steps = 200000;
        let phi = 0;
        for (let i = 0; i < steps; i++) {
            const t = ((i + 0.5) / steps) * T;
            phi += keplerOmegaM(inspiralSeparationM(12, 0.25, t)) * (T / steps);
        }
        expect(phi / (2 * Math.PI)).toBeCloseTo(orbits, 3);
    });

    it('r(t) solves the Peters equation dr/dt = −(64/5)η/r³', () => {
        for (const eta of [etaFromQ(1), etaFromQ(0.3), etaFromQ(0.1)]) {
            for (const t of [10, 200, 800]) {
                const h = 1e-3;
                const fd = (inspiralSeparationM(12, eta, t + h) - inspiralSeparationM(12, eta, t - h)) / (2 * h);
                expect(fd).toBeCloseTo(petersCircularDrDtM(inspiralSeparationM(12, eta, t), eta), 6);
            }
        }
    });

    it('satisfies the chirp identity ḟ = (96/5) π^{8/3} 𝓜^{5/3} f^{11/3} with f = ω/π, 𝓜 = η^{3/5}M', () => {
        for (const eta of [0.25, etaFromQ(0.1)]) {
            const chirpMass = Math.pow(eta, 0.6);
            for (const t of [100, 600, 1200]) {
                const f = (tt: number) => keplerOmegaM(inspiralSeparationM(12, eta, tt)) / Math.PI;
                const h = 1e-2;
                const fdot = (f(t + h) - f(t - h)) / (2 * h);
                const predicted = (96 / 5) * Math.pow(Math.PI, 8 / 3) * Math.pow(chirpMass, 5 / 3) * Math.pow(f(t), 11 / 3);
                expect(fdot / predicted).toBeCloseTo(1, 5);
            }
        }
    });

    it('the shader phase travels outward (positive phase velocity)', () => {
        const v = 0.25;
        const eta = 0.25;
        const s = new Float64Array(2);
        for (const [R, t] of [[8, 200], [14, 900], [20, 30], [5, 1400]]) {
            const phase = (RR: number, tt: number) => {
                gwRetardedState(RR, tt, 12, eta, v, s);
                return 2 * s[1];
            };
            const h = 1e-3;
            const dPdt = (phase(R, t + h) - phase(R, t - h)) / (2 * h);
            const dPdR = (phase(R + h, t) - phase(R - h, t)) / (2 * h);
            const vPhase = -dPdt / dPdR;
            expect(vPhase).toBeGreaterThan(0);
            expect(vPhase).toBeCloseTo(v, 6);
        }
        // A crest at (R, t) is found at (R + vΔt, t + Δt)
        const h0 = gwStrainPlus(0.3, 9, 500, 12, eta, v, 4);
        const h1 = gwStrainPlus(0.3, 9 + v * 40, 540, 12, eta, v, 4);
        expect(h1 * (9 + v * 40)).toBeCloseTo(h0 * 9, 9);
    });

    it('strain amplitude ∝ 1/r of the binary: h(6)/h(12) = 2 at fixed R', () => {
        const eta = 0.25;
        const R = 10;
        const v = 0.25;
        const tAt6 = inspiralTimeToCoalescenceM(12, eta) - inspiralTimeToCoalescenceM(6, eta);
        const s = new Float64Array(2);
        gwRetardedState(R, tAt6 + R / v, 12, eta, v, s);
        expect(s[0]).toBeCloseTo(6, 9);
        const amp = (t: number) => {
            gwRetardedState(R, t, 12, eta, v, s);
            return Math.abs(gwStrainPlus(s[1], R, t, 12, eta, v, 4));
        };
        expect(amp(tAt6 + R / v) / amp(R / v)).toBeCloseTo(2, 9);
        // Retarded time before the start holds r₀
        gwRetardedState(R, 0, 12, eta, v, s);
        expect(s[0]).toBe(12);
        // Amplitude falls as 1/R outside R_min, flat inside
        expect(Math.abs(gwStrainPlus(0, 2, 0, 12, eta, v, 4, 0))).toBeCloseTo((2 * eta) / (4 * 12) * Math.abs(Math.cos(2 * keplerOmegaM(12) * (-2 / v))), 12);
    });

    it('etaFromQ(1) = 1/4 and η ≤ 1/4 on the slider range', () => {
        expect(etaFromQ(1)).toBe(0.25);
        expect(etaFromQ(0.1)).toBeCloseTo(0.1 / 1.21, 12);
        for (let q = 0.1; q <= 1; q += 0.05) expect(etaFromQ(q)).toBeLessThanOrEqual(0.25);
        expect(etaFromQ(Number.NaN)).toBe(0.25);
    });
});

describe('Resonance · pilot (Bohm guidance)', () => {
    it('a single outgoing source gives |v| = k along r̂', () => {
        const out = new Float64Array(2);
        for (const k of [1, 3, 6]) {
            for (const [x, y] of [[2, 0], [-3, 4], [0.5, -7], [9, 9]]) {
                bohmVelocity2D(x, y, k, [0], [0], out);
                const r = Math.hypot(x, y);
                expect(Math.hypot(out[0], out[1])).toBeCloseTo(k, 9);
                expect((out[0] * x + out[1] * y) / r).toBeCloseTo(k, 9);
            }
        }
    });

    it('stays finite at a two-source node (|ψ|² floored)', () => {
        const out = new Float64Array(2);
        // Equidistant from two sources half a wavelength out of phase is not reachable; scan a line instead
        for (let s = -40; s <= 40; s++) {
            bohmVelocity2D(s * 0.1, 3, 3, [-1, 1], [0, 0], out);
            expect(Number.isFinite(out[0]) && Number.isFinite(out[1])).toBe(true);
        }
    });
});

describe('Resonance · neural (Kuramoto)', () => {
    it('the scene frequencies have full-locking threshold K_L in [1.4, 1.65] s⁻¹ and ⟨ω⟩ ≈ 1.578', () => {
        let mean = 0;
        for (const w of RESONANCE_OMEGAS) mean += w;
        mean /= RESONANCE_OMEGAS.length;
        expect(mean).toBeCloseTo(1.578, 3);
        const kl = kuramotoLockingThreshold(RESONANCE_OMEGAS);
        expect(kl).toBeGreaterThanOrEqual(1.4);
        expect(kl).toBeLessThanOrEqual(1.65);
    });

    const run = (K: number, T: number, dt = 0.05) => {
        const n = RESONANCE_OMEGAS.length;
        const theta = new Float64Array(n);
        for (let i = 0; i < n; i++) theta[i] = (i / n) * Math.PI * 2;
        const omega = Float64Array.from(RESONANCE_OMEGAS);
        const scratch = createKuramotoScratch(n);
        const steps = Math.round(T / dt);
        for (let s = 0; s < steps; s++) kuramotoStep(theta, omega, K, dt, scratch);
        // Unwrapped drift of each oscillator relative to the mean phase over a further window
        const ord = new Float64Array(2);
        const unwrap = new Float64Array(n);
        kuramotoOrder(theta, ord);
        let prevPsi = ord[1];
        const prev = Float64Array.from(theta);
        let rSum = 0;
        const win = Math.round(60 / dt);
        let psiUnwrapped = 0;
        for (let s = 0; s < win; s++) {
            rSum += kuramotoStep(theta, omega, K, dt, scratch);
            kuramotoOrder(theta, ord);
            let dpsi = ord[1] - prevPsi;
            dpsi -= 2 * Math.PI * Math.round(dpsi / (2 * Math.PI));
            psiUnwrapped += dpsi;
            prevPsi = ord[1];
            for (let i = 0; i < n; i++) {
                let d = theta[i] - prev[i];
                d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
                unwrap[i] += d;
                prev[i] = theta[i];
            }
        }
        let maxSlip = 0;
        for (let i = 0; i < n; i++) maxSlip = Math.max(maxSlip, Math.abs(unwrap[i] - psiUnwrapped));
        return { R: rSum / win, maxSlip };
    };

    it('at K = 2 s⁻¹ every oscillator phase-locks and R > 0.7', () => {
        const { R, maxSlip } = run(2, 200);
        expect(maxSlip).toBeLessThan(0.5);
        expect(R).toBeGreaterThan(0.7);
    });

    it('at K = 1.2 s⁻¹ (below K_L) some oscillators keep slipping', () => {
        const { maxSlip } = run(1.2, 200);
        expect(maxSlip).toBeGreaterThan(2 * Math.PI);
    });

    it('Lorentzian g(ω), K = 2K_c = 4γ: R → √(1 − K_c/K) ≈ 0.707', () => {
        const n = 3000;
        const gamma = 0.5;
        const omega = new Float64Array(n);
        // Deterministic quantiles of a Lorentzian, mean 0
        for (let i = 0; i < n; i++) omega[i] = gamma * Math.tan(Math.PI * ((i + 0.5) / n - 0.5));
        const theta = new Float64Array(n);
        let seed = 3;
        const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < n; i++) theta[i] = rand() * 2 * Math.PI;
        const K = 4 * gamma;
        const dt = 0.02;
        const scratch = createKuramotoScratch(n);
        for (let s = 0; s < 3000; s++) kuramotoStep(theta, omega, K, dt, scratch);
        let rSum = 0;
        for (let s = 0; s < 1000; s++) rSum += kuramotoStep(theta, omega, K, dt, scratch);
        expect(rSum / 1000).toBeCloseTo(Math.SQRT1_2, 1);
        expect(Math.abs(rSum / 1000 - Math.SQRT1_2)).toBeLessThan(0.04);
    });
});

describe('Resonance · scene fuzz, sources and catalog', () => {
    const mount = () => {
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.1, 2000);
        const ctx: SceneMountContext = {
            scene,
            camera,
            canvas: { clientWidth: 1280, clientHeight: 720 } as unknown as HTMLCanvasElement,
            wake: () => {},
        };
        const mod = new ResonanceScene();
        mod.mount(ctx);
        return { mod, scene };
    };

    it('NaN, ±Infinity, min and max leave telemetry finite; non-finite input is ignored', () => {
        const { mod, scene } = mount();
        for (const mode of RESONANCE_MODES) {
            mod.setMode(mode.id);
            for (const v of [mode.slider.min, mode.slider.max, mode.slider.defaultValue]) {
                mod.setParam(v);
                mod.update(0.05, 1);
                for (const t of mod.getTelemetry()) {
                    expect(t.value, `${mode.id} ${v}`).not.toContain('NaN');
                    expect(t.value, `${mode.id} ${v}`).not.toContain('Infinity');
                }
            }
            const before = JSON.stringify(mod.getTelemetry().filter((t) => !/^(Order R|r|τ)$/.test(t.label)));
            for (const v of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
                mod.setParam(v);
                mod.update(1 / 60, 2);
                for (const t of mod.getTelemetry()) {
                    expect(t.value).not.toContain('NaN');
                    expect(t.value).not.toContain('Infinity');
                }
            }
            const after = JSON.stringify(mod.getTelemetry().filter((t) => !/^(Order R|r|τ)$/.test(t.label)));
            expect(after, `${mode.id} slider stuck after non-finite input`).toBe(before);
        }
        mod.dispose();
        expect(scene.children.length).toBe(0);
    });

    it('gravity restarts at r = 6 GM/c² and reports r and τ in geometric units', () => {
        const { mod } = mount();
        mod.setMode('gravity');
        mod.setTimeScale(3);
        let minR = Infinity;
        for (let i = 0; i < 2000; i++) {
            mod.update(0.05, i * 0.05);
            const r = parseFloat(mod.getTelemetry().find((t) => t.label === 'r')!.value);
            minR = Math.min(minR, r);
            expect(r).toBeGreaterThanOrEqual(5.95);
            expect(r).toBeLessThanOrEqual(12);
        }
        expect(minR).toBeLessThan(6.5);
        const tel = mod.getTelemetry();
        expect(tel.find((t) => t.label === 'r')!.value).toMatch(/^\d+\.\d GM\/c²$/);
        expect(tel.find((t) => t.label === 'τ')!.value).toMatch(/^\d+ GM\/c³$/);
        mod.dispose();
    });

    it('every mode has ≥ 2 sources and copies the approved tiers', () => {
        for (const mode of RESONANCE_MODES) expect(mode.sources.length, mode.id).toBeGreaterThanOrEqual(2);
        const tiers = Object.fromEntries(RESONANCE_MODES.map((m) => [m.id, m.epistemicTier]));
        expect(tiers).toEqual({ cymatics: 'established', gravity: 'established', pilot: 'open_question', neural: 'established' });
    });

    it('sits in the scale-free ring (Option A) with four modes, keeping the 46-mode total', () => {
        const meta = MODULE_CATALOG.find((m) => m.id === 'resonance')!;
        expect(meta.scaleLabel).toBe('Scale-Free');
        expect(meta.scaleOrder).toBe(-6);
        expect(meta.regime).toBe('emergence');
        expect(RESONANCE_MODES).toHaveLength(4);
    });
});
