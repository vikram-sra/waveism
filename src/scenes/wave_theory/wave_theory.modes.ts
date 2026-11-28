import type { ModeSpec } from '../../ontology/types';

export const WAVE_THEORY_MODES: ModeSpec[] = [
    {
        id: 'topology',
        label: 'Epistemic DAG',
        year: 'Hamiltonian Ontology',
        epistemicTier: 'waveism_metaphor',
        equationKey: 'wave_theory:topology',
        equationLabel: 'Symplectic Causal Graph',
        summary:
            'A 15-node directed acyclic graph spanning 6 contiguous emergence layers (Spacetime/Vacuum → QFT → Thermodynamics → Biology → Cognition → Social), laid out by a Velocity-Verlet Hamiltonian engine.',
        caveat:
            'Cross-scale arrows denote conceptual/explanatory emergence, not a single unified physical field equation.',
        waveismBridge:
            'Waveism proposes that oscillatory coupling and entropy gradients echo structurally across physical, biological, and cognitive layers.',
        slider: {
            label: 'Well Confinement',
            min: 20,
            max: 200,
            step: 5,
            defaultValue: 100,
            unit: '%',
            decimals: 0,
        },
        sources: ['Friston, K. (2010). Nature Reviews Neuroscience 11, 127.'],
    },
    {
        id: 'qft',
        label: 'QFT Vacuum',
        year: 'Quantum Field Theory',
        epistemicTier: 'established',
        equationKey: 'wave_theory:qft',
        equationLabel: 'Field Mode Expansion',
        summary:
            'In quantum field theory, fields fill all of spacetime and localized particles appear as quantized harmonic excitations above the vacuum state.',
        caveat:
            'Vacuum zero-point energy is a quantum field mode sum, not a classical fluid medium.',
        waveismBridge:
            'Supports Waveism’s central intuition that particles are persistent excitations of underlying fields.',
        slider: {
            label: 'Excitation Amp',
            min: 10,
            max: 100,
            step: 5,
            defaultValue: 55,
            unit: '%',
            decimals: 0,
        },
        sources: ['Peskin & Schroeder (1995). An Introduction to Quantum Field Theory.'],
    },
    {
        id: 'bohmian',
        label: 'Bohmian Field',
        year: 'David Bohm, 1952',
        epistemicTier: 'open_question',
        equationKey: 'wave_theory:bohmian',
        equationLabel: 'Pilot-Wave Guidance',
        summary:
            'Complex Huygens interference through two slits guides non-crossing phase-gradient streamlines through the diffraction lobes.',
        caveat:
            'Bohmian trajectories depend non-locally on the full configuration-space wavefunction.',
        waveismBridge:
            'Illustrates how global wave phase topology steers localized trajectories.',
        slider: {
            label: 'Slit Coherence',
            min: 20,
            max: 100,
            step: 5,
            defaultValue: 70,
            unit: '%',
            decimals: 0,
        },
        sources: ['Holland, P.R. (1993). The Quantum Theory of Motion.'],
    },
];
