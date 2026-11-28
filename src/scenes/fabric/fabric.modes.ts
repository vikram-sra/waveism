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
    {
        id: 'emc2',
        label: 'Energy–Momentum',
        year: 'Einstein 1905 / Minkowski 1908',
        epistemicTier: 'established',
        equationKey: 'fabric:emc2',
        equationLabel: 'Relativistic Dispersion',
        summary:
            'Energy, momentum, and rest mass obey the Lorentz-invariant dispersion relation E² = (pc)² + (m₀c²)², forming mass-shell hyperboloids in momentum space, asymptotic to the null cone E = pc. For the matching Klein–Gordon wave, rest mass opens a frequency gap ω₀ = m₀c²/ħ.',
        caveat:
            'E₀ = m₀c² is the rest energy, the p = 0 point of the shell. Photons (m₀ = 0) have E = pc.',
        waveismBridge: 'Analogy: mass behaves like a waveguide cutoff.',
        slider: {
            label: 'Rest Mass (m₀)',
            min: 0,
            max: 5.0,
            step: 0.2,
            defaultValue: 2.0,
            unit: ' GeV/c²',
            decimals: 1,
        },
        sources: [
            'Einstein, Ann. Phys. 18, 639 (1905)',
            'Taylor & Wheeler, Spacetime Physics 2nd ed. (1992), ch. 7',
            'Okun, Physics Today 42(6), 31 (1989)',
            'Peskin & Schroeder (1995), ch. 2',
        ],
    },
];
