import type { ModeSpec } from '../../ontology/types';

export const CHAOS_MODES: ModeSpec[] = [
    {
        id: 'lorenz',
        label: 'Lorenz Attractor',
        year: 'Edward Lorenz, 1963',
        epistemicTier: 'established',
        equationKey: 'chaos:lorenz',
        equationLabel: 'The Lorenz Dynamical System',
        summary:
            'Two deterministic trajectories integrated with 4th-order Runge–Kutta (σ=10, ρ=28, β=8/3) diverge exponentially from a microscopic offset δ₀ while staying confined to the butterfly attractor.',
        caveat:
            'Chaos is fully deterministic—non-linear cross terms (xz, xy) amplify initial measurement uncertainty rather than introducing stochastic randomness.',
        waveismBridge:
            'Chaotic attractors illustrate bounded phase coherence: local trajectories diverge while the global manifold geometry remains invariant.',
        slider: {
            label: 'Initial δ₀',
            min: 0.0001,
            max: 0.1,
            step: 0.0005,
            defaultValue: 0.005,
            unit: '',
            decimals: 4,
        },
        sources: [
            'Lorenz, E.N. (1963). Journal of the Atmospheric Sciences 20, 130–141.',
            'Strogatz, S.H. (1994). Nonlinear Dynamics and Chaos.',
        ],
    },
    {
        id: 'three-body',
        label: '3-Body Orbits',
        year: 'Poincaré, 1890 / Yoshida, 1990',
        epistemicTier: 'established',
        equationKey: 'chaos:three-body',
        equationLabel: 'Softened Newtonian Gravitation',
        summary:
            'Three mutually gravitating masses integrated with a 4th-order Yoshida symplectic integrator in an exact zero-momentum center-of-mass frame (P_tot ≡ 0).',
        caveat:
            'Sundman (1912) found a convergent series solution, yet no general closed-form elementary expression exists and trajectories remain chaotically sensitive to close encounters.',
        waveismBridge:
            'Gravitational worldlines braid dynamically through phase space without breaking total energy or momentum conservation.',
        slider: {
            label: '3rd Body Mass',
            min: 1.0,
            max: 6.0,
            step: 0.1,
            defaultValue: 3.5,
            unit: ' M',
            decimals: 1,
        },
        sources: [
            'Poincaré, H. (1890). Acta Mathematica 13, 1–270.',
            'Yoshida, H. (1990). Physics Letters A 150, 262–268.',
        ],
    },
    {
        id: 'pendulum',
        label: 'Double Pendulum',
        year: 'Lagrangian Mechanics',
        epistemicTier: 'established',
        equationKey: 'chaos:pendulum',
        equationLabel: 'Coupled Euler–Lagrange System',
        summary:
            'A four-dimensional Hamiltonian system integrated via RK4. Above a critical energy threshold, energy cascades chaotically between inner and outer rigid arms.',
        caveat:
            'At low initial angles, motion stays quasi-periodic; chaos emerges strictly from non-linear trigonometric coupling.',
        waveismBridge:
            'Coupled oscillators transfer phase energy unpredictably even under exact Newtonian determinism.',
        slider: {
            label: 'Start Offset',
            min: 0.05,
            max: 1.5,
            step: 0.05,
            defaultValue: 0.5,
            unit: ' rad',
            decimals: 2,
        },
        sources: [
            'Shinbrot et al. (1992). American Journal of Physics 60, 491.',
        ],
    },
    {
        id: 'logistic',
        label: 'Logistic Map',
        year: 'Feigenbaum, 1978',
        epistemicTier: 'established',
        equationKey: 'chaos:logistic',
        equationLabel: 'Period-Doubling Cascade',
        summary:
            'The quadratic map x_{n+1} = r x_n (1 − x_n) bifurcates toward chaos past r_∞ ≈ 3.56995, with successive bifurcation intervals shrinking by Feigenbaum’s universal constant δ ≈ 4.66920.',
        caveat:
            'Period-3 and higher-order periodic windows continue to re-emerge inside the chaotic band r > r_∞.',
        waveismBridge:
            'Scale-invariant period-doubling reveals how discrete feedback loops generate fractal structure across regimes.',
        slider: {
            label: 'Point Size',
            min: 0.06,
            max: 0.4,
            step: 0.02,
            defaultValue: 0.16,
            unit: '',
            decimals: 2,
        },
        sources: [
            'Feigenbaum, M.J. (1978). Journal of Statistical Physics 19, 25–52.',
            'May, R.M. (1976). Nature 261, 459–467.',
        ],
    },
    {
        id: 'sensitivity',
        label: 'Lyapunov Drift',
        year: 'Aleksandr Lyapunov, 1892',
        epistemicTier: 'established',
        equationKey: 'chaos:sensitivity',
        equationLabel: 'Exponential Divergence',
        summary:
            'A geodesic lattice deformed in real time by the true positive-Lyapunov separation ||δZ(t)|| of an underlying Lorenz twin integration.',
        caveat:
            'Because the maximal Lyapunov exponent λ₁ ≈ +0.906 > 0, tiny initial perturbations grow exponentially until saturating at the attractor diameter rather than healing.',
        waveismBridge:
            'Sensitivity demonstrates why finite observational resolution imposes a fundamental prediction horizon on non-linear fields.',
        slider: {
            label: 'Initial δ₀',
            min: 0.0001,
            max: 0.05,
            step: 0.0005,
            defaultValue: 0.002,
            unit: '',
            decimals: 4,
        },
        sources: [
            'Wolf et al. (1985). Physica D 16, 285–317.',
        ],
    },
];
