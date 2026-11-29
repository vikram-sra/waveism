import type { ModeSpec } from '../../ontology/types';

export const WORMHOLE_MODES: ModeSpec[] = [
    {
        id: 'morris-thorne',
        label: 'Morris–Thorne',
        year: 'Morris & Thorne, 1988',
        epistemicTier: 'open_question',
        equationKey: 'wormhole:morris-thorne',
        equationLabel: 'Flamm / Throat Embedding',
        summary:
            'A smooth spherical throat of radius b₀ connecting two asymptotically flat regions via the constant-shape-function (b(r) = b₀) Flamm embedding z(r) = ±2√(b₀(r − b₀)).',
        caveat:
            'Keeping a traversable throat open violates the Null Energy Condition (NEC), requiring exotic negative energy density not confirmed in macroscopic quantities.',
        waveismBridge:
            'Illustrates non-trivial spatial topology where distant coordinates share a short geometric bridge.',
        slider: {
            label: 'Throat Radius (b₀)',
            min: 1.5,
            max: 6.0,
            step: 0.25,
            defaultValue: 3.0,
            unit: ' r₀',
            decimals: 2,
        },
        sources: ['Morris, M.S., & Thorne, K.S. (1988). Am. J. Phys. 56, 395.'],
    },
    {
        id: 'ellis',
        label: 'Ellis Drainhole',
        year: 'Homer Ellis, 1973',
        epistemicTier: 'open_question',
        equationKey: 'wormhole:ellis',
        equationLabel: 'Ellis Catenoid Metric',
        summary:
            'A horizonless static spherically symmetric spacetime with minimal throat circumference 2πb₀ whose 2D equatorial slice embeds as a minimal catenoid r(z) = b₀ cosh(z/b₀).',
        caveat:
            'Requires a ghost scalar field with wrong-sign kinetic energy and exhibits linear instability.',
        waveismBridge:
            'Minimal-surface geometry minimizes local curvature tension across the bridge.',
        slider: {
            label: 'Throat Aperture (b₀)',
            min: 1.5,
            max: 5.5,
            step: 0.25,
            defaultValue: 2.8,
            unit: ' r₀',
            decimals: 2,
        },
        sources: ['Ellis, H.G. (1973). J. Math. Phys. 14, 104.'],
    },
    {
        id: 'alcubierre',
        label: 'Alcubierre Warp',
        year: 'Miguel Alcubierre, 1994',
        epistemicTier: 'open_question',
        equationKey: 'wormhole:alcubierre',
        equationLabel: 'York Extrinsic Curvature (θ)',
        summary:
            'Visualizes the York expansion scalar θ = v_s ((x − x_s)/r_s) df/dr_s: spacetime contracts ahead of the bubble (blue, θ < 0) and expands behind (crimson, θ > 0).',
        caveat:
            'Requires vast negative energy density violating weak/null energy conditions, and the bubble wall lies causally disconnected from the interior pilot.',
        waveismBridge:
            'Shows how asymmetric metric contraction and expansion transport a flat interior pocket without local superluminal motion.',
        slider: {
            label: 'Warp Velocity (v_s)',
            min: 0.2,
            max: 3.0,
            step: 0.1,
            defaultValue: 1.2,
            unit: ' c',
            decimals: 1,
        },
        sources: ['Alcubierre, M. (1994). Classical and Quantum Gravity 11, L73.'],
    },
];
