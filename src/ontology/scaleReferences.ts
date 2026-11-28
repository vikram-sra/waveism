import type { EpistemicTier } from './types';

/**
 * Real reference lengths shown under the home-atlas ruler read-out ("≈ 10⁻¹⁵ m · proton").
 * Spec: docs/specs/scale-references.md (phd-spec-auditor; approved by the maintainer 2026-11-28).
 * Keyed on physical exponents, never on ruler position, so module changes don't move these.
 */
export interface ScaleReference {
    /** log10(L / 1 m); an integer unless rounding would be off by more than ×2 (then one decimal). */
    readonly exponent: number;
    /** Noun phrase, ≤ 22 code points. Probe/derived lengths name the length, not an object. */
    readonly label: string;
    /** Which length is meant, with its approximate value and unit. */
    readonly lengthNote: string;
    readonly tier: Exclude<EpistemicTier, 'waveism_metaphor'>;
    /** Keys into SCALE_REFERENCE_SOURCES. */
    readonly sources: readonly string[];
    /** Required for open questions and for probe/derived lengths. */
    readonly caveat?: string;
}

export const SCALE_REFERENCE_SOURCES: Readonly<Record<string, string>> = Object.freeze({
    S1: 'Tiesinga et al., CODATA 2018, Rev. Mod. Phys. 93, 025010 (2021)',
    S2: 'Hossenfelder, Living Rev. Relativ. 16, 2 (2013); Garay, Int. J. Mod. Phys. A 10, 145 (1995)',
    S3: 'Bird et al., ApJ 441, 144 (1995)',
    S4: 'Particle Data Group, Phys. Rev. D 110, 030001 (2024)',
    S5: 'Pohl et al., Nature 466, 213 (2010)',
    S6: 'Noda, Front. Microbiol. 2, 269 (2012)',
    S7: 'Hall, Guyton and Hall Textbook of Medical Physiology, "Red Blood Cells"',
    S8: 'NCD Risk Factor Collaboration, eLife 5, e13410 (2016)',
    S9: 'NASA NSSDCA, Earth Fact Sheet',
    S10: 'IAU 2015 Resolution B3; Prša et al., AJ 152, 41 (2016)',
    S11: 'IAU 2012 Resolution B2',
    S12: 'Event Horizon Telescope Collaboration, ApJL 875, L1 & L6 (2019)',
    S13: 'Gaia Collaboration, Gaia DR3 Summary, A&A 674, A1 (2023)',
    S14: 'Bland-Hawthorn & Gerhard, ARA&A 54, 529 (2016)',
    S15: 'López-Corredoira et al., A&A 612, L8 (2018)',
    S16: 'McConnachie, AJ 144, 4 (2012)',
    S17: 'Planck Collaboration, Planck 2018 results VI, A&A 641, A6 (2020)',
    S18: 'Riess et al., ApJL 934, L7 (2022)',
});

const ref = (r: ScaleReference): ScaleReference => Object.freeze({ ...r, sources: Object.freeze([...r.sources]) });

