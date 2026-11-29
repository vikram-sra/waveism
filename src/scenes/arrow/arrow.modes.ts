import type { ModeSpec } from '../../ontology/types';

export const ARROW_MODES: ModeSpec[] = [
    {
        id: 'entropy',
        label: 'Loschmidt Gas',
        year: 'Boltzmann, 1877 / Loschmidt',
        epistemicTier: 'established',
        equationKey: 'arrow:entropy',
        equationLabel: 'Boltzmann Entropy',
        summary:
            '3,000 micro-reversible particles expand from a tight low-entropy core at the center into a 6×6×6 volume with exact specular walls. Tap anywhere on the box to reverse all velocities (v → −v) and watch trajectories retrace back to order.',
        caveat:
            'The thermodynamic arrow arises from low-entropy initial conditions (Past Hypothesis) plus overwhelming phase-space volume, not time-asymmetric micro-laws.',
        waveismBridge:
            'Coarse-grained drift from tight phase localization toward uniform volume filling defines the macroscopic arrow of time.',
        slider: {
            label: 'Thermal Agitation',
            min: 0,
            max: 100,
            step: 2,
            defaultValue: 50,
            unit: '%',
            decimals: 0,
        },
        sources: ['Boltzmann, L. (1877). Wiener Berichte 76, 373.'],
    },
    {
        id: 'demon',
        label: "Maxwell's Demon",
        year: 'Landauer, 1961 / Bennett, 1982',
        epistemicTier: 'established',
        equationKey: 'arrow:demon',
        equationLabel: "Landauer's Principle",
        summary:
            'A Demon sorts fast (red) and slow (blue) molecules into separate chambers while storing 1 bit per passage in a finite 16-bit register. When memory fills, resetting it dissipates ≥ k_B ln 2 entropy per bit.',
        caveat:
            'Information is physical: an infinite frictionless sorter cannot beat the Second Law once memory erasure is included.',
        waveismBridge:
            'Knowledge acquisition and thermodynamic entropy share a strict physical accounting bound.',
        slider: {
            label: 'Gate Efficiency',
            min: 10,
            max: 100,
            step: 2,
            defaultValue: 80,
            unit: '%',
            decimals: 0,
        },
        sources: ['Landauer, R. (1961). IBM J. Res. Dev. 5, 183.'],
    },
    {
        id: 'block',
        label: 'Temporal Block',
        year: 'Minkowski, 1908',
        epistemicTier: 'open_question',
        equationKey: 'arrow:block',
        equationLabel: 'Lorentzian 4-Manifold',
        summary:
            'Foliates 4D Minkowski spacetime into observer-dependent simultaneity slices separated by the Lorentz metric with opposite temporal sign (−c²dt²).',
        caveat:
            'Relativity constrains simultaneity, while the metaphysical debate between Eternalism ("static block") and Growing-Block / Presentism remains philosophical.',
        waveismBridge:
            'Past, present, and future events sit geometrically along a single 4D causal continuum.',
        slider: {
            label: 'Time Slice',
            min: 0,
            max: 100,
            step: 1,
            defaultValue: 50,
            unit: '%',
            decimals: 0,
        },
        sources: ['Minkowski, H. (1908). Raum und Zeit.'],
    },
];
