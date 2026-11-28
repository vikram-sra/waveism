import { describe, expect, it } from 'vitest';
import { MODULE_CATALOG } from '../src/ontology/catalog';
import {
    PLANCK_RD_MPC,
    ZEL_GRID,
    massShellEnergy,
    soundHorizonDragMpc,
    zeldovichDisplacement,
    zeldovichField,
    zeldovichHessians,
    zeldovichJacobianDet,
    zeldovichLatticeQ,
    zeldovichPositions,
    zeldovichShellCrossingD,
    symmetricMaxEigenvalue,
} from '../src/physics/cosmology';
import { COSMIC_MODES } from '../src/scenes/cosmic/cosmic.modes';
import { FABRIC_MODES } from '../src/scenes/fabric/fabric.modes';

const SEED = 1970;

describe('Cosmic: BAO sound horizon at the drag epoch', () => {
    it('reproduces the Planck 2018 r_d within 1 % at ω_m = 0.1430', () => {
        expect(Math.abs(soundHorizonDragMpc(0.143) / PLANCK_RD_MPC - 1)).toBeLessThan(0.01);
    });

    it('is finite at the slider min/default/max and strictly decreasing in ω_m', () => {
        const bao = COSMIC_MODES.find((m) => m.id === 'bao')!;
        for (const w of [bao.slider.min, bao.slider.defaultValue, bao.slider.max]) {
            expect(Number.isFinite(soundHorizonDragMpc(w))).toBe(true);
        }
        let prev = Number.POSITIVE_INFINITY;
        for (let w = bao.slider.min; w <= bao.slider.max + 1e-9; w += bao.slider.step) {
            const rd = soundHorizonDragMpc(w);
            expect(rd).toBeLessThan(prev);
            prev = rd;
        }
        expect(soundHorizonDragMpc(0.1)).toBeGreaterThan(155);
        expect(soundHorizonDragMpc(0.2)).toBeLessThan(140);
    });
});

describe("Cosmic: Zel'dovich approximation kernel", () => {
    const n = ZEL_GRID;
    const count = n * n * n;

    it('returns x === q at D = 0', () => {
        const out = zeldovichPositions(0, SEED, new Float64Array(count * 3));
        for (let i = 0; i < count; i += 97) {
            expect(out[i * 3]).toBe(zeldovichLatticeQ(i, n, 0));
            expect(out[i * 3 + 1]).toBe(zeldovichLatticeQ(i, n, 1));
            expect(out[i * 3 + 2]).toBe(zeldovichLatticeQ(i, n, 2));
        }
    });

    it('is deterministic for the same seed and differs for another seed', () => {
        const a = zeldovichPositions(0.8, SEED, new Float64Array(count * 3));
        const b = zeldovichPositions(0.8, SEED, new Float64Array(count * 3));
        const c = zeldovichPositions(0.8, SEED + 1, new Float64Array(count * 3));
        expect(Array.from(a)).toEqual(Array.from(b));
        expect(Array.from(a)).not.toEqual(Array.from(c));
    });

    it('has a curl-free displacement field ψ = −∇φ (|∇×ψ| < 1e-6)', () => {
        const f = zeldovichField(SEED);
        const h = 1e-4;
        const p = new Float64Array(3);
        const m = new Float64Array(3);
        const d = (q: [number, number, number], axis: number, comp: number): number => {
            const qp: [number, number, number] = [...q];
            const qm: [number, number, number] = [...q];
            qp[axis] += h;
            qm[axis] -= h;
            zeldovichDisplacement(f, qp[0], qp[1], qp[2], p);
            zeldovichDisplacement(f, qm[0], qm[1], qm[2], m);
            return (p[comp] - m[comp]) / (2 * h);
        };
        for (let s = 0; s < 20; s++) {
            const q: [number, number, number] = [0.31 * s + 0.1, 0.17 * s + 0.4, 0.53 * s + 0.2];
            const cx = d(q, 1, 2) - d(q, 2, 1);
            const cy = d(q, 2, 0) - d(q, 0, 2);
            const cz = d(q, 0, 1) - d(q, 1, 0);
            expect(Math.hypot(cx, cy, cz)).toBeLessThan(1e-6);
        }
    });

    it('is periodic in the box and keeps wrapped positions inside [0, L)', () => {
        const f = zeldovichField(SEED);
        const a = new Float64Array(3);
        const b = new Float64Array(3);
        zeldovichDisplacement(f, 0.7, 1.1, 2.3, a);
        zeldovichDisplacement(f, 0.7 + 2 * Math.PI, 1.1 - 2 * Math.PI, 2.3 + 4 * Math.PI, b);
        for (let c = 0; c < 3; c++) expect(b[c]).toBeCloseTo(a[c], 9);
        const out = zeldovichPositions(1.5 * zeldovichShellCrossingD(zeldovichHessians(SEED)), SEED, new Float64Array(count * 3));
        let lo = Infinity;
        let hi = -Infinity;
        for (const v of out) {
            lo = Math.min(lo, v);
            hi = Math.max(hi, v);
        }
        expect(lo).toBeGreaterThanOrEqual(0);
        expect(hi).toBeLessThan(2 * Math.PI);
    });

    it('flips the Jacobian sign across the shell-crossing growth D_sc', () => {
        const hess = zeldovichHessians(SEED);
        const dSc = zeldovichShellCrossingD(hess);
        expect(Number.isFinite(dSc) && dSc > 0).toBe(true);

        let argMax = 0;
        let lMax = -Infinity;
        for (let i = 0; i < count; i++) {
            const l = symmetricMaxEigenvalue(hess, i * 6);
            if (l > lMax) {
                lMax = l;
                argMax = i;
            }
        }
        // No particle has crossed before D_sc …
        for (let i = 0; i < count; i++) {
            expect(zeldovichJacobianDet(hess, 0.999 * dSc, i * 6)).toBeGreaterThan(0);
        }
        // … and the first-collapsing particle's Jacobian changes sign there.
        expect(zeldovichJacobianDet(hess, 0.999 * dSc, argMax * 6)).toBeGreaterThan(0);
        expect(zeldovichJacobianDet(hess, 1.001 * dSc, argMax * 6)).toBeLessThan(0);
    });
});

