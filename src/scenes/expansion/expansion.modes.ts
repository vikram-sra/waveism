import type { ModeSpec } from '../../ontology/types';

export const EXPANSION_MODES: ModeSpec[] = [
    {
        id: 'hubble',
        label: 'Hubble Flow',
        year: 'Hubble, 1929 / Riess–Perlmutter, 1998',
        epistemicTier: 'established',
        equationKey: 'expansion:hubble',
        equationLabel: 'Hubble–Lemaître Law',
        summary:
            '300 galaxies follow a single synchronized scale factor a(t) = 1/(1+z) with velocity v = H₀ d and cosmological redshift color shift.',
        caveat:
            'Expansion occurs uniformly everywhere without a cosmic center or outer spatial edge; local Hubble constant tension (~73 vs 67.4 km/s/Mpc) remains under active study.',
        waveismBridge:
            'Uniform metric expansion stretches all inter-cluster wavelengths coherently.',
        slider: {
            label: 'Hubble Parameter (H₀)',
            min: 40,
            max: 110,
            step: 2,
            defaultValue: 70,
            unit: ' km/s/Mpc',
            decimals: 0,
        },
        sources: ['Planck Collaboration (2020). A&A 641, A6.', 'Riess et al. (1998). AJ 116, 1009.'],
    },
    {
        id: 'redshift',
        label: 'Cosmological Redshift',
        year: 'General Relativity',
        epistemicTier: 'established',
        equationKey: 'expansion:redshift',
        equationLabel: 'Metric Wavelength Stretch',
        summary:
            'As space stretches by factor (1 + z) during photon flight, wavelength elongates proportionally from blue/violet toward infrared—distinct from local kinematic Doppler shift.',
        caveat:
            'Cosmological redshift tracks the ratio of scale factors between emission and observation, not a recession speed through static space.',
        waveismBridge:
            'Traveling electromagnetic wavepackets inherit the global metric strain of the expanding manifold.',
        slider: {
            label: 'Redshift (z)',
            min: 0,
            max: 4.0,
            step: 0.1,
            defaultValue: 1.5,
            unit: '',
            decimals: 1,
        },
        sources: ['Hogg, D.W. (1999). Distance measures in cosmology.'],
    },
    {
        id: 'cmb',
        label: 'CMB Anisotropy',
        year: 'Penzias–Wilson, 1965 / Planck',
        epistemicTier: 'established',
        equationKey: 'expansion:cmb',
        equationLabel: 'Spherical Harmonic Fluctuations',
        summary:
            'Multi-multipole acoustic temperature fluctuations ΔT/T on the last-scattering surface (z ≈ 1100, T ≈ 2.725 K), rendered with a Planck diverging colormap.',
        caveat:
            'True primordial fluctuations are tiny (~10⁻⁵); slider contrast amplifies ΔT/T visually for inspection. The displayed sphere is a procedural multi-scale schematic, not a spherical-harmonic synthesis of Planck C_ℓ data.',
        waveismBridge:
            'Analogy: like standing ripples frozen on a cooling drumhead, primordial acoustic modes left an imprint across the cosmic sky.',
        slider: {
            label: 'ΔT/T Contrast',
            min: 1,
            max: 10,
            step: 0.5,
            defaultValue: 4.0,
            unit: '×10⁵',
            decimals: 1,
        },
        sources: ['Planck Collaboration (2020). A&A 641, A1.'],
    },
    {
        id: 'timeline',
        label: 'ΛCDM History',
        year: 'Flat ΛCDM Cosmology',
        epistemicTier: 'established',
        equationKey: 'expansion:timeline',
        equationLabel: 'Friedmann Evolution a(t)',
        summary:
            'Cosmic trumpet profile generated directly from the analytical flat-ΛCDM Friedmann solution: matter-dominated deceleration followed by dark-energy Λ acceleration.',
        caveat:
            'Early cosmic inflation is a leading hypothesis preceding the classical radiation–matter Friedmann regime.',
        waveismBridge:
            'The cosmic scale envelope transitions from decelerating matter tension to accelerating vacuum expansion.',
        slider: {
            label: 'Cosmic Epoch (t)',
            min: 1.0,
            max: 20.0,
            step: 0.5,
            defaultValue: 13.8,
            unit: ' Gyr',
            decimals: 1,
        },
        sources: ['Weinberg, S. (2008). Cosmology.'],
    },
];
