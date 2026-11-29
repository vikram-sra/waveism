import type { ModeSpec } from '../../ontology/types';

export const BLACKHOLE_MODES: ModeSpec[] = [
    {
        id: 'schwarzschild',
        label: 'Schwarzschild',
        year: 'Karl Schwarzschild, 1916',
        epistemicTier: 'established',
        equationKey: 'blackhole:schwarzschild',
        equationLabel: 'Schwarzschild Radius',
        summary:
            'Non-rotating, spherically symmetric vacuum solution of Einstein’s field equations. The photon sphere sits at 1.5 r_s and casts an apparent shadow of diameter 3√3 r_s ≈ 5.196 r_s.',
        caveat:
            'The metric blow-up at r = r_s is a coordinate artifact (removable in Kruskal–Szekeres coordinates), whereas the horizon itself is a real one-way causal boundary and r = 0 is the physical curvature singularity.',
        waveismBridge:
            'Waveism interprets the event horizon as a phase-coherence trap where outgoing wave modes diverge in wavelength to infinite redshift.',
        slider: {
            label: 'Mass (M☉)',
            min: 3,
            max: 100,
            step: 1,
            defaultValue: 30,
            unit: ' M☉',
            decimals: 0,
        },
        sources: [
            'Schwarzschild, K. (1916). Über das Gravitationsfeld eines Massenpunktes.',
            'Misner, Thorne & Wheeler (1973). Gravitation, Ch. 25 & 31.',
        ],
    },
    {
        id: 'kerr',
        label: 'Kerr Spin',
        year: 'Roy Kerr, 1963',
        epistemicTier: 'established',
        equationKey: 'blackhole:kerr',
        equationLabel: 'Kerr Horizon Discriminant',
        summary:
            'Astrophysical black holes carry angular momentum a_* = a/M ∈ [0, 0.998]. Spin shrinks the event horizon r_+ = M + √(M² − a²) inside an oblate ergosphere and drags the prograde ISCO inward from 6M toward 1M.',
        caveat:
            'In the ergosphere (r_+ < r < r_E), no timelike observer can remain static relative to distant stars—frame-dragging enforces co-rotation, though escape remains possible. The raymarcher integrates Schwarzschild null geodesics; only the horizon, ISCO, and ergosphere reflect spin.',
        waveismBridge:
            'Frame-dragging behaves like a relativistic rotational current in the spacetime metric, breaking spherical symmetry into a chiral vortex.',
        slider: {
            label: 'Spin Parameter (a/M)',
            min: 0,
            max: 0.998,
            step: 0.002,
            defaultValue: 0.65,
            unit: '',
            decimals: 3,
        },
        sources: [
            'Kerr, R.P. (1963). Physical Review Letters 11, 237.',
            'Bardeen, Press & Teukolsky (1972). Astrophysical Journal 178, 347.',
        ],
    },
    {
        id: 'accretion',
        label: 'Accretion',
        year: 'Novikov–Thorne, 1973',
        epistemicTier: 'established',
        equationKey: 'blackhole:accretion',
        equationLabel: 'Radiative Luminosity',
        summary:
            'Magnetorotational turbulence heats infalling plasma into a glowing Keplerian disk terminating at the ISCO, converting ~5.7% of rest mass to light for Schwarzschild and up to ~32–42% for rapid Kerr spin.',
        caveat:
            'Relativistic Doppler beaming boosts bolometric flux by g⁴ (specific intensity by g³) on the approaching side while dimming and redshifting the receding limb; the shader approximates beaming visually.',
        waveismBridge:
            'Gravitational potential energy thermalizes coherent orbital flow into broadband blackbody radiation.',
        slider: {
            label: 'Disk Optical Density',
            min: 10,
            max: 100,
            step: 1,
            defaultValue: 65,
            unit: '%',
            decimals: 0,
        },
        sources: [
            'Shakura & Sunyaev (1973). Astronomy & Astrophysics 24, 337.',
            'Novikov & Thorne (1973). Black Holes (Les Houches).',
        ],
    },
    {
        id: 'lensing',
        label: 'Lensing & Shadow',
        year: 'Einstein, 1936 / EHT, 2019',
        epistemicTier: 'established',
        equationKey: 'blackhole:lensing',
        equationLabel: 'Gravitational Deflection',
        summary:
            'Null geodesics bend sharply near the photon sphere, wrapping light from the far side of the disk both above and below the shadow while distorting background stars into Einstein rings.',
        caveat:
            'The sharp bright photon ring arises from rays executing half- or full-orbits around r_ph before escaping toward the observer.',
        waveismBridge:
            'Extreme metric curvature acts as a non-linear refractive gradient bending null wavefronts around the shadow.',
        slider: {
            label: 'Deflection Strength',
            min: 20,
            max: 100,
            step: 1,
            defaultValue: 80,
            unit: '%',
            decimals: 0,
        },
        sources: [
            'Luminet, J.-P. (1979). Astronomy & Astrophysics 75, 228.',
            'Event Horizon Telescope Collaboration (2019). ApJL 875, L1.',
        ],
    },
    {
        id: 'hawking',
        label: 'Hawking Decay',
        year: 'Stephen Hawking, 1974',
        epistemicTier: 'open_question',
        equationKey: 'blackhole:hawking',
        equationLabel: 'Hawking Temperature',
        summary:
            'Quantum field theory on a curved horizon predicts thermal radiation T_H ∝ 1/M. How unitary quantum information is preserved across evaporation (Page curve / firewalls) remains an active frontier.',
        caveat:
            'Unobserved in astrophysics: a 10 M☉ black hole has T_H ≈ 6.2×10⁻⁹ K, vastly colder than the 2.725 K cosmic microwave background—stellar black holes currently gain far more mass than they radiate.',
        waveismBridge:
            'Hawking radiation represents vacuum mode-splitting across the causal horizon, coupling quantum phase fluctuations to horizon thermodynamics.',
        slider: {
            label: 'Effective Mass (M☉)',
            min: 1,
            max: 100,
            step: 1,
            defaultValue: 20,
            unit: ' M☉',
            decimals: 0,
        },
        sources: [
            'Hawking, S.W. (1974). Nature 248, 30–31.',
            'Almheiri et al. (2021). Rev. Mod. Phys. 93, 035002.',
        ],
    },
];
