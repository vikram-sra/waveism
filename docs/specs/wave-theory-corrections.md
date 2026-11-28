# Correction spec — `wave_theory` module (Epistemic Topology)

> **Author**: `phd-spec-auditor` agent · 2026-11-28 · **Status**: ✅ approved by the maintainer 2026-11-28 (recommended options) · implemented in Phase E
> **Scope**: `src/scenes/wave_theory/*`, `src/physics/hamiltonian.ts`, the `wave_theory` catalog entry and equation keys, and the route description in `scripts/prerender-routes.mjs`.

## 1. Verdict
The framing and the per-mode tiers are right: topology is `waveism_metaphor`, QFT is `established`, Bohmian is `open_question`.

The strongest objection: **two modes describe physics the scene never computes.**
- `qft` and `bohmian` share one decorative GLSL height field (a Gaussian·sin·cos mixed with two sinusoids). It has no field equation, no complex ψ, no phase gradient and no streamlines.
- Yet the Bohmian summary promises "phase-gradient streamlines", and the `established` QFT mode shows a mode expansion the render doesn't compute.
- The Bohmian slider, "Slit Coherence", only scales amplitude, which is invisible to Bohmian velocities (v is invariant under ψ → cψ).

The topology mode calls a damped force-directed layout a "Hamiltonian engine" and a "Symplectic Causal Graph". Its |ΔE/E₀| read-out measures dissipation, not integrator error. One edge also points the wrong way: the vacuum is the field's ground state, not its source.

**Resolution**
1. Replace the decorative shader with testable kernels: a Klein–Gordon mode sum for QFT and analytic two-slit de Broglie–Bohm trajectories.
2. Describe the layout honestly.
3. Give every DAG edge its own tier.

**Scale:** keep `scaleLabel: 'Cross-Scale'` and `scaleOrder: -15`. The module is a map spanning scales, and it is already treated as scale-free on the home atlas.

## 2. Equations
- **`wave_theory`:** `G = (V, E),\quad E \subseteq V \times V \ \text{acyclic}`
- **`wave_theory:topology`** (what actually runs): `U(\mathbf{x}) = \sum_{i<j}\frac{k_C}{\sqrt{r_{ij}^2+\varepsilon^2}} + \sum_{(a,b)\in E}\tfrac{k_s}{2}(r_{ab}-\ell_{ab})^2 + \sum_i\Big[\tfrac{\lambda k_w}{2}|\mathbf{x}_i|^2 + \tfrac{k_z}{2}(z_i - z_{L(i)})^2\Big],\quad \ddot{\mathbf{x}}_i = -\nabla_i U - \gamma\dot{\mathbf{x}}_i`
  - Constants: k_C = 110, ε² = 9, k_s = 0.45, k_w = 0.08, k_z = 0.25, γ = 0.15, z_L = 3.6(L − 2.5), λ = slider/100.
- **`wave_theory:qft`** (ħ = c = 1, P&S normalisation): `\hat{\phi}(x) = \int\!\frac{d^3k}{(2\pi)^3}\frac{1}{\sqrt{2\omega_k}}\left(a_{\mathbf{k}}e^{-ik\cdot x} + a_{\mathbf{k}}^\dagger e^{ik\cdot x}\right),\quad \omega_k = \sqrt{|\mathbf{k}|^2+\mu^2}`
  - The render shows the coherent-state ⟨φ⟩ = A Σₙ cₙ cos(kₙ·r − ωₙt + θₙ) over 8 modes, with μ = 0.6.
- **`wave_theory:bohmian`** (ħ = m = σ₀ = 1): `i\hbar\,\partial_t\psi = -\frac{\hbar^2}{2m}\partial_x^2\psi,\quad \dot{x} = \frac{\hbar}{m}\operatorname{Im}\frac{\partial_x\psi}{\psi}`
  - Closed forms with τ = t/2: Gaussian slit waves at ∓d/2.
  - Relative phase: Δφ = τxd/(2(1+τ²)).
  - Fringe spacing: Δx = 4π(1+τ²)/(τd).

## 3. Corrections

