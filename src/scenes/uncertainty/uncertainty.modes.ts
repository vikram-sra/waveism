import type { ModeSpec } from '../../ontology/types';

export const UNCERTAINTY_MODES: ModeSpec[] = [
    {
        id: 'heisenberg',
        label: 'Heisenberg Bound',
        year: 'Werner Heisenberg, 1927',
        epistemicTier: 'established',
        equationKey: 'uncertainty:heisenberg',
        equationLabel: 'Kennard–Heisenberg Bound',
        summary:
            'Because position and momentum are Fourier-conjugate variables, compressing spatial spread Δx forces conjugate momentum spread Δp ≥ ℏ/(2Δx) along the conjugate axis.',
        caveat:
            'This is an intrinsic property of Fourier-dual wavepackets—not an artifact of clumsy measurement instruments.',
        waveismBridge:
            'Every localized wave packet must pay a bandwidth cost across its conjugate spectral domain.',
        slider: {
            label: 'Momentum Spread (Δp)',
            min: 0.2,
            max: 3.0,
            step: 0.1,
            defaultValue: 1.0,
            unit: ' ℏ/a₀',
            decimals: 1,
        },
        sources: ['Kennard, E.H. (1927). Zeitschrift für Physik 44, 326.'],
    },
    {
        id: 'wigner',
        label: 'Wigner Cat State',
        year: 'Eugene Wigner, 1932',
        epistemicTier: 'established',
        equationKey: 'uncertainty:wigner',
        equationLabel: 'Wigner Quasi-Probability',
        summary:
            'A normalized Schrödinger cat superposition in (x, p) phase space. Negative cyan fringes between the two positive lobes are the unmistakable signature of quantum coherence.',
        caveat:
            'Negative Wigner values preclude any classical hidden-variable phase-space probability density.',
        waveismBridge:
            'Phase-space interference reveals signed coherence structure that classical density statistics wash out.',
        slider: {
            label: 'Cat Separation (x₀)',
            min: 0.8,
            max: 3.2,
            step: 0.1,
            defaultValue: 2.0,
            unit: '',
            decimals: 1,
        },
        sources: ['Wigner, E. (1932). Physical Review 40, 749.'],
    },
    {
        id: 'measurement',
        label: 'Decoherence',
        year: 'Zurek / Joos & Zeh',
        epistemicTier: 'established',
        equationKey: 'uncertainty:measurement',
        equationLabel: 'Environmental Pointer Basis',
        summary:
            'Coupling to an environment suppresses off-diagonal interference terms of the reduced density matrix ρ, reducing state purity Tr(ρ²) toward classical pointer outcomes.',
        caveat:
            'Decoherence explains why macroscopic interference vanishes rapidly without invoking conscious observers. The contracting point cloud is a schematic visual of coherence loss rather than spatial wavefunction collapse.',
        waveismBridge:
            'Environmental phase scattering disperses coherent superpositions into mixed classical ensembles.',
        slider: {
            label: 'Env. Coupling (γ)',
            min: 0,
            max: 100,
            step: 1,
            defaultValue: 50,
            unit: '%',
            decimals: 0,
        },
        sources: ['Zurek, W.H. (2003). Rev. Mod. Phys. 75, 715.'],
    },
    {
        id: 'foam',
        label: 'Planck Foam',
        year: 'John Archibald Wheeler, 1955',
        epistemicTier: 'open_question',
        equationKey: 'uncertainty:foam',
        equationLabel: 'Heuristic Metric Fluctuations',
        summary:
            'Wheeler conjectured that combining general relativity with quantum uncertainty induces metric fluctuations δg ~ ℓ_P / L at the Planck scale (~10⁻³⁵ m).',
        caveat:
            'No complete experimental or agreed non-perturbative theory of quantum spacetime foam exists; this surface is an illustrative qualitative model.',
        waveismBridge:
            'At the smallest scale, geometry itself may cease to be smooth, boiling with zero-point metric oscillations.',
        slider: {
            label: 'Fluctuation Flux',
            min: 10,
            max: 100,
            step: 2,
            defaultValue: 50,
            unit: '%',
            decimals: 0,
        },
        sources: ['Wheeler, J.A. (1955). Physical Review 97, 511.'],
    },
];
