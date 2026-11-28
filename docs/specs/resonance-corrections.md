# Correction spec — `resonance` module

> **Author**: `phd-spec-auditor` agent · 2026-11-28 · **Status**: ✅ approved by the maintainer 2026-11-28 (recommended options) · implemented in Phase E
> **Scope**: `src/scenes/resonance/*`, `src/physics/quantum.ts` / `relativity.ts`, the `resonance` catalog entry and equation keys.

## 1. Verdict
The displayed equations are correct, but the visuals and labels around them have five problems:
1. **Gravity wave runs backwards.** The shader `sin(2(θ−φ) − kR)` has inward phase velocity. Its amplitude falls as 1/√R (the 2-D rate) and never grows, so the amplitude half of the chirp is missing.
2. **Chladni grains overshoot.** The explicit gradient step on −∇A² is unstable for m ≳ 4 at 60 Hz, which includes the default.
3. **Kuramoto summary is wrong.** It says R → 1 once K passes threshold. In fact R rises from 0 and only nears 1 for strong coupling.
4. **Pilot units are false.** The k telemetry reads "m⁻¹".
5. **Scale label is wrong.** `10⁻⁶ m` matches no mode: the plate is ~10⁻¹ m and the GW binary 10⁵–10⁷ m, while Bohm and Kuramoto are scale-free.

Also, `setParam(NaN)` sticks in every mode.

Correct and left alone:
- the Peters dr/dt (circular orbits);
- the Bohm guidance law;
- the Kuramoto ODE;
- Kepler ω ∝ r^{-3/2};
- the `open_question` tier for Bohm.

All three chirp relations you asked about check out:
- ḟ ∝ 𝓜^{5/3} f^{11/3}
- h ∝ 𝓜^{5/3} f^{2/3}/d
- τ ∝ 𝓜^{-5/3} f^{-8/3}

The r⁻³ decay holds for circular orbits only. Eccentric orbits pick up the Peters 1964 enhancement factor.

## 2. Key equations

**cymatics**
- Display: `\cos(m\pi x)\cos(n\pi y) - \cos(n\pi x)\cos(m\pi y) = 0 \quad (\text{membrane approx. to } D\nabla^4 w = \rho h\,\omega^2 w)`
- The true free plate has no closed form (Ritz 1909).
- Use the analytic gradient, with |∇A|² ≤ 2π²(m+n)².

**gravity**
- Display: `\dot r = -\frac{64}{5}\frac{G^3 m_1 m_2 (m_1+m_2)}{c^5 r^3},\quad \dot f = \frac{96}{5}\pi^{8/3}\left(\frac{G\mathcal{M}}{c^3}\right)^{5/3} f^{11/3}`
- Scene units G = c = M = 1:
  - separation: r(t) = (r₀⁴ − (256/5)ηt)^{1/4}
  - orbital phase: φ(r) = φ₀ + (r₀^{5/2} − r^{5/2})/(32η)
  - time to coalescence: τ = 5r⁴/(256η)
  - in-plane strain: h₊ = (2η/(R r)) cos 2(φ_ret − θ)

**pilot**
- Equation unchanged.
- For a single source, Im(∇ψ/ψ) = k r̂ exactly, so the trajectories are straight radial lines.

**neural**
- Append `R e^{i\psi} = \frac{1}{N}\sum_j e^{i\theta_j}`.
- Critical coupling: K_c = 2/(πg(0)).
  - Lorentzian (half-width γ): K_c = 2γ, R = √(1 − K_c/K), continuous.
  - Uniform: first-order jump to R = π/4.
- For the scene's 48 frequencies, the full-locking threshold is K_L ≈ 1.5 s⁻¹. Compute it from the array.

## 3. Corrections

### Module
| # | field | current → proposed | sev |
|---|---|---|---|
| M1 | scaleLabel | "10⁻⁶ m" → **Option A (recommended):** `'Scale-Free'` (moves Resonance off the ruler into the scale-free ring). **Option B:** `'10⁻¹–10⁷ m'` with scaleOrder 3 | **must** |
| M2 | scaleOrder | A: keep −6 as a sort key. B: 3 | **must** |
| M3 | regime | `quantum` → `emergence` (A) | should |
| M4 | question | → "Why do oscillating systems pick out special frequencies?" | should |
| M5 | summary | → "Boundaries select discrete standing-wave frequencies; radiating binaries chirp up in frequency; coupled oscillators lock phase." | should |

