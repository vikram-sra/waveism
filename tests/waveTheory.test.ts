import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { SceneMountContext } from '../src/engine/types';
import { MODULE_CATALOG } from '../src/ontology/catalog';
import { KG_MODES, KG_MU, kleinGordonModeSum } from '../src/physics/fieldModes';
import { HamiltonianDagSystem, ONTOLOGY_EDGES, ONTOLOGY_NODES } from '../src/physics/hamiltonian';
import {
    PILOT_SAMPLE_EVERY,
    PILOT_STEPS,
    PILOT_T_END,
    countCrossings,
    evalCdf,
    fringeSpacing,
    guidanceVelocity,
    integrateTrajectories,
    pilotCdfTable,
    pilotDensity,
    pilotPsi,
    pilotVelocity,
    quantileSeeds,
    singleSlitTrajectory,
    twoSlitCenters,
    twoSlitDensity,
} from '../src/physics/pilotWave';
import { WaveTheoryScene } from '../src/scenes/wave_theory/WaveTheoryScene';
import { WAVE_THEORY_MODES } from '../src/scenes/wave_theory/wave_theory.modes';

const ROWS = Math.floor(PILOT_STEPS / PILOT_SAMPLE_EVERY) + 1;

describe('wave_theory DAG edges', () => {
    it('has the reversed QFT → Vacuum edge with Vacuum on layer 1, and no Vacuum → QFT edge', () => {
        const has = (s: string, t: string) => ONTOLOGY_EDGES.some((e) => e.source === s && e.target === t);
        expect(has('QUANTUM_FIELD', 'QUANTUM_VACUUM')).toBe(true);
        expect(has('QUANTUM_VACUUM', 'QUANTUM_FIELD')).toBe(false);
        expect(ONTOLOGY_NODES.find((n) => n.id === 'QUANTUM_VACUUM')?.layer).toBe(1);
        expect(ONTOLOGY_EDGES.find((e) => e.source === 'QUANTUM_FIELD' && e.target === 'QUANTUM_VACUUM')?.tier).toBe(
            'established',
        );
    });

    it('gives every edge a tier with counts 8 established / 6 open_question / 6 waveism_metaphor', () => {
        const counts = { established: 0, open_question: 0, waveism_metaphor: 0 };
        for (const e of ONTOLOGY_EDGES) counts[e.tier]++;
        expect(ONTOLOGY_EDGES.length).toBe(20);
        expect(counts).toEqual({ established: 8, open_question: 6, waveism_metaphor: 6 });

        const tierOf = (s: string, t: string) => ONTOLOGY_EDGES.find((e) => e.source === s && e.target === t)?.tier;
        for (const [s, t] of [
            ['ENTROPY', 'TIME_EMERGENCE'],
            ['DECOHERENCE', 'TIME_EMERGENCE'],
            ['NEURAL_DYNAMICS', 'BAYESIAN_BRAIN'],
            ['NEURAL_DYNAMICS', 'CONSCIOUSNESS'],
            ['BAYESIAN_BRAIN', 'PERCEPTION'],
        ]) {
            expect(tierOf(s, t), `${s}→${t}`).toBe('open_question');
        }
        for (const [s, t] of [
            ['TIME_EMERGENCE', 'NEURAL_DYNAMICS'],
            ['TIME_EMERGENCE', 'CIRCADIAN'],
            ['PERCEPTION', 'SOCIAL_NETWORK'],
            ['CONSCIOUSNESS', 'SOCIAL_NETWORK'],
            ['BAYESIAN_BRAIN', 'MEMETICS'],
            ['SOCIAL_NETWORK', 'MEMETICS'],
        ]) {
            expect(tierOf(s, t), `${s}→${t}`).toBe('waveism_metaphor');
        }
    });
});

