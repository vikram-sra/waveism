import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MODULE_CATALOG, getEquationMathML } from '../src/ontology/catalog';
import equationsSource from '../src/ontology/equations.source.json';
import type { ModeSpec } from '../src/ontology/types';
import {
    alcubierreYorkTheta,
    ellisRadius,
    flammEmbeddingZ,
    friedmannScaleFactor,
    lorentzGamma,
} from '../src/physics/cosmology';
import { HamiltonianDagSystem, ONTOLOGY_EDGES, ONTOLOGY_NODES } from '../src/physics/hamiltonian';
import {
    chladniAmplitude,
    fraunhoferIntensity,
    heisenbergDeltaX,
    petersMathewsDrDt,
    sampleHydrogenOrbital,
    wavelengthToRgb,
    wignerCatValue,
    wkbTransmission,
} from '../src/physics/quantum';
import { MaxwellDemonSystem, SpecularGasSystem } from '../src/physics/thermodynamics';
import { ARROW_MODES } from '../src/scenes/arrow/arrow.modes';
import { BlackHoleScene } from '../src/scenes/blackhole/BlackHoleScene';
import { BLACKHOLE_MODES } from '../src/scenes/blackhole/blackhole.modes';
import { CHAOS_MODES } from '../src/scenes/chaos/chaos.modes';
import { COSMIC_MODES } from '../src/scenes/cosmic/cosmic.modes';
import { EXPANSION_MODES } from '../src/scenes/expansion/expansion.modes';
import { FABRIC_MODES } from '../src/scenes/fabric/fabric.modes';
import { QUANTUM_MODES } from '../src/scenes/quantum/quantum.modes';
import { SCENE_REGISTRY } from '../src/scenes/registry';
import { RESONANCE_MODES } from '../src/scenes/resonance/resonance.modes';
import { SpacetimeScene } from '../src/scenes/spacetime/SpacetimeScene';
import { SPACETIME_MODES } from '../src/scenes/spacetime/spacetime.modes';
import { UNCERTAINTY_MODES } from '../src/scenes/uncertainty/uncertainty.modes';
import { WAVE_THEORY_MODES } from '../src/scenes/wave_theory/wave_theory.modes';
import { WORMHOLE_MODES } from '../src/scenes/wormhole/wormhole.modes';

describe('Phase 4 Quantum, Wave & Resonance Kernels', () => {
    it('computes Fraunhofer double-slit interference peaks, symmetry, and WKB tunneling decay', () => {
        expect(fraunhoferIntensity(0, 1200, 300, 520)).toBeCloseTo(1.0, 10);
        expect(fraunhoferIntensity(0.25, 1200, 300, 520)).toBeCloseTo(
            fraunhoferIntensity(-0.25, 1200, 300, 520),
            10,
        );
        // First destructive condition d*sin(theta) = lambda/2 => cos(pi/2) = 0
        const sinZero = 520 / (2 * 1200);
        expect(fraunhoferIntensity(Math.asin(sinZero), 1200, 300, 520)).toBeLessThan(1e-12);

        expect(wkbTransmission(1.2, 4.0)).toBeCloseTo(Math.exp(-9.6), 12);
        expect(wkbTransmission(1.2, 8.0)).toBeLessThan(wkbTransmission(1.2, 4.0));
        expect(heisenbergDeltaX(1.0) * 1.0).toBeCloseTo(0.5, 10);
    });

    it('exhibits genuine negative Wigner regions for Schrödinger cat states and normalizes to ~1', () => {
        const sep = 2.4;
        // At x = 0, cos(2*sep*p) hits -1 near p = pi/(2*sep), driving W < 0
        const pNeg = Math.PI / (2 * sep);
        const wNeg = wignerCatValue(0, pNeg, sep, 0);
        expect(wNeg).toBeLessThan(-0.05);

        // 2D Riemann integral over [-8, 8]^2 must equal ~1
        const step = 0.2;
        let integral = 0;
        for (let x = -8; x <= 8; x += step) {
            for (let p = -8; p <= 8; p += step) {
                integral += wignerCatValue(x, p, sep, 0) * step * step;
            }
        }
        expect(integral).toBeGreaterThan(0.98);
        expect(integral).toBeLessThan(1.02);
    });

    it('samples finite hydrogen orbitals (n=1..4) and valid Chladni / Peters-Mathews / spectral helpers', () => {
        for (let n = 1; n <= 4; n++) {
            const { positions, colors } = sampleHydrogenOrbital(n, Math.min(n - 1, 2), Math.min(n - 1, 1), 600);
            expect(positions.length).toBe(1800);
            expect(colors.length).toBe(1800);
            for (let i = 0; i < positions.length; i++) {
                expect(Number.isFinite(positions[i])).toBe(true);
                expect(Number.isFinite(colors[i])).toBe(true);
            }
        }

        expect(chladniAmplitude(0.5, 0.5, 3, 5)).toBeCloseTo(0, 12);
        expect(petersMathewsDrDt(4.0, 85)).toBeLessThan(petersMathewsDrDt(8.0, 85));
        const rgb = wavelengthToRgb(530);
        expect(rgb[1]).toBeGreaterThan(0.8);
    });
});

