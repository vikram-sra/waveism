import type { ModeSpec } from '../../ontology/types';

export const WAVE_THEORY_MODES: ModeSpec[] = [
    {
        id: 'topology',
        label: 'Epistemic DAG',
        year: 'Concept map · spring layout',
        epistemicTier: 'waveism_metaphor',
        equationKey: 'wave_theory:topology',
        equationLabel: 'Force-Directed Layout Energy',
        summary:
            'A 15-node directed acyclic concept graph in 6 layers (Spacetime → Fields → Thermodynamics → Biology → Cognition → Social). Line style marks each link\'s tier; the layout is a damped spring drawing.',
        caveat:
            'Arrows mean \'is described in terms of\', not physical causation. Node positions and distances are a drawing aid and mean nothing.',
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
        sources: [
            'Anderson, Science 177, 393 (1972)',
            'Fruchterman & Reingold, Softw. Pract. Exp. 21, 1129 (1991)',
            'Friston, Nat. Rev. Neurosci. 11, 127 (2010) — Inference node only',
            'Hairer, Lubich & Wanner, Acta Numerica 12, 399 (2003)',
            'Zurek, RMP 75, 715 (2003)',
            'Albert, Time and Chance (2000)',
            'Zeh, The Physical Basis of the Direction of Time (2007)',
            'Clark, BBS 36, 181 (2013)',
            'Borbély, Hum. Neurobiol. 1, 195 (1982)',
        ],
    },
    {
        id: 'qft',
        label: 'QFT Vacuum',
        year: 'Quantum Field Theory',
        epistemicTier: 'established',
        equationKey: 'wave_theory:qft',
        equationLabel: 'Field Mode Expansion',
        summary:
            'In quantum field theory each field mode is a quantum harmonic oscillator; particles are its quanta, excitations above the vacuum state.',
        caveat:
            'The surface shows ⟨φ⟩ in a coherent state, a classical Klein–Gordon wave. Vacuum fluctuations average to zero and are not drawn.',
        waveismBridge:
            'Echoes Waveism\'s intuition that particles are excitations of fields; quanta are discrete, which no classical ripple captures.',
        slider: {
            label: 'Coherent amplitude |α|',
            min: 10,
            max: 100,
            step: 5,
            defaultValue: 55,
            unit: '%',
            decimals: 0,
        },
        sources: ['Peskin & Schroeder (1995) Ch. 2', 'Glauber, Phys. Rev. 131, 2766 (1963)'],
    },
    {
        id: 'bohmian',
        label: 'Pilot-Wave Trajectories',
        year: 'de Broglie 1927 · Bohm 1952',
        epistemicTier: 'open_question',
        equationKey: 'wave_theory:bohmian',
        equationLabel: 'Pilot-Wave Guidance',
        summary:
            'Two Gaussian slit waves spread and interfere; each trajectory obeys ẋ = (ħ/m) Im(∂ₓψ/ψ). Trajectories never cross and gather in bright fringes.',
        caveat:
            'Predictions match standard QM; single trajectories are unobservable. The velocity depends non-locally on ψ over configuration space.',
        waveismBridge:
            'A picture Waveism borrows: a spread-out wave\'s phase steering a localized point. The physics does not depend on this reading.',
        slider: {
            label: 'Slit separation d',
            min: 6,
            max: 16,
            step: 0.5,
            defaultValue: 10,
            unit: ' σ₀',
            decimals: 1,
        },
        sources: [
            'de Broglie, J. Phys. Radium 8, 225 (1927)',
            'Bohm, Phys. Rev. 85, 166 (1952)',
            'Holland (1993) Ch. 5',
            'Philippidis, Dewdney & Hiley, Nuovo Cim. B 52, 15 (1979)',
            'Kocsis et al., Science 332, 1170 (2011)',
            'Dürr, Goldstein & Zanghì, J. Stat. Phys. 67, 843 (1992)',
        ],
    },
];
