import type { ModeSpec } from '../../ontology/types';

export const RESONANCE_MODES: ModeSpec[] = [
    {
        id: 'cymatics',
        label: 'Chladni Modes',
        year: 'Ernst Chladni, 1787',
        epistemicTier: 'established',
        equationKey: 'resonance:cymatics',
        equationLabel: 'Nodal Lines (membrane approximation)',
        summary:
            'A vibrating square plate holds standing bending waves whose nodal lines stay still. Bouncing sand drifts off moving regions and collects on those lines.',
        caveat:
            'The pattern uses the membrane formula cos·cos − cos·cos. Real free-plate modes (∇⁴, free edges) have no closed form and differ near the edges. The grain drift is a model.',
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
        sources: [
            'Chladni, E.F.F. (1787). Entdeckungen über die Theorie des Klanges.',
            'Ritz, Ann. Phys. 333, 737 (1909)',
            'Leissa, NASA SP-160 (1969)',
            'Rayleigh, Theory of Sound Vol. 1 Ch. X',
            'Faraday, Phil. Trans. 121, 299 (1831)',
        ],
    },
    {
        id: 'gravity',
        label: 'Binary Chirp',
        year: 'Peters 1964 · LIGO 2015',
        epistemicTier: 'established',
        equationKey: 'resonance:gravity',
        equationLabel: 'Quadrupolar Inspiral',
        summary:
            'Orbiting compact binaries radiate quadrupolar gravitational waves, losing orbital energy so that, on a circular orbit, separation shrinks via dr/dt ∝ −r⁻³ while frequency chirps upward as ḟ ∝ 𝓜^{5/3}f^{11/3}.',
        caveat:
            'Leading-order circular inspiral (Peters 1964). It fails near merger, so the scene stops at r = 6GM/c². The height shows h₊ in the orbital plane, exaggerated about 10²¹× with wavelength squeezed 4×. Strain is not a surface displacement.',
        waveismBridge:
            'Analogy: an orbit is a stored rhythm; the chirp is that rhythm spent as outgoing waves.',
        slider: {
            label: 'Mass ratio q = m₂/m₁',
            min: 0.1,
            max: 1,
            step: 0.05,
            defaultValue: 1,
            unit: '',
            decimals: 2,
        },
        sources: [
            'Peters & Mathews (1963). Physical Review 131, 435.',
            'Peters, Phys. Rev. 136, B1224 (1964)',
            'Maggiore, Gravitational Waves Vol. 1 (2008) Ch. 4',
            'Abbott et al., PRL 116, 061102 (2016)',
            'Abbott et al., Ann. Phys. 529, 1600209 (2017)',
            'Weisberg & Huang, ApJ 829, 55 (2016)',
        ],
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
            'Predicts the same statistics as standard QM if positions start |ψ|²-distributed. The ripple is Re ψ of an outgoing wave, whose guided paths run straight outward. Walking oil droplets are a classical analogue, not quantum particles: their single-droplet double slit did not replicate (Andersen 2015).',
        waveismBridge:
            'Analogy: the particle is the note, the wave is the score it follows.',
        slider: {
            label: 'Wavenumber k (display units)',
            min: 1,
            max: 6,
            step: 0.5,
            defaultValue: 3.0,
            unit: '',
            decimals: 1,
        },
        sources: [
            'Bohm, Phys. Rev. 85, 166 and 180 (1952)',
            'de Broglie 1927',
            'Philippidis, Dewdney & Hiley 1979',
            'Dürr, Goldstein & Zanghì 1992',
            'Holland 1993',
            'Couder et al. 2005',
            'Couder & Fort 2006',
            'Andersen et al., PRE 92, 013006 (2015)',
            'Bush & Oza, Rep. Prog. Phys. 84, 017001 (2021)',
        ],
    },
    {
        id: 'neural',
        label: 'Phase Synchrony (Kuramoto)',
        year: 'Kuramoto, 1975',
        epistemicTier: 'established',
        equationKey: 'resonance:neural',
        equationLabel: 'Kuramoto Phase Locking',
        summary:
            'Coupled phase oscillators begin to share one rhythm once coupling passes K_c = 2/(πg(0)); order R then rises from 0 and nears 1 only for strong coupling.',
        caveat:
            'Gamma-band (~30–80 Hz) synchrony is measured in cortex. Whether it binds features (Singer) or relates to consciousness (Crick & Koch) is an open question. Rhythms here are slowed to ~0.25 Hz.',
        waveismBridge:
            'Analogy: many local rhythms agreeing on one shared beat.',
        slider: {
            label: 'Coupling K',
            min: 0,
            max: 3.2,
            step: 0.1,
            defaultValue: 2.0,
            unit: ' s⁻¹',
            decimals: 1,
        },
        sources: [
            'Kuramoto, Lecture Notes in Physics 39, 420 (1975)',
            'Strogatz, Physica D 143, 1 (2000)',
            'Acebrón et al., RMP 77, 137 (2005)',
            'Pazó, PRE 72, 046211 (2005)',
            'Singer & Gray, Annu. Rev. Neurosci. 18, 555 (1995)',
            'Crick & Koch 1990',
        ],
    },
];