describe('Phase 4 Hamiltonian Ontology DAG Kernel', () => {
    it('maintains 15 nodes, contiguous layers 0..5, strict DAG edges, and conservative Verlet drift < 1e-4', () => {
        expect(ONTOLOGY_NODES.length).toBe(15);
        const layers = new Set(ONTOLOGY_NODES.map((n) => n.layer));
        expect([...layers].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);

        const layerById = new Map(ONTOLOGY_NODES.map((n) => [n.id, n.layer]));
        const inDegree = new Map(ONTOLOGY_NODES.map((n) => [n.id, 0]));
        const adj = new Map<string, string[]>(ONTOLOGY_NODES.map((n) => [n.id, []]));

        for (const edge of ONTOLOGY_EDGES) {
            const srcLayer = layerById.get(edge.source);
            const dstLayer = layerById.get(edge.target);
            expect(srcLayer).toBeDefined();
            expect(dstLayer).toBeDefined();
            expect(srcLayer!).toBeLessThanOrEqual(dstLayer!);
            adj.get(edge.source)!.push(edge.target);
            inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
        }

        // Kahn's topological sort proves strict acyclicity (DAG)
        const queue = ONTOLOGY_NODES.filter((n) => inDegree.get(n.id) === 0).map((n) => n.id);
        let visited = 0;
        while (queue.length > 0) {
            const u = queue.shift()!;
            visited++;
            for (const v of adj.get(u) ?? []) {
                const nextDeg = (inDegree.get(v) ?? 0) - 1;
                inDegree.set(v, nextDeg);
                if (nextDeg === 0) queue.push(v);
            }
        }
        expect(visited).toBe(ONTOLOGY_NODES.length);

        // wave_theory spec T8: the vacuum is the field's ground state (QFT → Vacuum, both layer 1)
        expect(ONTOLOGY_EDGES.some((e) => e.source === 'QUANTUM_FIELD' && e.target === 'QUANTUM_VACUUM')).toBe(true);
        expect(ONTOLOGY_EDGES.some((e) => e.source === 'QUANTUM_VACUUM')).toBe(false);
        expect(ONTOLOGY_NODES.filter((n) => n.layer === 0).map((n) => n.id)).toEqual(['SPACETIME']);

        const dag = new HamiltonianDagSystem();
        for (let i = 0; i < 200; i++) {
            dag.step(0.01, 1.0, 0.0);
        }
        expect(dag.relativeEnergyDrift(1.0)).toBeLessThan(1e-4);

        const initialK = dag.kineticEnergy();
        for (let i = 0; i < 100; i++) {
            dag.step(0.01, 1.0, 0.15);
        }
        expect(dag.kineticEnergy()).toBeLessThan(initialK + 1e-3);
    });
});

describe('Phase 4 Thermodynamics & Arrow of Time Kernels', () => {
    it('retraces SpecularGasSystem trajectories to < 1e-11 after Loschmidt v -> -v reversal', () => {
        const gas = new SpecularGasSystem(1500);
        const initialPos = new Float64Array(gas.pos);
        const s0 = gas.gridEntropy();

        for (let i = 0; i < 100; i++) {
            gas.step(0.025);
        }
        const sExpanded = gas.gridEntropy();
        expect(sExpanded).toBeGreaterThan(s0 + 1.0);

        gas.reverseVelocities();
        for (let i = 0; i < 100; i++) {
            gas.step(0.025);
        }

        let maxErr = 0;
        for (let i = 0; i < gas.pos.length; i++) {
            const err = Math.abs(gas.pos[i] - initialPos[i]);
            if (err > maxErr) maxErr = err;
        }
        expect(maxErr).toBeLessThan(1e-11);
    });

    it('accounts for Landauer erasure entropy ΔS = N_erased * ln(2) in MaxwellDemonSystem', () => {
        const demon = new MaxwellDemonSystem(120);
        for (let i = 0; i < 1500; i++) {
            demon.step(0.03, 1.0);
        }
        expect(demon.bitsErased).toBeGreaterThanOrEqual(demon.memoryCapacity);
        expect(demon.landauerEntropyKb()).toBeCloseTo(demon.bitsErased * Math.LN2, 12);
    });
});