### cymatics
| # | field | current → proposed | sev |
|---|---|---|---|
| C1 | summary | → "A vibrating square plate holds standing bending waves whose nodal lines stay still. Bouncing sand drifts off moving regions and collects on those lines." | **must** |
| C2 | caveat | → "The pattern uses the membrane formula cos·cos − cos·cos. Real free-plate modes (∇⁴, free edges) have no closed form and differ near the edges. The grain drift is a model." | **must** |
| C3 | equationLabel / key | → "Nodal Lines (membrane approximation)", plus the §2 key | should |
| C4 | grain integrator | → analytic gradient, mobility μ = 2.5/G_max² (unconditionally stable) | **must** |
| C5 | sources | add Ritz 1909, Leissa 1969, Rayleigh, Faraday 1831 | should |

### gravity
| # | field | current → proposed | sev |
|---|---|---|---|
| G1 | shader phase | `− r·k` → `+ r·k_vis` (outgoing), or the analytic retarded phase | **must** |
| G2 | shader amplitude | 1/√R, constant in time → ∝ (r₀/r)/max(R, R_min) | **must** |
| G3 | caveat | → "Leading-order circular inspiral (Peters 1964). It fails near merger, so the scene stops at r = 6GM/c². The height shows h₊ in the orbital plane, exaggerated about 10²¹× with wavelength squeezed 4×. Strain is not a surface displacement." | **must** |
| G4 | bridge | → "Analogy: an orbit is a stored rhythm; the chirp is that rhythm spent as outgoing waves." | **must** |
| G5 | sources | keep Peters & Mathews 1963; add Peters 1964, Maggiore 2008, LIGO 2016/2017, Weisberg & Huang 2016 | **must** |
| G6 | summary | add "on a circular orbit" and the ḟ ∝ 𝓜^{5/3}f^{11/3} chirp | should |
| G7 | slider | "Chirp Rate %" → mass ratio q = m₂/m₁ · 0.1–1 · default 1 | should |
| G8 | year | → "Peters 1964 · LIGO 2015" | should |
| G9 | telemetry | → "r: 9.4 GM/c²", "τ: 640 GM/c³" | should |
| G10 | body positions | centre-of-mass frame for q < 1 | should |

### pilot
| # | field | current → proposed | sev |
|---|---|---|---|
| P1 | telemetry | "m⁻¹" → "k = 3.0 (display units)", "λ = 2.09" | **must** |
| P2 | caveat | → "Predicts the same statistics as standard QM if positions start \|ψ\|²-distributed. The ripple is Re ψ of an outgoing wave, whose guided paths run straight outward. Walking oil droplets are a classical analogue, not quantum particles: their single-droplet double slit did not replicate (Andersen 2015)." | **must** |
| P3 | visual (optional) | two-source ψ plus 64 Bohm trajectories | should |
| P4 | bridge | → "Analogy: the particle is the note, the wave is the score it follows." | should |
| P5 | slider label | → "Wavenumber k (display units)" | should |
| P6 | sources | add de Broglie 1927, Philippidis et al. 1979, Dürr et al. 1992, Holland 1993, plus droplet sources for the caveat | should |
| — | tier | keep `open_question` | — |