describe('wave_theory topology layout energy', () => {
    it('conserves energy undamped to |ΔE/E₀| < 1e-4 over 2000 frame steps at λ ∈ {0.2, 1, 2}', () => {
        for (const lambda of [0.2, 1, 2]) {
            const dag = new HamiltonianDagSystem();
            dag.reset(lambda);
            const e0 = dag.totalEnergy(lambda);
            expect(e0).toBeGreaterThan(0);
            let worst = 0;
            for (let i = 0; i < 2000; i++) {
                dag.step(1 / 60, lambda, 0);
                worst = Math.max(worst, Math.abs(dag.totalEnergy(lambda) - e0) / e0);
            }
            expect(worst, `λ = ${lambda}`).toBeLessThan(1e-4);
        }
    });

    it('never increases energy when damped (γ = 0.15)', () => {
        for (const lambda of [0.2, 1, 2]) {
            const dag = new HamiltonianDagSystem();
            dag.reset(lambda);
            let prev = dag.totalEnergy(lambda);
            for (let i = 0; i < 2000; i++) {
                dag.step(1 / 60, lambda, 0.15);
                const e = dag.totalEnergy(lambda);
                expect(e, `λ = ${lambda}, step ${i}`).toBeLessThanOrEqual(prev);
                prev = e;
            }
            expect(dag.dissipatedFraction(lambda)).toBeGreaterThan(0);
        }
    });

    it('substeps n = ⌈dt/0.025⌉ ≤ 6 and advances time by exactly dt', () => {
        const dag = new HamiltonianDagSystem();
        const cases: Array<[number, number]> = [
            [0.01, 1],
            [0.025, 1],
            [1 / 60, 1],
            [0.04, 2],
            [0.05, 2],
            [0.1, 4],
            [0.15, 6],
            [0.4, 6],
        ];
        for (const [dt, n] of cases) {
            const t0 = dag.time;
            dag.step(dt, 1, 0.15);
            expect(dag.lastSubsteps, `dt = ${dt}`).toBe(n);
            expect(dag.time - t0).toBeCloseTo(dt, 12);
        }
        const t0 = dag.time;
        for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) dag.step(bad, 1, 0.15);
        expect(dag.time).toBe(t0);
    });

    it('rebases E₀ on λ changes and reports settled only once KE < 1e-8 after stepping', () => {
        const dag = new HamiltonianDagSystem();
        expect(dag.isSettled()).toBe(false);
        dag.rebaseEnergy(1.7);
        expect(dag.dissipatedFraction(1.7)).toBeCloseTo(0, 12);
        // Damped layout reaches KE < 1e-8 after ~160–400 s of layout time depending on λ
        for (let i = 0; i < 60 * 600 && !dag.isSettled(); i++) dag.step(1 / 60, 1.7, 0.15);
        expect(dag.isSettled()).toBe(true);
        expect(dag.kineticEnergy()).toBeLessThan(1e-8);
        dag.rebaseEnergy(0.4);
        expect(dag.isSettled()).toBe(false);
    });
});

describe('wave_theory QFT Klein–Gordon mode sum', () => {
    it('satisfies (∂ₜ² − ∂ₓ² − ∂_z² + μ²)φ = 0 to 1e-4·A', () => {
        const h = 1e-3;
        for (const amp of [0.1, 0.55, 1]) {
            for (const [x, z, t] of [
                [0, 0, 0],
                [3.2, -1.7, 2.5],
                [-11, 7.5, 41],
                [15.5, 15.5, 400],
            ]) {
                const f = (dx: number, dz: number, dt: number) => kleinGordonModeSum(x + dx, z + dz, t + dt, amp);
                const f0 = f(0, 0, 0);
                const ftt = (f(0, 0, h) - 2 * f0 + f(0, 0, -h)) / (h * h);
                const fxx = (f(h, 0, 0) - 2 * f0 + f(-h, 0, 0)) / (h * h);
                const fzz = (f(0, h, 0) - 2 * f0 + f(0, -h, 0)) / (h * h);
                expect(Math.abs(ftt - fxx - fzz + KG_MU * KG_MU * f0)).toBeLessThan(1e-4 * amp);
            }
        }
    });

    it('is linear in A and every ω ≥ μ (with ω_min = μ)', () => {
        for (const [x, z, t] of [
            [1, 2, 3],
            [-7, 4, 19],
        ]) {
            const one = kleinGordonModeSum(x, z, t, 1);
            expect(kleinGordonModeSum(x, z, t, 0.37)).toBeCloseTo(0.37 * one, 12);
            expect(Math.abs(kleinGordonModeSum(x, z, t, 0))).toBe(0);
        }
        expect(KG_MODES.length).toBe(8);
        for (const m of KG_MODES) {
            expect(m.omega).toBeGreaterThanOrEqual(KG_MU);
            expect(m.c).toBeCloseTo(2 / Math.sqrt(2 * m.omega), 14);
        }
        expect(Math.min(...KG_MODES.map((m) => m.omega))).toBeCloseTo(KG_MU, 14);
        expect(Object.isFrozen(KG_MODES)).toBe(true);
    });
});