describe('Phase 4 Wormhole, Relativity & Cosmology Kernels', () => {
    it('evaluates exact Flamm, Ellis, Alcubierre York theta, Lorentz gamma, and ΛCDM scale factor', () => {
        expect(flammEmbeddingZ(2.5, 2.5, 1)).toBe(0);
        expect(flammEmbeddingZ(5.0, 2.5, 1)).toBeCloseTo(-flammEmbeddingZ(5.0, 2.5, -1), 12);
        expect(ellisRadius(0, 3.0)).toBe(3.0);
        expect(ellisRadius(3.0, 3.0)).toBeCloseTo(3.0 * Math.cosh(1), 12);

        // Front wall (x > 0) contracts (theta < 0); aft wall (x < 0) expands (theta > 0)
        expect(alcubierreYorkTheta(4.0, 0, 0, 0, 1.0, 4.0, 1.2)).toBeLessThan(-0.1);
        expect(alcubierreYorkTheta(-4.0, 0, 0, 0, 1.0, 4.0, 1.2)).toBeGreaterThan(0.1);

        expect(lorentzGamma(0.8)).toBeCloseTo(1 / 0.6, 12);
        expect(Number.isFinite(lorentzGamma(0.999999))).toBe(true);

        const a5 = friedmannScaleFactor(5.0);
        const a138 = friedmannScaleFactor(13.8);
        const a20 = friedmannScaleFactor(20.0);
        expect(a138).toBeGreaterThan(0.95);
        expect(a138).toBeLessThan(1.05);
        expect(a5).toBeLessThan(a138);
        expect(a138).toBeLessThan(a20);
    });
});

describe('Phase 4 Full Catalog, 12-Module Registry & 47-Mode MathML Audit', () => {
    const ALL_MODE_TABLES: Record<string, ModeSpec[]> = {
        uncertainty: UNCERTAINTY_MODES,
        quantum: QUANTUM_MODES,
        resonance: RESONANCE_MODES,
        wave_theory: WAVE_THEORY_MODES,
        chaos: CHAOS_MODES,
        arrow: ARROW_MODES,
        fabric: FABRIC_MODES,
        blackhole: BLACKHOLE_MODES,
        wormhole: WORMHOLE_MODES,
        spacetime: SPACETIME_MODES,
        expansion: EXPANSION_MODES,
        cosmic: COSMIC_MODES,
    };

    it('registers all 12 catalog entries in SCENE_REGISTRY, and backed by compiled MathML across all 47 modes', async () => {
        expect(MODULE_CATALOG.length).toBe(12);
        let totalModes = 0;

        for (const mod of MODULE_CATALOG) {
            expect(SCENE_REGISTRY[mod.id]).toBeDefined();
            expect(getEquationMathML(mod.id)).toContain('<math');

            const modes = ALL_MODE_TABLES[mod.id];
            expect(modes).toBeDefined();
            expect(modes.length).toBeGreaterThanOrEqual(3);
            totalModes += modes.length;

            for (const mode of modes) {
                const modeMath = getEquationMathML(`${mod.id}:${mode.id}`);
                expect(modeMath, `Missing MathML for ${mod.id}:${mode.id}`).toContain('<math');
                expect(mode.slider.min).toBeLessThanOrEqual(mode.slider.defaultValue);
                expect(mode.slider.defaultValue).toBeLessThanOrEqual(mode.slider.max);
                expect(mode.slider.step).toBeGreaterThan(0);
            }

            const loaded = await SCENE_REGISTRY[mod.id].load();
            expect(loaded.id).toBe(mod.id);
            expect(loaded.getModes?.().length).toBe(modes.length);
            loaded.dispose();
        }

        expect(totalModes).toBe(47);
    });
});

