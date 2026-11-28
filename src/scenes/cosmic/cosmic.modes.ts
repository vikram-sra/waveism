import type { ModeSpec } from '../../ontology/types';

export const COSMIC_MODES: ModeSpec[] = [
    {
        id: 'web',
        label: 'Cosmic Web',
        year: "Zel'dovich, 1970 / SDSS",
        epistemicTier: 'established',
        equationKey: 'cosmic:web',
        equationLabel: 'Overdensity Contrast Field',
        summary:
            "3,500 galaxies trace the cosmic web of sheets, filaments, and deep voids formed via gravitational instability from tiny primordial density fluctuations δ = (ρ − ρ̄)/ρ̄.",
        caveat:
            'Slider updates the filament geometry strictly on input change—no redundant per-frame CPU buffer uploads.',
        waveismBridge:
            'Gravitational amplification sculpts faint primordial acoustic waves into vast galactic filaments.',
        slider: {
            label: 'Filament Contrast',
            min: 0,
            max: 100,
            step: 2,
            defaultValue: 70,
            unit: '%',
            decimals: 0,
        },
        sources: ["Zel'dovich, Y.B. (1970). A&A 5, 84."],
    },
    {
        id: 'bao',
        label: 'BAO Sound Horizon',
        year: 'Eisenstein et al., 2005',
        epistemicTier: 'established',
        equationKey: 'cosmic:bao',
        equationLabel: 'Acoustic Sound Horizon',
        summary:
            'Spherical density shells frozen at recombination (r_s ≈ 147 Mpc comoving) serve as a cosmological standard ruler for measuring dark energy and cosmic curvature.',
        caveat:
            'BAO features appear statistically in galaxy two-point correlation functions rather than as isolated glowing bubbles.',
        waveismBridge:
            'Standing acoustic waves in the early universe left a measurable spherical imprint across cosmic scales.',
        slider: {
            label: 'Shell Scale (r_s)',
            min: 50,
            max: 200,
            step: 5,
            defaultValue: 147,
            unit: ' Mpc',
            decimals: 0,
        },
        sources: ['Eisenstein et al. (2005). ApJ 633, 560.'],
    },
    {
        id: 'emc2',
        label: 'Energy–Momentum',
        year: 'Einstein, 1905 / Dirac, 1928',
        epistemicTier: 'established',
        equationKey: 'cosmic:emc2',
        equationLabel: 'Relativistic Dispersion',
        summary:
            'Energy, momentum, and rest mass obey the Lorentz-invariant dispersion relation E² = (pc)² + (m₀c²)², forming mass-shell hyperboloids asymptotic to the massless light cone.',
        caveat:
            'E = mc² applies strictly at p = 0; massless photons carry energy E = pc despite having m₀ = 0.',
        waveismBridge:
            'Rest mass acts like a non-zero dispersion gap ω₀ in the relativistic wave dispersion relation.',
        slider: {
            label: 'Rest Mass (m₀)',
            min: 0,
            max: 5.0,
            step: 0.2,
            defaultValue: 2.0,
            unit: ' GeV',
            decimals: 1,
        },
        sources: ['Einstein, A. (1905). Annalen der Physik 18, 639.'],
    },
];
