import type { ModeSpec } from '../../ontology/types';

export const FABRIC_MODES: ModeSpec[] = [
    {
        id: 'simultaneity',
        label: 'Lorentz Shear',
        year: 'Einstein, 1905 / Minkowski, 1908',
        epistemicTier: 'established',
        equationKey: 'fabric:simultaneity',
        equationLabel: 'Relativity of Simultaneity',
        summary:
            'Inertial observers moving at β = v/c shear their space and time axes symmetrically by ±arctan(β) inside the 45° light cone. Distant events simultaneous for one frame occur in different order for another.',
        caveat:
            'No absolute cosmic "Now" exists in Special Relativity—only causal partial order inside light cones is invariant.',
        waveismBridge:
            'Simultaneity surfaces act as observer-dependent slices through an underlying 4D Lorentzian geometry.',
        slider: {
            label: 'Relative Velocity (β)',
            min: -0.9,
            max: 0.9,
            step: 0.02,
            defaultValue: 0.45,
            unit: ' c',
            decimals: 2,
        },
        sources: ['Einstein, A. (1905). Annalen der Physik 17, 891.'],
    },
    {
        id: 'expansion',
        label: 'Metric Stretch',
        year: 'Friedmann–Lemaître, 1922',
        epistemicTier: 'established',
        equationKey: 'fabric:expansion',
        equationLabel: 'Comoving Scale Factor',
        summary:
            'Cosmological expansion stretches comoving coordinates between unbound clusters while gravitationally bound galaxies retain constant physical size.',
        caveat:
            'Galaxies, stars, and atoms do not expand internally with the Hubble flow.',
        waveismBridge:
            'Illustrates how background metric evolution separates unbound systems while local binding holds internal modes fixed.',
        slider: {
            label: 'Scale Factor a(t)',
            min: 1.0,
            max: 4.5,
            step: 0.1,
            defaultValue: 2.0,
            unit: '×',
            decimals: 1,
        },
        sources: ['Peebles, P.J.E. (1993). Principles of Physical Cosmology.'],
    },
    {
        id: 'diffusion',
        label: 'Thermal Diffusion',
        year: 'Einstein, 1905 (Brownian)',
        epistemicTier: 'established',
        equationKey: 'fabric:diffusion',
        equationLabel: 'Mean-Square Displacement',
        summary:
            'Random molecular collisions drive a Gaussian spreading process whose mean-square radius grows linearly with time: ⟨r²⟩ = 6Dt.',
        caveat:
            'Diffusion models stochastic thermal spreading; resetting the diffusivity D = 0 halts further dispersion (use Reset to re-concentrate).',
        waveismBridge:
            'Uncorrelated phase fluctuations erase localized coherence monotonically over time.',
        slider: {
            label: 'Diffusivity (D)',
            min: 0,
            max: 100,
            step: 2,
            defaultValue: 40,
            unit: '%',
            decimals: 0,
        },
        sources: ['Einstein, A. (1905). Annalen der Physik 17, 549.'],
    },
];
