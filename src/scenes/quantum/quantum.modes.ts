import type { ModeSpec } from '../../ontology/types';

export const QUANTUM_MODES: ModeSpec[] = [
    {
        id: 'double-slit',
        label: 'Double-Slit',
        year: 'Thomas Young, 1801 / Feynman',
        epistemicTier: 'established',
        equationKey: 'quantum:double-slit',
        equationLabel: 'Fraunhofer Interference',
        summary:
            'Two coherent wavelets emanate from slits of width a and separation d. Unobserved quanta interfere as complex probability amplitudes, building up cos² fringes bordered by the single-slit sinc² envelope.',
        caveat:
            'Which-path entanglement with any physical detector destroys interference regardless of whether a human reads the detector.',
        waveismBridge:
            'Waveism treats amplitude superposition as the primitive mechanism connecting microscopic phase coherence to macroscopic probability.',
        slider: {
            label: 'Wavelength (λ)',
            min: 400,
            max: 720,
            step: 5,
            defaultValue: 500,
            unit: ' nm',
            decimals: 0,
        },
        sources: ['Feynman, R.P. (1965). The Feynman Lectures on Physics, Vol. III.'],
    },
    {
        id: 'orbitals',
        label: 'Orbitals (n,l,m)',
        year: 'Schrödinger, 1926',
        epistemicTier: 'established',
        equationKey: 'quantum:orbitals',
        equationLabel: 'Hydrogenic Eigenstates',
        summary:
            'Electron probability densities |ψ_{nlm}(r,θ,φ)|² form quantized 3D standing waves colored by wavefunction sign (+ cyan / − magenta) across radial and angular nodal surfaces.',
        caveat:
            'An orbital is not a classical particle trajectory—it is a stationary probability amplitude cloud.',
        waveismBridge:
            'Discrete atomic shells emerge naturally when boundary conditions force radial and spherical harmonics to close smoothly.',
        slider: {
            label: 'Principal Shell (n)',
            min: 1,
            max: 4,
            step: 1,
            defaultValue: 3,
            unit: '',
            decimals: 0,
        },
        sources: ['Griffiths, D.J. (2018). Introduction to Quantum Mechanics.'],
    },
    {
        id: 'tunneling',
        label: 'WKB Tunneling',
        year: 'Gamow, 1928',
        epistemicTier: 'established',
        equationKey: 'quantum:tunneling',
        equationLabel: 'Barrier Transmission',
        summary:
            'Inside a classically forbidden barrier (E < V₀), the wavefunction decays exponentially as e^{−κx} rather than dropping instantaneously to zero, yielding finite transmission T ≈ e^{−2κL}.',
        caveat:
            'Tunneling does not violate energy conservation or allow superluminal signaling; the WKB formula is an asymptotic high-barrier approximation.',
        waveismBridge:
            'Evanescent tails allow coupled wave systems to bridge potential barriers that classical particles cannot cross.',
        slider: {
            label: 'Barrier Width (L)',
            min: 10,
            max: 100,
            step: 1,
            defaultValue: 40,
            unit: ' nm',
            decimals: 0,
        },
        sources: ['Gamow, G. (1928). Zeitschrift für Physik 51, 204.'],
    },
    {
        id: 'superposition',
        label: 'Superposition',
        year: 'Dirac / von Neumann',
        epistemicTier: 'established',
        equationKey: 'quantum:superposition',
        equationLabel: 'Qubit Phase Coherence',
        summary:
            'A two-level quantum state spans the Bloch sphere with relative phase φ governing interference between orthogonal basis eigenstates |0⟩ and |1⟩.',
        caveat:
            'Quantum superposition is a physical linear combination of state vectors—not a psychological metaphor for human indecision.',
        waveismBridge:
            'Relative phase φ encodes coherent interference structure invisible to isolated basis-state probabilities.',
        slider: {
            label: 'Phase Angle (φ)',
            min: 0,
            max: 360,
            step: 5,
            defaultValue: 90,
            unit: '°',
            decimals: 0,
        },
        sources: ['Nielsen & Chuang (2010). Quantum Computation and Quantum Information.'],
    },
    {
        id: 'crystal',
        label: 'Time Crystal',
        year: 'Watanabe–Oshikawa / Choi, 2017',
        epistemicTier: 'open_question',
        equationKey: 'quantum:crystal',
        equationLabel: 'Floquet Subharmonic Order',
        summary:
            'Periodically driven (Floquet) many-body spin lattices break discrete time-translation symmetry by oscillating robustly at an integer multiple 2T of the drive period T.',
        caveat:
            'Watanabe & Oshikawa (2015) proved time crystals cannot exist in thermal equilibrium; they strictly require non-equilibrium periodic driving or prethermal stabilization. The 3D lattice animation is a schematic visual rather than a many-body Floquet spin simulation.',
        waveismBridge:
            'Subharmonic entrainment demonstrates how driven oscillatory lattices lock into stable collective temporal rhythms.',
        slider: {
            label: 'Drive Period Coupling',
            min: 10,
            max: 100,
            step: 2,
            defaultValue: 60,
            unit: '%',
            decimals: 0,
        },
        sources: ['Watanabe & Oshikawa (2015). PRL 114, 251603.', 'Choi et al. (2017). Nature 543, 221.'],
    },
];
