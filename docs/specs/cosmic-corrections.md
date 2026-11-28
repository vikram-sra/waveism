# Correction spec — `cosmic` module (Cosmic Web)

> **Author**: `phd-spec-auditor` agent · 2026-11-28 · **Status**: ✅ approved by the maintainer 2026-11-28 (recommended options) · implemented in Phase E
> **Scope**: `src/scenes/cosmic/*`, `src/physics/cosmology.ts`, the `cosmic` catalog entry and `cosmic*` equation keys; Option A also touches `src/scenes/fabric/fabric.modes.ts`.

## 1. Verdict
Sound overall, with four problems:
1. **BAO epoch error.** 147 Mpc is the sound horizon at the **baryon drag epoch**, r_d (z_d ≈ 1060). At **recombination** it is r_* ≈ 144.4 Mpc (Planck 2018 VI, Table 2). The copy, the equation's upper limit `t_rec`, and the telemetry label `r_s` all name the wrong epoch.
2. **The web scene doesn't compute what it shows.** The scene displays δ = (ρ−ρ̄)/ρ̄ but computes no δ and no Zel'dovich dynamics. It scatters galaxies around 18 hand-placed nodes on concentric radii, which hints at a cosmic centre. The caveat field holds an implementation note.
3. **Metaphor/physics swaps.** The `web` bridge makes a false physical claim ("sculpts acoustic waves into filaments"). The `emc2` bridge states real physics (the Klein–Gordon gap) under the metaphor heading.
4. **`emc2` is misplaced.** E² = (pc)² + (m₀c²)² holds at every scale, so it doesn't belong in a module pinned to 10²³–10²⁵ m.

`scaleLabel '10²³–10²⁵ m'` / `scaleOrder 25` is **correct** for web + BAO. Keep it.

## 2. Equations
| key | LaTeX | status |
|---|---|---|
| `cosmic`, `cosmic:web` | `\delta(\mathbf{x},t)=\frac{\rho(\mathbf{x},t)-\bar\rho}{\bar\rho}` | keep (definition; copy labels the scene schematic) |
| `cosmic:bao` | `r_d=\int_{z_d}^{\infty}\frac{c_s(z)}{H(z)}\,dz,\quad c_s=\frac{c}{\sqrt{3(1+R)}},\quad R=\frac{3\rho_b}{4\rho_\gamma}\approx 147\ \text{Mpc}` | **replace** |
| `cosmic:zeldovich` (new, Option A) | `\mathbf{x}(\mathbf{q},t)=\mathbf{q}-D(t)\,\nabla_{\mathbf{q}}\phi(\mathbf{q}),\quad \frac{\rho}{\bar\rho}=\prod_{i=1}^{3}\frac{1}{1-D\lambda_i}` | add |
| `fabric:emc2` (Option A) | `E^2=(pc)^2+(m_0c^2)^2` | move; delete `cosmic:emc2` |

r_d closed form (Eisenstein & Hu 1998 eq. 6):

r_d = (2/(3k_eq))·√(6/R_eq)·ln[(√(1+R_d) + √(R_d+R_eq)) / (1+√R_eq)]

| Input | Value |
|---|---|
| k_eq | √(2ω_m(1+z_eq)) / 2997.92 Mpc⁻¹ |
| 1+z_eq | ω_m/ω_r |
| ω_r | ω_γ(1 + 0.2271 N_eff) |
| R(z) | (3ω_b/4ω_γ)/(1+z) |
| ω_γ | 2.473×10⁻⁵ |
| Planck inputs | ω_b 0.02237, ω_m 0.1430, N_eff 3.046, z_d 1059.94 |

Result: 146.9 Mpc, against Planck's 147.09 ± 0.26 Mpc (0.1 %).