### Module
| # | field | current → proposed | sev |
|---|---|---|---|
| M1 | subtitle | "Causal Physics DAG & Interpretive Bridge" → "Concept Graph & Interpretive Bridge" | **must** |
| M2 | summary | → "Interactive map of how descriptions build on one another across scales; each link carries its own epistemic tier." | **must** |
| M3 | equationLabel | "Directed Epistemic Manifold" → "Directed Acyclic Concept Graph" | **must** |
| M4 | equation | `G = (V, E, \Phi)` → `G = (V, E), E ⊆ V×V acyclic` | should |
| M5 | symbols[2] | Φ "Potential Field" → "U · Layout Energy · positions carry no physical meaning" | should |
| M6 | regime | `quantum` → `emergence` | should |
| M7 | prerender description | → "Force-directed 3D concept graph with per-link tiers, a Klein–Gordon mode sum, and de Broglie–Bohm two-slit trajectories." | should |

### topology
| # | field | current → proposed | sev |
|---|---|---|---|
| T1 | equationLabel | "Symplectic Causal Graph" → "Force-Directed Layout Energy" | **must** |
| T2 | equation | `H = T + V` → the §2 U(x) expression | **must** |
| T3 | summary | → "A 15-node directed acyclic concept graph in 6 layers (Spacetime → Fields → Thermodynamics → Biology → Cognition → Social). Line style marks each link's tier; the layout is a damped spring drawing." | **must** |
| T4 | caveat | → "Arrows mean 'is described in terms of', not physical causation. Node positions and distances are a drawing aid and mean nothing." | should |
| T5 | year | "Hamiltonian Ontology" → "Concept map · spring layout" | should |
| T6 | sources | Friston only → keep it scoped to the Inference node; add Anderson 1972 and Fruchterman & Reingold 1991 | should |
| T7 | telemetry | \|ΔE/E₀\| → "E_layout" + "Dissipated" = (E₀−E)/E₀, rebasing E₀ in `applyParam` | **must** |
| T8 | edges | `QUANTUM_VACUUM → QUANTUM_FIELD` → `QUANTUM_FIELD → QUANTUM_VACUUM`; Vacuum moves to layer 1 | **must** |
| T9 | edge spec | add `tier` per edge; render 3 LineSegments (solid / amber / faint magenta) | should |
| T10 | step() | one step with h = min(0.025, dt) → n = ⌈dt/0.025⌉ substeps (n ≤ 6) | should |
| T11 | isSettled() | always false → true when KE < 1e-8 | should |

### qft
| # | field | current → proposed | sev |
|---|---|---|---|
| Q1 | render | decorative shader → GLSL 8-mode Klein–Gordon sum, mirrored in `src/physics/fieldModes.ts` | **must** |
| Q2 | equation | missing 1/√(2ω_k), ψ → the §2 φ̂ expression | **must** |
| Q3 | bridge | "Supports Waveism's central intuition…" → "Echoes Waveism's intuition that particles are excitations of fields; quanta are discrete, which no classical ripple captures." | **must** |
| Q4 | caveat | → "The surface shows ⟨φ⟩ in a coherent state, a classical Klein–Gordon wave. Vacuum fluctuations average to zero and are not drawn." | **must** |
| Q5 | summary | → "In quantum field theory each field mode is a quantum harmonic oscillator; particles are its quanta, excitations above the vacuum state." | should |
| Q6 | slider | "Excitation Amp" → "Coherent amplitude \|α\|" | should |
| Q7 | sources | add "Ch. 2" to P&S; add Glauber 1963 | should |
| Q8 | telemetry | "Modes: 8", "ω_min = μ: 0.60", "\|α\|" | should |

### bohmian
| # | field | current → proposed | sev |
|---|---|---|---|
| B1 | render | → analytic ρ(x,t) height field plus 32 RK4 trajectories (`src/physics/pilotWave.ts`) | **must** |
| B2 | summary | → "Two Gaussian slit waves spread and interfere; each trajectory obeys ẋ = (ħ/m) Im(∂ₓψ/ψ). Trajectories never cross and gather in bright fringes." | **must** |
| B3 | slider | "Slit Coherence" (amplitude) → "Slit separation d" 6–16, default 10, σ₀ units | **must** |
| B4 | equation | undefined S, V ≠ 0 → the §2 form | should |
| B5 | label | "Bohmian Field" → "Pilot-Wave Trajectories" | should |
| B6 | year | → "de Broglie 1927 · Bohm 1952" | should |
| B7 | caveat | → "Predictions match standard QM; single trajectories are unobservable. The velocity depends non-locally on ψ over configuration space." | should |
| B8 | bridge | → "A picture Waveism borrows: a spread-out wave's phase steering a localized point. The physics does not depend on this reading." | should |
| B9 | sources | Holland Ch. 5; Bohm 1952; Philippidis–Dewdney–Hiley 1979; Kocsis 2011 | should |
| B10 | telemetry | "Δx_fringe(T)", "Crossings: 0" | should |