### neural
| # | field | current → proposed | sev |
|---|---|---|---|
| N1 | summary | → "Coupled phase oscillators begin to share one rhythm once coupling passes K_c = 2/(πg(0)); order R then rises from 0 and nears 1 only for strong coupling." | **must** |
| N2 | label · tier | "Neural Synchrony" · open_question → "Phase Synchrony (Kuramoto)" · established (keep id `neural`) | should |
| N3 | caveat | → "Gamma-band (~30–80 Hz) synchrony is measured in cortex. Whether it binds features (Singer) or relates to consciousness (Crick & Koch) is an open question. Rhythms here are slowed to ~0.25 Hz." | should |
| N4 | bridge | → "Analogy: many local rhythms agreeing on one shared beat." | should |
| N5 | slider | "Coupling %" → K · 0–3.2 s⁻¹ · default 2.0 (above K_L) | should |
| N6 | telemetry | "K: 2.0 s⁻¹", "K/K_L: 1.3" | should |
| N7 | sources | full Kuramoto 1975 citation; add Strogatz 2000, Acebrón 2005, Pazó 2005, Singer & Gray 1995, Crick & Koch 1990 | should |

### Scene-wide
| # | change | sev |
|---|---|---|
| S1 | `applyParam`: ignore non-finite values | **must** |

## 5. Sources
1. **Cymatics**
   - Chladni 1787
   - Ritz, Ann. Phys. 333, 737 (1909)
   - Leissa, NASA SP-160 (1969)
   - Rayleigh, *Theory of Sound* Vol. 1 Ch. X
   - Faraday, Phil. Trans. 121, 299 (1831)
2. **Gravity**
   - Peters, Phys. Rev. 136, B1224 (1964)
   - Peters & Mathews, Phys. Rev. 131, 435 (1963)
   - Maggiore, *Gravitational Waves Vol. 1* (2008) Ch. 4
   - Abbott et al., PRL 116, 061102 (2016)
   - Abbott et al., Ann. Phys. 529, 1600209 (2017)
   - Weisberg & Huang, ApJ 829, 55 (2016). ApJ volume/page to be spot-checked.
3. **Pilot**
   - Bohm, Phys. Rev. 85, 166 and 180 (1952)
   - de Broglie 1927
   - Philippidis, Dewdney & Hiley 1979
   - Dürr, Goldstein & Zanghì 1992
   - Holland 1993
   - Droplets: Couder et al. 2005; Couder & Fort 2006; Andersen et al., PRE 92, 013006 (2015); Bush & Oza, Rep. Prog. Phys. 84, 017001 (2021)
4. **Neural**
   - Kuramoto, Lecture Notes in Physics 39, 420 (1975)
   - Strogatz, Physica D 143, 1 (2000)
   - Acebrón et al., RMP 77, 137 (2005)
   - Pazó, PRE 72, 046211 (2005)
   - Singer & Gray, Annu. Rev. Neurosci. 18, 555 (1995)
   - Crick & Koch 1990

## 6–7. Method and test invariants

**Method**
- **Cymatics:** Euler gradient flow, stable at worst-case dt.
- **Gravity:** analytic inspiral in `relativity.ts` (no Euler); restart at r = 6.
- **Neural:** `kuramotoStep` and `kuramotoLockingThreshold` kernels.

**Cymatics tests**
- A = 0 on the diagonal.
- Analytic gradient matches finite differences.
- No grain overshoots at m = 7.

**Gravity tests**
- `inspiralSeparationM(12, 0.25, 1518.75) ≈ 6`.
- About 8.17 orbits from r = 12 to 6.
- The chirp consistency identity holds.
- Phase velocity is outward.
- h(6)/h(12) = 2.
- `etaFromQ(1) = 0.25`.

**Pilot tests**
- Single source gives |v| = k, radial.

**Kuramoto tests**
- K_L lies in [1.4, 1.65].
- At K = 2: locked, with R > 0.7.
- At K = 1.2: not locked.
- Lorentzian check: R ≈ 0.707.

**Fuzz tests**
- NaN, ±Infinity, min and max all leave telemetry finite.
- Every mode has ≥ 2 sources.
- The total mode count stays at 46.

## 8. Risks
- Fix the sign in the shader, not the TS orbit.
- Hold r₀ when the retarded time is negative.
- Recompute Chladni mobility per m.
- The scene's ⟨ω⟩ is 1.578, so compute it from the array.
- Floor |ψ|² at nodes.
- Option A moves a sphere off the ruler, so the screenshot baselines and phase5 counts need updating.
- The scene chunk must stay ≤ 12 kB gzip.