## 3. Corrections
| # | mode | field | current → proposed | reason | sev |
|---|---|---|---|---|---|
| C1 | web | caveat | implementation note → "Schematic: galaxies are scattered around hand-placed filaments, not evolved from initial conditions. The slider tightens clustering; it is not cosmic time." | not a caveat; no δ computed | **must** |
| C2 | web | bridge | "Gravitational amplification sculpts … acoustic waves into … filaments" → "Analogy: like rain draining off uneven ground into channels, gravity drains matter out of slightly emptier regions into walls and filaments." | false physics (acoustic ≈ 1 % BAO feature) | **must** |
| C3 | bao | summary | "frozen at recombination (r_s ≈ 147 Mpc)" → "Sound waves in the early photon–baryon plasma stalled at the baryon drag epoch (z ≈ 1060), leaving a preferred galaxy separation r_d ≈ 147 Mpc comoving (≈ 4.5×10²⁴ m). This standard ruler constrains expansion history, dark energy and curvature." | epoch | **must** |
| C4 | bao | equation | `r_s = ∫_0^{t_rec}…` → §2 r_d form | epoch | **must** |
| C5 | bao | slider label | "Shell Scale (r_s)" → at minimum "Hypothetical r_d" (preferred: C6) | counterfactual, unlabelled | **must** |
| C6 | bao | slider | 50–200 Mpc → `Matter density ω_m = Ω_m h²` 0.100–0.200, step 0.001, default 0.143; shells scale by `soundHorizonDragMpc(ω_m)/147.09` | real physical dependence (r_d ≈ 160 → 134 Mpc) | should |
| C7 | bao | caveat | keep + "The CMB acoustic peaks record the same physics at r_* ≈ 144 Mpc. Survey papers often quote ≈ 99 h⁻¹ Mpc." | cross-link `expansion:cmb` | should |
| C8 | bao | bridge | "Standing acoustic waves…" → "Analogy: each early overdensity rang like a struck bell; the outgoing sound shell stalled and froze as a faint ring." | outgoing shell, not a standing wave | should |
| C9 | bao | year/sources | → "Peebles–Yu & Sunyaev–Zel'dovich 1970 / SDSS & 2dFGRS 2005"; sources B1–B6 | theory predates detection | should |
| C10 | bao | telemetry | `r_s` → `r_d` = "147 Mpc ≈ 4.5×10²⁴ m" | epoch; ties to ruler | should |
| C11 | web | summary | → "Matter forms walls, filaments and halos around underdense voids (δ ≈ −0.8 at void centres), grown by gravity from fluctuations seen in the CMB at ΔT/T ~ 10⁻⁵. Galaxies are biased tracers of this mostly dark-matter structure." | dark matter, bias, magnitudes | should |
| C12 | web | slider label | "Filament Contrast" → "Clustering (schematic)" | not δ | should |
| C13 | web | geometry | concentric nodes → periodic cube (or C15) | implies a centre | should |
| C14 | emc2 | placement | **Option A (recommended):** move to `FABRIC_MODES` and add C15. **Option B:** keep it and prefix the caveat with "Scale-free: holds identically at every scale; shown here only as relativity background." | scale-free law in a scale-pinned module | **must** (either) |
| C15 | zeldovich (new) | whole mode | see §4 | real Zel'dovich content; keeps ≥ 3 modes | should (required with A) |
| C16 | emc2 | slider unit | "GeV" → "GeV/c²"; telemetry "m₀ = x GeV/c²", "E(p=0) = x GeV" | mass vs energy units | **must** |
| C17 | emc2 | caveat | → "E₀ = m₀c² is the rest energy, the p = 0 point of the shell. Photons (m₀ = 0) have E = pc." | invariant-mass usage (Okun 1989) | should |
| C18 | emc2 | bridge | physics moves to the summary (Klein–Gordon gap ω₀ = m₀c²/ħ); new bridge: "Analogy: mass behaves like a waveguide cutoff." | physics under the metaphor badge | should |
| C19 | emc2 | summary | "…asymptotic to the massless light cone" → "…mass-shell hyperboloids in momentum space, asymptotic to the null cone E = pc" | momentum space, not spacetime | should |
| C20 | emc2 | shader | one shared axis scale for p and E; draw a faint m₀ = 0 reference cone | asymptote is at 35°, not 45° | should |
| C21 | emc2 | year/sources | → "Einstein 1905 / Minkowski 1908"; E1–E4 | Dirac is not the origin | should |
| C22 | catalog | summary | "Primordial quantum fluctuations…" → "Small primordial density fluctuations, amplified by gravity, collapse into sheets, filaments and halos around deep voids." | the quantum origin is the inflation hypothesis (tier mix) | **must** |
| C23 | catalog | subtitle | keep if C15 lands; otherwise "Filaments, Voids & the Acoustic Scale" | truth in labelling | should |
| C25 | bao | material | `wireframe: true` → fwidth/Fresnel rim shader | AGENTS.md rendering rule | should |

