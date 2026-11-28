import type { ModeSpec } from '../../ontology/types';

export const RESONANCE_MODES: ModeSpec[] = [
    {
        id: 'cymatics',
        label: 'Chladni Modes',
        year: 'Ernst Chladni, 1787',
        epistemicTier: 'established',
        equationKey: 'resonance:cymatics',
        equationLabel: 'Chladni Eigenmode Nodal Lines',
        summary:
            'Standing acoustic waves on a square plate force grains along −∇(A²) to settle strictly on stationary nodal contours where A(x,y) = 0.',
        caveat:
            'Chladni patterns arise from linear boundary-value eigenmodes, not biological morphogenesis.',
        waveismBridge:
            'Matter organizes around nodal minima where opposing wave phases cancel into stability.',
        slider: {
            label: 'Mode Index (m)',
            min: 2,
            max: 7,
            step: 1,
            defaultValue: 4,
            unit: '',
            decimals: 0,
        },
        sources: ['Chladni, E.F.F. (1787). Entdeckungen über die Theorie des Klanges.'],
    },
    {
        id: 'gravity',
        label: 'Binary Chirp',
        year: 'Peters & Mathews, 1963 / LIGO',
        epistemicTier: 'established',
        equationKey: 'resonance:gravity',
        equationLabel: 'Quadrupolar Inspiral',
        summary:
            'Orbiting compact binaries radiate quadrupolar gravitational waves, losing orbital energy so separation shrinks via dr/dt ∝ −r⁻³ while frequency chirps upward.',
        caveat:
            'Transverse-traceless strain h₊, h_× stretches space perpendicular to propagation, unlike static Newtonian wells.',
        waveismBridge:
            'Accelerating mass-energy couples directly into propagating metric ripples across spacetime.',
        slider: {
            label: 'Chirp Rate',
            min: 10,
            max: 100,
            step: 5,
            defaultValue: 50,
            unit: '%',
            decimals: 0,
        },
        sources: ['Peters & Mathews (1963). Physical Review 131, 435.'],
    },
    {
        id: 'pilot',
        label: 'Pilot Wave',
        year: 'de Broglie–Bohm, 1952',
        epistemicTier: 'open_question',
        equationKey: 'resonance:pilot',
        equationLabel: 'Bohmian Guidance Law',
        summary:
            'In Bohmian mechanics, particles follow deterministic trajectories guided by the phase gradient ∇S/m of an accompanying pilot wavefunction.',
        caveat:
            'Empirical predictions match standard quantum mechanics, while non-local configuration-space guidance remains an active foundational interpretation.',
        waveismBridge:
            'A concrete mathematical framework uniting localized particles with global guiding wave topology.',
        slider: {
            label: 'Wavenumber (k)',
            min: 1,
            max: 6,
            step: 0.5,
            defaultValue: 3.0,
            unit: '',
            decimals: 1,
        },
        sources: ['Bohm, D. (1952). Physical Review 85, 166.'],
    },
    {
        id: 'neural',
        label: 'Neural Synchrony',
        year: 'Kuramoto, 1975',
        epistemicTier: 'open_question',
        equationKey: 'resonance:neural',
        equationLabel: 'Kuramoto Phase Locking',
        summary:
            'Coupled neural oscillators synchronize into collective phase coherence (order parameter R → 1) once coupling K exceeds frequency dispersion.',
        caveat:
            'Whether ~40 Hz gamma-band phase locking constitutes phenomenal consciousness (the binding hypothesis) remains actively debated.',
        waveismBridge:
            'Biological networks reuse mathematical entrainment principles to coordinate distributed information.',
        slider: {
            label: 'Coupling (K)',
            min: 0,
            max: 100,
            step: 2,
            defaultValue: 60,
            unit: '%',
            decimals: 0,
        },
        sources: ['Kuramoto, Y. (1975). Int. Symp. on Math. Problems in Theoretical Physics.'],
    },
];