### All modes
| # | change | sev |
|---|---|---|
| A1 | `setParam(NaN)` falls back to the default before clamping | **must** |
| A2 | `uTime` accumulates realDt·timeScale, so changing the time scale doesn't jump the phase | should |

### Per-edge tiers (T9)
> Implementation note: the spec's lists name 5 open_question edges but require 6; Circadian → Consciousness (the one edge both lists omit) is tiered `open_question`, the cautious reading.

8 established, 6 open_question, 6 waveism_metaphor:
- **open_question:** Entropy → Time Arrow; Decoherence → Time Arrow; Neural → Inference; Neural → Consciousness; Inference → Perception.
- **waveism_metaphor:** Time Arrow → Neural; Time Arrow → Circadian; Perception → Social; Consciousness → Social; Inference → Memetics; Social → Memetics.
- **established:** everything else, including the reversed QFT → Vacuum edge.

## 5. Sources
1. **Module / topology**
   - Anderson, Science 177, 393 (1972)
   - Fruchterman & Reingold, Softw. Pract. Exp. 21, 1129 (1991)
   - Friston, Nat. Rev. Neurosci. 11, 127 (2010)
   - Hairer, Lubich & Wanner, Acta Numerica 12, 399 (2003)
2. **Edge tiers**
   - Zurek, RMP 75, 715 (2003)
   - Albert, *Time and Chance* (2000)
   - Zeh, *The Physical Basis of the Direction of Time* (2007)
   - Clark, BBS 36, 181 (2013)
   - Borbély, Hum. Neurobiol. 1, 195 (1982)
3. **QFT**
   - Peskin & Schroeder (1995) Ch. 2
   - Glauber, Phys. Rev. 131, 2766 (1963)
4. **Bohmian**
   - de Broglie, J. Phys. Radium 8, 225 (1927)
   - Bohm, Phys. Rev. 85, 166 (1952)
   - Holland (1993) Ch. 5
   - Philippidis, Dewdney & Hiley, Nuovo Cim. B 52, 15 (1979)
   - Kocsis et al., Science 332, 1170 (2011)
   - Dürr, Goldstein & Zanghì, J. Stat. Phys. 67, 843 (1992)

## 7. Test invariants

**DAG**
- The edge QFT → Vacuum exists.
- Every edge has a tier, with counts 8 / 6 / 6.

**Topology**
- Undamped: \|ΔE/E₀\| < 1e-4 over 2000 steps at λ ∈ {0.2, 1, 2}.
- Damped: E never increases.
- Substepping advances time by exactly dt.

**QFT**
- The mode sum satisfies the Klein–Gordon equation to 1e-4·A.
- ⟨φ⟩ is linear in A.
- Every ω ≥ μ.

**Bohmian**
- Single-slit trajectories match the closed form to 1e-8.
- No trajectory crossings for d ∈ {6, 10, 16}.
- Equivariance: KS distance < 0.05 against |ψ|².
- Fringe spacing within 2 % of the closed form.
- Velocity is invariant under ψ → 3ψ.

**Fuzz**
- `setParam(NaN)` on its own leaves everything finite.

**Copy**
- No "causal", "Hamiltonian engine", "Manifold" or "Supports Waveism" in the module's strings.

## 8. Risks
- Sign conventions: v = +k for e^{ikx}.
- Reversing the edge changes the layout, so the screenshot baselines need regenerating.
- The scene chunk must stay ≤ 12 kB gzip.
- Use `highp` precision in the GLSL.
- Release the trajectory geometry when it is rebuilt.
- Keep the guidance-law equation identical to `resonance:pilot`.