export const SCALE_REFERENCES: readonly ScaleReference[] = Object.freeze([
    ref({
        exponent: -35,
        label: 'Planck length',
        lengthNote: 'ℓ_P = √(ħG/c³) ≈ 1.6×10⁻³⁵ m',
        tier: 'open_question',
        sources: ['S1', 'S2'],
        caveat: 'The value is a CODATA constant; whether it is a physical minimum length is untested.',
    }),
    ref({
        exponent: -27,
        label: 'cosmic-ray wavelength',
        lengthNote: 'ħc/E of the highest-energy cosmic ray recorded (3.2×10²⁰ eV, 1991) ≈ 6×10⁻²⁸ m',
        tier: 'established',
        sources: ['S3', 'S1'],
        caveat: 'A lab-frame wavelength, not the size of anything.',
    }),
    ref({
        exponent: -20,
        label: 'LHC resolving scale',
        lengthNote: 'ħc/√s at √s = 13.6 TeV ≈ 1.5×10⁻²⁰ m',
        tier: 'established',
        sources: ['S4', 'S1'],
        caveat: 'Best-case probe distance; quark collisions resolve about 10⁻¹⁹ m.',
    }),
    ref({
        exponent: -15,
        label: 'proton',
        lengthNote: 'charge radius ≈ 0.84 fm (diameter ≈ 1.7×10⁻¹⁵ m)',
        tier: 'established',
        sources: ['S1', 'S5'],
    }),
    ref({
        exponent: -10,
        label: 'hydrogen atom',
        lengthNote: 'Bohr radius ≈ 5.3×10⁻¹¹ m (diameter ≈ 1.1×10⁻¹⁰ m)',
        tier: 'established',
        sources: ['S1'],
    }),
    ref({
        exponent: -7,
        label: 'influenza virus',
        lengthNote: 'virion diameter ≈ 100 nm',
        tier: 'established',
        sources: ['S6'],
    }),
    ref({
        exponent: -5,
        label: 'red blood cell',
        lengthNote: 'disc diameter ≈ 7.8 µm',
        tier: 'established',
        sources: ['S7'],
    }),
    ref({
        exponent: 0,
        label: 'human height',
        lengthNote: 'adult height ≈ 1.6–1.8 m',
        tier: 'established',
        sources: ['S8'],
    }),
    ref({
        exponent: 7,
        label: 'Earth',
        lengthNote: 'diameter ≈ 12 742 km',
        tier: 'established',
        sources: ['S9'],
    }),
    ref({
        exponent: 9,
        label: 'Sun',
        lengthNote: 'diameter ≈ 1.39×10⁹ m',
        tier: 'established',
        sources: ['S10'],
    }),
    ref({
        exponent: 11,
        label: 'Earth–Sun distance',
        lengthNote: '1 au = 1.496×10¹¹ m',
        tier: 'established',
        sources: ['S11'],
    }),
    ref({
        exponent: 13,
        label: 'M87* black hole',
        lengthNote: 'Schwarzschild radius ≈ 1.9×10¹³ m (M ≈ 6.5×10⁹ M☉)',
        tier: 'established',
        sources: ['S12'],
        caveat: 'The horizon radius is computed from the EHT-measured mass; the shadow, not the horizon, is imaged.',
    }),
    ref({
        exponent: 16.6,
        label: 'nearest-star distance',
        lengthNote: 'Sun → Proxima Centauri ≈ 1.30 pc = 4.0×10¹⁶ m',
        tier: 'established',
        sources: ['S13'],
    }),
    ref({
        exponent: 21,
        label: 'Milky Way disk',
        lengthNote: 'stellar disk diameter, order of 30 kpc ≈ 1×10²¹ m',
        tier: 'established',
        sources: ['S14', 'S15'],
        caveat: 'The disk fades out exponentially; any "diameter" depends on the cutoff chosen.',
    }),
    ref({
        exponent: 22.4,
        label: 'distance to Andromeda',
        lengthNote: '≈ 0.78 Mpc = 2.4×10²² m',
        tier: 'established',
        sources: ['S16'],
    }),
    ref({
        exponent: 24.7,
        label: 'baryon acoustic scale',
        lengthNote: 'sound horizon r_d ≈ 147 Mpc = 4.5×10²⁴ m (comoving)',
        tier: 'established',
        sources: ['S17'],
        caveat: 'A statistical clustering length in the cosmic web, not a single object.',
    }),
    ref({
        exponent: 26,
        label: 'Hubble radius',
        lengthNote: 'c/H₀ ≈ 1.3–1.4×10²⁶ m (≈ 14 Gly)',
        tier: 'established',
        sources: ['S17', 'S18'],
        caveat: 'Not the edge of the universe; the observable radius is about 3× larger.',
    }),
]);

/** Accept a match only within this many decades ("order of" ≈ a factor of ~32 either way). */
export const SCALE_MATCH_DECADES = 1.5;
const HYSTERESIS_DECADES = 1.6;
const SWITCH_MARGIN_DECADES = 0.1;

/**
 * Nearest reference to a continuous log10(metres) exponent, or null when nothing is catalogued
 * within ±1.5 decades. Ties go to the smaller exponent. Passing the previous match adds
 * hysteresis so the label doesn't flicker between neighbours.
 */
export function nearestScaleReference(e: number, prev: ScaleReference | null = null): ScaleReference | null {
    if (!Number.isFinite(e)) return null;
    let best: ScaleReference | null = null;
    let bestD = Infinity;
    for (const r of SCALE_REFERENCES) {
        const d = Math.abs(e - r.exponent);
        if (d < bestD) {
            bestD = d;
            best = r;
        }
    }
    if (prev && Math.abs(e - prev.exponent) <= HYSTERESIS_DECADES) {
        const prevD = Math.abs(e - prev.exponent);
        if (!best || prevD - bestD <= SWITCH_MARGIN_DECADES + 1e-9) return prev;
    }
    return best && bestD <= SCALE_MATCH_DECADES ? best : null;
}