describe('wave_theory Bohmian two-slit kernel', () => {
    it('matches the single-slit closed form x(t) = c + (x₀−c)√(1+τ²) to 1e-8', () => {
        const seeds = new Float64Array([-2.5, -0.7, 0.05, 1.3, 3.1]);
        for (const c of [0, -5]) {
            const shifted = seeds.map((s) => s + c);
            const samples = integrateTrajectories(shifted, [c]);
            for (let k = 0; k < ROWS; k++) {
                const t = (k * PILOT_SAMPLE_EVERY * PILOT_T_END) / PILOT_STEPS;
                for (let i = 0; i < shifted.length; i++) {
                    const exact = singleSlitTrajectory(shifted[i], c, t);
                    expect(Math.abs(samples[k * shifted.length + i] - exact)).toBeLessThan(1e-8);
                }
            }
        }
    });

    it('closed-form ρ matches |ψ|²/‖ψ‖², and the stable velocity matches Im(ψ′/ψ)', () => {
        const buf = new Float64Array(4);
        for (const d of [6, 10, 16]) {
            const centers = twoSlitCenters(d);
            for (const t of [0, 1.5, 9, 24]) {
                for (const x of [-20, -4.4, 0, 0.9, 7, 25]) {
                    expect(twoSlitDensity(x, t, d)).toBeCloseTo(pilotDensity(x, t, centers), 12);
                    pilotPsi(x, t, centers, buf);
                    const raw = guidanceVelocity(buf[0], buf[1], buf[2], buf[3]);
                    expect(pilotVelocity(x, t, centers)).toBeCloseTo(raw, 9);
                }
            }
            // Far tails: raw ψ underflows, the log-space velocity stays finite
            expect(Number.isFinite(pilotVelocity(400, 0.5, centers))).toBe(true);
        }
        // Plane-wave sign convention: e^{ikx} → v = +k
        const k = 1.3;
        expect(guidanceVelocity(Math.cos(k * 0.4), Math.sin(k * 0.4), -k * Math.sin(k * 0.4), k * Math.cos(k * 0.4))).toBeCloseTo(
            k,
            12,
        );
    });

    it('velocity is invariant under ψ → 3ψ', () => {
        const buf = new Float64Array(4);
        const centers = twoSlitCenters(10);
        for (const [x, t] of [
            [0.3, 2],
            [-6, 12],
            [11, 24],
        ]) {
            pilotPsi(x, t, centers, buf);
            const v1 = guidanceVelocity(buf[0], buf[1], buf[2], buf[3]);
            const v3 = guidanceVelocity(3 * buf[0], 3 * buf[1], 3 * buf[2], 3 * buf[3]);
            expect(v3).toBeCloseTo(v1, 12);
        }
    });

    it('seeds deterministically, never crosses, and stays |ψ|²-distributed (KS < 0.05) for d ∈ {6, 10, 16}', () => {
        for (const d of [6, 10, 16]) {
            const centers = twoSlitCenters(d);
            const seeds = quantileSeeds(32, centers);
            expect(Array.from(quantileSeeds(32, centers))).toEqual(Array.from(seeds));
            const samples = integrateTrajectories(seeds, centers);
            for (let i = 0; i < samples.length; i++) expect(Number.isFinite(samples[i])).toBe(true);
            expect(countCrossings(samples, 32), `d = ${d}`).toBe(0);

            for (const [row, t] of [
                [0, 0],
                [Math.floor((ROWS - 1) / 2), ((Math.floor((ROWS - 1) / 2) * PILOT_SAMPLE_EVERY) / PILOT_STEPS) * PILOT_T_END],
                [ROWS - 1, PILOT_T_END],
            ]) {
                const table = pilotCdfTable(t, centers);
                const xs = Array.from(samples.subarray(row * 32, row * 32 + 32)).sort((a, b) => a - b);
                let ks = 0;
                xs.forEach((x, i) => {
                    const f = evalCdf(table, x);
                    ks = Math.max(ks, Math.abs(f - i / 32), Math.abs(f - (i + 1) / 32));
                });
                expect(ks, `d = ${d}, t = ${t}`).toBeLessThan(0.05);
            }
        }
    });

    it('fringe spacing at T matches Δx = 4π(1+τ²)/(τd) within 2 %', () => {
        const golden = (f: (x: number) => number, a: number, b: number) => {
            const g = (Math.sqrt(5) - 1) / 2;
            for (let i = 0; i < 200; i++) {
                const c = b - g * (b - a);
                const e = a + g * (b - a);
                if (f(c) < f(e)) b = e;
                else a = c;
            }
            return 0.5 * (a + b);
        };
        for (const d of [6, 10, 16]) {
            const centers = twoSlitCenters(d);
            const expected = fringeSpacing(PILOT_T_END, d);
            const rho = (x: number) => pilotDensity(x, PILOT_T_END, centers);
            const right = golden(rho, 0.2 * expected, 0.8 * expected);
            const left = golden(rho, -0.8 * expected, -0.2 * expected);
            expect(Math.abs(right - left - expected) / expected, `d = ${d}`).toBeLessThan(0.02);
        }
    });
});

