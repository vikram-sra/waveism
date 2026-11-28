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
            'Matter forms walls, filaments and halos around underdense voids (δ ≈ −0.8 at void centres), grown by gravity from fluctuations seen in the CMB at ΔT/T ~ 10⁻⁵. Galaxies are biased tracers of this mostly dark-matter structure.',
        caveat:
            'Schematic: galaxies are scattered around hand-placed filaments, not evolved from initial conditions. The slider tightens clustering; it is not cosmic time.',
        waveismBridge:
            'Analogy: like rain draining off uneven ground into channels, gravity drains matter out of slightly emptier regions into walls and filaments.',
        slider: {
            label: 'Clustering (schematic)',
            min: 0,
            max: 100,
            step: 2,
            defaultValue: 70,
            unit: '%',
            decimals: 0,
        },
        sources: [
            "Zel'dovich, A&A 5, 84 (1970)",
            'Bond, Kofman & Pogosyan, Nature 380, 603 (1996)',
            'Cautun et al., MNRAS 441, 2923 (2014)',
            'Gott et al., ApJ 624, 463 (2005)',
            'Planck 2018 I, A&A 641, A1 (2020)',
        ],
    },
    {
        id: 'zeldovich',
        label: "Zel'dovich Pancakes",
        year: "Zel'dovich, 1970",
        epistemicTier: 'established',
        equationKey: 'cosmic:zeldovich',
        equationLabel: "Zel'dovich Approximation",
        summary:
            'Each mass element moves along a straight line set by the initial potential, x = q − D∇φ. Matter collapses first along one axis into sheets (pancakes), then into filaments.',
        caveat:
            'Approximation: exact in 1D before shell crossing, and invalid once streams cross (D > D_sc). The initial field is a seeded toy spectrum, not ΛCDM.',
        waveismBridge:
            'Analogy: like light focused into caustics by a rippled pool surface, matter flows focus into bright sheets.',
        slider: {
            label: 'Growth D/D_sc',
            min: 0,
            max: 1.5,
            step: 0.05,
            defaultValue: 1.0,
            unit: '',
            decimals: 2,
        },
        sources: [
            "Zel'dovich, A&A 5, 84 (1970)",
            "Shandarin & Zel'dovich, Rev. Mod. Phys. 61, 185 (1989)",
        ],
    },
    {
        id: 'bao',
        label: 'BAO Sound Horizon',
        year: "Peebles–Yu & Sunyaev–Zel'dovich 1970 / SDSS & 2dFGRS 2005",
        epistemicTier: 'established',
        equationKey: 'cosmic:bao',
        equationLabel: 'Acoustic Sound Horizon',
        summary:
            'Sound waves in the early photon–baryon plasma stalled at the baryon drag epoch (z ≈ 1060), leaving a preferred galaxy separation r_d ≈ 147 Mpc comoving (≈ 4.5×10²⁴ m). This standard ruler constrains expansion history, dark energy and curvature.',
        caveat:
            'BAO features appear statistically in galaxy two-point correlation functions rather than as isolated glowing bubbles. The CMB acoustic peaks record the same physics at r_* ≈ 144 Mpc. Survey papers often quote ≈ 99 h⁻¹ Mpc.',
        waveismBridge:
            'Analogy: each early overdensity rang like a struck bell; the outgoing sound shell stalled and froze as a faint ring.',
        slider: {
            label: 'Matter density ω_m = Ω_m h²',
            min: 0.1,
            max: 0.2,
            step: 0.001,
            defaultValue: 0.143,
            unit: '',
            decimals: 3,
        },
        sources: [
            'Peebles & Yu, ApJ 162, 815 (1970)',
            "Sunyaev & Zel'dovich, Ap&SS 7, 3 (1970)",
            'Eisenstein et al., ApJ 633, 560 (2005)',
            'Cole et al., MNRAS 362, 505 (2005)',
            'Planck 2018 VI, A&A 641, A6 (2020), Table 2',
            'Eisenstein & Hu, ApJ 496, 605 (1998)',
        ],
    },
];
