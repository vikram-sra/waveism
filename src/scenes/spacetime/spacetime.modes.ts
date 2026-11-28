import type { ModeSpec } from '../../ontology/types';

export const SPACETIME_MODES: ModeSpec[] = [
    {
        id: 'light-cone',
        label: 'Light Cone',
        year: 'Minkowski, 1908',
        epistemicTier: 'established',
        equationKey: 'spacetime:light-cone',
        equationLabel: 'Causal Null Boundary',
        summary:
            'Every physical massive trajectory must remain strictly timelike inside the 45° future/past light cones where c²Δt² − Δr² ≥ 0.',
        caveat:
            'Events outside the light cone are spacelike-separated and cannot exchange causal signals.',
        waveismBridge:
            'The light cone bounds how wave disturbances propagate through the causal fabric.',
        slider: {
            label: 'Worldline Speed (β)',
            min: 0,
            max: 0.9,
            step: 0.02,
            defaultValue: 0.45,
            unit: ' c',
            decimals: 2,
        },
        sources: ['Taylor & Wheeler (1992). Spacetime Physics.'],
    },
    {
        id: 'dilation',
        label: 'Time Dilation',
        year: 'Einstein, 1905 / GPS',
        epistemicTier: 'established',
        equationKey: 'spacetime:dilation',
        equationLabel: 'Proper Time Factor',
        summary:
            'A moving clock ticks proper time dτ = dt/γ slower than an inertial reference clock; GPS satellites combine −7 µs/day SR velocity dilation with +45 µs/day GR gravitational blueshift (+38 µs/day net).',
        caveat:
            'Bounded strictly below c (|β| ≤ 0.995) so γ remains finite.',
        waveismBridge:
            'Internal oscillation rates scale inversely with Lorentz factor along accelerated worldlines.',
        slider: {
            label: 'Velocity (β)',
            min: 0,
            max: 0.995,
            step: 0.005,
            defaultValue: 0.8,
            unit: ' c',
            decimals: 3,
        },
        sources: ['Ashby, N. (2003). Living Reviews in Relativity 6, 1.'],
    },
    {
        id: 'lorentz',
        label: 'Lorentz Axes',
        year: 'Hendrik Lorentz, 1904',
        epistemicTier: 'established',
        equationKey: 'spacetime:lorentz',
        equationLabel: 'Hyperbolic Axis Scissoring',
        summary:
            'Boosted coordinates (ct′, x′) scissor symmetrically toward the invariant 45° null rays by ±arctan(β), preserving hyperbolas c²t² − x² = const.',
        caveat:
            '45° null worldlines remain invariant across every inertial boost.',
        waveismBridge:
            'Lorentz transformations rotate spacetime hyperbolically rather than preserving Euclidean simultaneity.',
        slider: {
            label: 'Boost (β)',
            min: -0.9,
            max: 0.9,
            step: 0.02,
            defaultValue: 0.5,
            unit: ' c',
            decimals: 2,
        },
        sources: ['Einstein, A. (1905). Annalen der Physik 17, 891.'],
    },
    {
        id: 'causal-net',
        label: 'Causal Set',
        year: 'Bombelli et al., 1987',
        epistemicTier: 'open_question',
        equationKey: 'spacetime:causal-net',
        equationLabel: 'Discrete Causal Partial Order',
        summary:
            '60 discrete spacetime events linked by causal precedence edges inside a single InstancedMesh + single LineSegments draw call (240 → 2 draw calls).',
        caveat:
            'Causal Set Theory is an active quantum-gravity research program, not yet empirically established.',
        waveismBridge:
            'Continuous geometry may emerge macroscopically from an underlying discrete causal network.',
        slider: {
            label: 'Event Coupling',
            min: 10,
            max: 100,
            step: 5,
            defaultValue: 60,
            unit: '%',
            decimals: 0,
        },
        sources: ['Bombelli, Lee, Meyer & Sorkin (1987). PRL 59, 521.'],
    },
];
