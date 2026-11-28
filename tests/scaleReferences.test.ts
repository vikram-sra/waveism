import { describe, expect, it } from 'vitest';
import {
    SCALE_MATCH_DECADES,
    SCALE_REFERENCE_SOURCES,
    SCALE_REFERENCES,
    nearestScaleReference,
} from '../src/ontology/scaleReferences';

const byLabel = (label: string) => SCALE_REFERENCES.find((r) => r.label === label)!;

describe('Ruler reference scales — data invariants (spec_scale_references.md §7)', () => {
    it('spans the ruler clamp with strictly increasing exponents and no gap over 8 decades', () => {
        expect(SCALE_REFERENCES.length).toBeGreaterThanOrEqual(12);
        expect(SCALE_REFERENCES.length).toBeLessThanOrEqual(18);
        expect(SCALE_REFERENCES[0].exponent).toBe(-35);
        expect(SCALE_REFERENCES[SCALE_REFERENCES.length - 1].exponent).toBe(26);
        for (let i = 0; i < SCALE_REFERENCES.length; i++) {
            const e = SCALE_REFERENCES[i].exponent;
            expect(Number.isFinite(e)).toBe(true);
            expect(e).toBeGreaterThanOrEqual(-35);
            expect(e).toBeLessThanOrEqual(26);
            // Integer, or one decimal only where rounding would be off by more than a factor of 2
            if (!Number.isInteger(e)) {
                expect(Number.isInteger(Math.round(e * 10))).toBe(true);
                // 24.7 sits exactly on the 0.3 boundary (log10 4.5e24 = 24.65), so allow float slack
                expect(Math.abs(e - Math.round(e))).toBeGreaterThan(0.3 - 1e-9);
            }
            if (i > 0) {
                const gap = e - SCALE_REFERENCES[i - 1].exponent;
                expect(gap).toBeGreaterThan(0);
                expect(gap).toBeLessThanOrEqual(8);
            }
        }
    });

    it('keeps labels short, honest noun phrases with units and real sources', () => {
        for (const r of SCALE_REFERENCES) {
            expect([...r.label].length, r.label).toBeLessThanOrEqual(22);
            expect(r.label.trim()).toBe(r.label);
            expect(r.label).not.toBe('');
            expect(r.label).not.toMatch(/(smallest|largest|edge|size of the universe|\bis\b)/i);
            expect(r.lengthNote).toMatch(/\d/);
            expect(r.lengthNote).toMatch(/\bm\b|km|µm|nm|fm|pc|kpc|Mpc|au|ly|Gly|Mly/);
            expect(r.sources.length).toBeGreaterThan(0);
            for (const s of r.sources) expect(SCALE_REFERENCE_SOURCES[s], `${r.label} → ${s}`).toBeTruthy();
            expect(['established', 'open_question']).toContain(r.tier);
            if (r.tier === 'open_question') expect(r.caveat?.trim()).toBeTruthy();
        }
        expect(byLabel('Planck length').tier).toBe('open_question');
        expect(Object.isFrozen(SCALE_REFERENCES)).toBe(true);
        expect(Object.isFrozen(SCALE_REFERENCES[0])).toBe(true);
    });
});

describe('Ruler reference scales — matching rule', () => {
    it('matches the nearest entry within ±1.5 decades, inclusive, and returns null in blank bands', () => {
        expect(SCALE_MATCH_DECADES).toBe(1.5);
        expect(nearestScaleReference(-15)?.label).toBe('proton');
        expect(nearestScaleReference(-13.5)?.label).toBe('proton');
        expect(nearestScaleReference(-13.4)).toBeNull();
        expect(nearestScaleReference(-31)).toBeNull();
        expect(nearestScaleReference(-23)).toBeNull();
        expect(nearestScaleReference(3)).toBeNull();
        expect(nearestScaleReference(-12.5)).toBeNull();
        expect(nearestScaleReference(-35)?.label).toBe('Planck length');
        expect(nearestScaleReference(26)?.label).toBe('Hubble radius');
    });

    it('breaks exact ties toward the smaller exponent and rejects non-finite input', () => {
        // Exact midpoint between Milky Way (21) and Andromeda (22.4)
        expect(nearestScaleReference((21 + 22.4) / 2)?.label).toBe('Milky Way disk');
        expect(nearestScaleReference(Number.NaN)).toBeNull();
        expect(nearestScaleReference(Number.POSITIVE_INFINITY)).toBeNull();
        expect(nearestScaleReference(Number.NEGATIVE_INFINITY)).toBeNull();
    });

    it('holds the previous match until a neighbour is clearly closer (no flicker)', () => {
        const mw = byLabel('Milky Way disk');
        expect(nearestScaleReference(21.75, mw)?.label).toBe('Milky Way disk');
        expect(nearestScaleReference(21.85, mw)?.label).toBe('distance to Andromeda');
        expect(nearestScaleReference(-15)).toBe(nearestScaleReference(-15));
    });
});