describe('Energy–momentum mass shell', () => {
    it('satisfies E² = p² + m² and E ≥ max(|p|, m)', () => {
        for (const m of [0, 0.2, 1, 2, 5]) {
            for (const p of [-7, -1, 0, 0.3, 2, 6, 1e3]) {
                const E = massShellEnergy(p, m);
                expect(Math.abs(E * E - p * p - m * m)).toBeLessThanOrEqual(1e-12 * E * E);
                expect(E).toBeGreaterThanOrEqual(Math.max(Math.abs(p), m));
            }
        }
    });
});

describe('Cosmic copy and Option A mode placement', () => {
    const IMPLEMENTATION_NOTE = /buffer|per-frame|\bcpu\b|\bgpu\b|upload|redundant|draw call|instanc/i;
    const emc2 = FABRIC_MODES.find((m) => m.id === 'emc2');

    it('keeps implementation notes out of summaries and caveats', () => {
        for (const mode of [...COSMIC_MODES, emc2!]) {
            expect(mode.summary, `${mode.id} summary`).not.toMatch(IMPLEMENTATION_NOTE);
            expect(mode.caveat, `${mode.id} caveat`).not.toMatch(IMPLEMENTATION_NOTE);
        }
    });

    it('names r_d and the drag epoch in the BAO copy', () => {
        const bao = COSMIC_MODES.find((m) => m.id === 'bao')!;
        expect(bao.summary).toContain('r_d');
        expect(bao.summary).toContain('drag');
    });

    it('has no "quantum" in the cosmic catalog summary', () => {
        const cosmic = MODULE_CATALOG.find((m) => m.id === 'cosmic')!;
        expect(cosmic.summary.toLowerCase()).not.toContain('quantum');
        expect(cosmic.scaleLabel).toBe('10²³–10²⁵ m');
        expect(cosmic.scaleOrder).toBe(25);
    });

    it('labels emc2 rest mass in GeV/c²', () => {
        expect(emc2).toBeDefined();
        expect(emc2!.slider.unit.trim()).toBe('GeV/c²');
        expect(emc2!.equationKey).toBe('fabric:emc2');
    });

    it('moves emc2 to fabric and adds zeldovich to cosmic', () => {
        expect(COSMIC_MODES.map((m) => m.id)).toEqual(['web', 'zeldovich', 'bao']);
        expect(FABRIC_MODES.map((m) => m.id)).toContain('emc2');
        expect(COSMIC_MODES.some((m) => m.id === 'emc2')).toBe(false);
    });
});