Out-of-scope issues noticed in other modules:
- The `expansion:cmb` bridge states physics.
- The `expansion:timeline` caveat states inflation as fact.
- `expansion`'s natural scale is the 10²⁶ m Hubble radius.
- `fabric:expansion` overlaps `expansion:hubble`.
- Implementation notes sit in the `expansion:hubble` and `spacetime:causal-net` summaries.

## 4. New mode — `zeldovich` (Option A)

**Basics**
- Label: "Zel'dovich Pancakes"
- Year: Zel'dovich, 1970
- Tier: `established`
- Slider: `Growth D/D_sc` · 0–1.5 · step 0.05 · default 1.0

**Copy**
- **summary:** "Each mass element moves along a straight line set by the initial potential, x = q − D∇φ. Matter collapses first along one axis into sheets (pancakes), then into filaments."
- **caveat:** "Approximation: exact in 1D before shell crossing, and invalid once streams cross (D > D_sc). The initial field is a seeded toy spectrum, not ΛCDM."
- **bridge:** "Analogy: like light focused into caustics by a rippled pool surface, matter flows focus into bright sheets."

## 5. Sources
- **Web**
  - W1 Zel'dovich, A&A 5, 84 (1970)
  - W2 Bond, Kofman & Pogosyan, Nature 380, 603 (1996)
  - W3 Cautun et al., MNRAS 441, 2923 (2014)
  - W4 Gott et al., ApJ 624, 463 (2005)
  - W5 Planck 2018 I, A&A 641, A1 (2020)
- **BAO**
  - B1 Peebles & Yu, ApJ 162, 815 (1970)
  - B2 Sunyaev & Zel'dovich, Ap&SS 7, 3 (1970)
  - B3 Eisenstein et al., ApJ 633, 560 (2005)
  - B4 Cole et al., MNRAS 362, 505 (2005)
  - B5 Planck 2018 VI, A&A 641, A6 (2020), Table 2
  - B6 Eisenstein & Hu, ApJ 496, 605 (1998)
  - B7 DESI 2024 VI, JCAP 02 (2025) 021
  - B8 Eisenstein, Seo & White, ApJ 664, 675 (2007)
- **Zel'dovich**
  - Z2 Shandarin & Zel'dovich, Rev. Mod. Phys. 61, 185 (1989)
- **Energy–momentum**
  - E1 Einstein, Ann. Phys. 18, 639 (1905)
  - E2 Taylor & Wheeler, *Spacetime Physics* 2nd ed. (1992), ch. 7
  - E3 Okun, Physics Today 42(6), 31 (1989)
  - E4 Peskin & Schroeder (1995), ch. 2

## 6–7. Method and test invariants

**Method**
- All modes are static maps of the slider. `update()` stays a no-op and `isSettled()` stays true.
- `soundHorizonDragMpc` uses the closed form above.
- `zeldovichPositions(D, seed, out)` is a seeded, periodic, analytic-gradient kernel, recomputed only on input.
- `massShellEnergy(p, m) = √(p² + m²)`.

**BAO tests**
- `|r_d(0.1430)/147.09 − 1| < 0.01`
- r_d is strictly decreasing in ω_m and finite at min, default and max.

**Zel'dovich tests**
- `D = 0` returns `x === q`.
- Same seed gives the same output.
- Curl of ψ < 1e-6.
- The Jacobian changes sign across D_sc.

**Mass-shell tests**
- `|E² − p² − m²| ≤ 1e-12·E²`
- `E ≥ max(|p|, m)`

**Copy tests**
- No implementation notes in summaries or caveats.
- The `bao` copy names `r_d` and `drag`.
- The catalog summary contains no "quantum".
- `emc2` unit is GeV/c².

**Option A tests**
- `COSMIC_MODES = [web, zeldovich, bao]`
- `FABRIC_MODES` contains `emc2`
- Total mode count goes from 46 to 47.

## 8. Risks
- Zel'dovich sign: x = q − D∇φ.
- ω is Ω_m h², not Ω_m.
- Hold z_d fixed.
- Move `emc2` atomically (both mode tables, the equation key and the tests in one change).
- Seed explicitly (keeps `?freeze` deterministic).
- Dispose rebuilt buffers through the registry.