describe('Scientific Accuracy Regressions', () => {
    it('keeps equations, units, and citations physically and bibliographically accurate', () => {
        expect(equationsSource['cosmic:bao']).toContain('147');
        expect(equationsSource['cosmic:bao']).not.toMatch(/\\rho_\\gamma\s*\\approx\s*147/);
        expect(equationsSource['cosmic:bao']).toMatch(/R\s*=\s*\\frac\{3\\rho_b\}\{4\\rho_\\gamma\}$/);

        expect(equationsSource.wormhole).toContain('2\\sqrt{b_0(r - b_0)}');
        expect(equationsSource['wormhole:morris-thorne']).toContain('2\\sqrt{b_0(r - b_0)}');
        expect(equationsSource['wormhole:alcubierre']).toContain('x - x_s');

        const hawking = BLACKHOLE_MODES.find((m) => m.id === 'hawking')!;
        expect(hawking.sources.some((s) => s.includes('Almheiri et al. (2021)'))).toBe(true);

        const expansion = MODULE_CATALOG.find((m) => m.id === 'expansion')!;
        const rhoSym = expansion.symbols.find((s) => s.symbol === 'ρ')!;
        expect(rhoSym.name).toBe('Mass Density');
        expect(rhoSym.unit).toBe('kg/m³');
    });

    it('enforces strictly causal edges (dr <= dt, dt > 0) in SpacetimeScene causal-net mode', () => {
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(45, 1.5, 0.1, 200);
        const mod = new SpacetimeScene();
        mod.mount({
            scene,
            camera,
            canvas: { clientWidth: 1280, clientHeight: 720 } as unknown as HTMLCanvasElement,
            wake: () => {},
        });
        mod.setMode('causal-net');
        mod.setParam(100);

        let lines: THREE.LineSegments | undefined;
        scene.traverse((o) => {
            if ((o as THREE.LineSegments).isLineSegments) lines = o as THREE.LineSegments;
        });
        expect(lines).toBeDefined();
        const arr = lines!.geometry.getAttribute('position').array as Float32Array;
        expect(arr.length).toBeGreaterThan(0);
        for (let i = 0; i < arr.length; i += 6) {
            const dt = arr[i + 4] - arr[i + 1];
            const dr = Math.hypot(arr[i + 3] - arr[i], arr[i + 5] - arr[i + 2]);
            expect(dt).toBeGreaterThan(0);
            expect(dr).toBeLessThanOrEqual(dt + 1e-6);
        }
        const telemetry = mod.getTelemetry();
        expect(telemetry.some((t) => t.label === 'Draw Calls')).toBe(false);
        expect(telemetry.some((t) => t.label === 'Causal Links')).toBe(true);
        mod.dispose();
    });

    it('places the Schwarzschild photon sphere ring at 1.5 r_s across masses', () => {
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(45, 1.5, 0.1, 200);
        const mod = new BlackHoleScene();
        mod.mount({
            scene,
            camera,
            canvas: { clientWidth: 1280, clientHeight: 720 } as unknown as HTMLCanvasElement,
            wake: () => {},
        });
        const checkRadius = (massSolar: number) => {
            const expectedRs = 1.0 + (massSolar / 100) * 2.2;
            const overlays = scene.getObjectByName('blackhole_overlays')!;
            const torus = overlays.children[0] as THREE.Mesh;
            const geomRadius = (torus.geometry as THREE.TorusGeometry).parameters.radius;
            expect(geomRadius * overlays.scale.x).toBeCloseTo(1.5 * expectedRs, 6);
        };
        checkRadius(30);
        mod.setParam(80);
        mod.update(1 / 60, 1 / 60);
        checkRadius(80);
        mod.dispose();
    });

    it('samples all requested hydrogen orbital points with finite coordinates', () => {
        const { positions, colors } = sampleHydrogenOrbital(4, 3, 1, 2000);
        expect(positions.length).toBe(2000 * 3);
        expect(colors.length).toBe(2000 * 3);
        let nonZero = 0;
        for (let i = 0; i < positions.length; i++) {
            expect(Number.isFinite(positions[i])).toBe(true);
            if (positions[i] !== 0) nonZero++;
        }
        expect(nonZero).toBeGreaterThan(5900);
    });
});