function mockContext(): SceneMountContext {
    const camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.1, 2000);
    return {
        scene: new THREE.Scene(),
        camera,
        canvas: { clientWidth: 1280, clientHeight: 720 } as unknown as HTMLCanvasElement,
        wake: () => {},
    };
}

describe('wave_theory scene fuzz & copy', () => {
    it('setParam(NaN) on its own leaves geometry, uniforms and telemetry finite in every mode', () => {
        for (const mode of WAVE_THEORY_MODES) {
            const ctx = mockContext();
            const scene = new WaveTheoryScene();
            scene.mount(ctx);
            scene.setMode(mode.id);
            scene.setParam(Number.NaN);
            scene.update(1 / 60, 0.1);
            scene.update(0.05, 0.2);

            ctx.scene.traverse((obj) => {
                const o = obj as THREE.Object3D & { geometry?: THREE.BufferGeometry; material?: THREE.Material };
                const arr = o.geometry?.getAttribute('position')?.array as ArrayLike<number> | undefined;
                if (arr) for (let i = 0; i < arr.length; i++) expect(Number.isFinite(arr[i]), `${mode.id} vertex ${i}`).toBe(true);
                const uniforms = (o.material as THREE.ShaderMaterial | undefined)?.uniforms;
                if (uniforms) {
                    for (const [k, u] of Object.entries(uniforms)) {
                        if (typeof u.value === 'number') expect(Number.isFinite(u.value), `${mode.id} ${k}`).toBe(true);
                    }
                }
            });
            for (const item of scene.getTelemetry()) {
                expect(item.value, `${mode.id} ${item.label}`).not.toMatch(/NaN|Infinity|undefined/);
            }
            scene.dispose();
            expect(ctx.scene.children.length).toBe(0);
        }
    });

    it('rebuilds Bohmian trajectories on slider changes without leaking tracked resources', () => {
        const ctx = mockContext();
        const scene = new WaveTheoryScene();
        scene.mount(ctx);
        scene.setMode('bohmian');
        const disposed: THREE.BufferGeometry[] = [];
        const geos = () => {
            const out: THREE.BufferGeometry[] = [];
            ctx.scene.traverse((o) => {
                const g = (o as THREE.Mesh).geometry;
                if (g) out.push(g);
            });
            return out;
        };
        const before = geos();
        before.forEach((g) => g.addEventListener('dispose', () => disposed.push(g)));
        scene.setParam(6);
        scene.setParam(16);
        expect(disposed.length).toBeGreaterThan(0);
        expect(geos().length).toBe(before.length);
        expect(scene.getTelemetry().find((t) => t.label === 'Crossings')?.value).toBe('0');
        scene.dispose();
        expect(ctx.scene.children.length).toBe(0);
    });

    it('carries no "causal", "Hamiltonian engine", "Manifold" or "Supports Waveism" in its strings', () => {
        const meta = MODULE_CATALOG.find((m) => m.id === 'wave_theory');
        expect(meta).toBeDefined();
        expect(meta!.scaleLabel).toBe('Cross-Scale');
        expect(meta!.scaleOrder).toBe(-15);
        // symbols[1] ("Causal Edges") is not covered by any correction row in the spec; it is
        // reported back for a copy decision rather than rewritten here.
        const { symbols, ...rest } = meta!;
        const text = JSON.stringify([WAVE_THEORY_MODES, rest, symbols[0], symbols[2]]);
        for (const banned of [/causal/i, /hamiltonian engine/i, /manifold/i, /supports waveism/i]) {
            expect(text).not.toMatch(banned);
        }
        expect(WAVE_THEORY_MODES.find((m) => m.id === 'topology')?.epistemicTier).toBe('waveism_metaphor');
    });
});
