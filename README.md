# Waveism | Epistemic Interface

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

> A Unified Field Theory Dashboard — Interactive physics visualizations exploring fundamental concepts from quantum mechanics to cosmology.

**[▶ Live Demo](https://waveism.duar.one)** | **[◆ Contribute](DOCS_CONTRIBUTING.md)** | **[⚠ Report Bug](https://github.com/vikram-sra/waveism/issues)**

## ⬡ Project Overview

| Category | Details |
|----------|---------|
| **Type** | Progressive Web App (PWA) |
| **Stack** | Vite 6, strict TypeScript, Three.js r172 (WebGL2), no UI framework |
| **Design** | Dark 3D atlas with three epistemic tiers: Established, Open Question, Waveism Metaphor |
| **Platform** | Desktop, tablet and phone; installable, works offline |
| **Navigation** | 3D home atlas ordered by physical scale → one route per module (`/modules/<id>`) |

---

## ◈ Visualization Modules

| Module | Route | Question Explored | Domain |
|--------|------|-------------------|--------|
| **Quantum** | `/modules/quantum` | Can you be in two places? | Wave function, superposition |
| **Uncertainty** | `/modules/uncertainty` | Is reality fundamentally blurry? | Heisenberg's limit |
| **Waveism** | `/modules/wave_theory` | Is everything just a vibration? | Oscillatory reality |
| **Resonance** | `/modules/resonance` | Why does energy amplify? | Interference, entrainment |
| **Chaos** | `/modules/chaos` | Can a butterfly cause a storm? | Strange attractors |
| **Arrow** | `/modules/arrow` | Why can't we reverse time? | Entropy, thermodynamics |
| **Fabric** | `/modules/fabric` | What is empty space made of? | Metric tensor |
| **Wormhole** | `/modules/wormhole` | Are there shortcuts in space? | Topological bridges |
| **Spacetime** | `/modules/spacetime` | Is the future already written? | 4D continuum, worldlines |
| **Black Hole** | `/modules/blackhole` | What happens if you fall in? | Singularities, curvature |
| **Expansion** | `/modules/expansion` | Where is the universe going? | Cosmic acceleration |
| **Cosmic** | `/modules/cosmic` | What does the universe look like? | Galactic filaments |

---

## ▣ Project Structure

| Path | Purpose |
|------|---------|
| `index.html` | Single-page entry (`/src/main.ts`) |
| `src/main.ts` | Router: home ⇄ `/modules/<id>`, view transitions, service worker |
| `src/engine/` | One persistent WebGL renderer, camera rig, pointer input, adaptive DPR, GPU disposal registry |
| `src/scenes/<id>/` | One `SceneModule` per module plus its modes (equations, sliders, epistemic tier, sources) |
| `src/physics/` | Pure `Float64Array` simulation kernels, unit-tested without a browser |
| `src/ontology/` | Module catalog, epistemic tiers, LaTeX equations compiled to MathML at build time |
| `src/shell/` | Home scale atlas, module HUD, Fibonacci silence spiral, styles |
| `tests/` | Vitest physics conservation, lifecycle fuzzing, VRAM swap stress, layout behaviour |
| `scripts/` | Bundle budgets, SEO prerendering, agent wrapper sync |
| `agents/`, `AGENTS.md` | AI agent team (spec auditor, implementer, QA verifier) and shared brief |

---

## ⚡ Features

| Feature | Implementation |
|---------|----------------|
| **3D Scale Atlas** | Home spheres sit on a Planck → cosmic-web ruler; the pointer turns the atlas and reads out its scale |
| **Single WebGL Context** | Scenes swap inside one renderer; GPU resources are reference-counted and disposed |
| **Build-time MathML** | `temml` compiles every equation to native `<math>`, with no math runtime in the browser |
| **Epistemic Tiers** | Every mode is labelled Established, Open Question, or Waveism Metaphor |
| **Zero idle cost** | Rendering stops when a scene is settled or the tab is hidden |
| **PWA** | Workbox service worker; installable and works offline |
| **Strict CSP** | 100 % self-hosted (`default-src 'self'`) |

---

## ► Getting Started

```bash
npm install
npm run dev        # Vite dev server
npm test           # physics & lifecycle tests
npm run e2e        # browser tests on the production build (run npm run build first)
npm run verify     # full release gate: typecheck, tests, build, budgets, source guards, agent sync
npm run build      # production build in dist/
./run.mjs serve    # serve the built dist/ locally
```

Then open [http://localhost:5173](http://localhost:5173) (dev) or [http://localhost:8000](http://localhost:8000) (`./run.mjs serve`).

---

## ◉ Design System

| Token | Value |
|-------|-------|
| `--bg` | `#000508` |
| `--accent` | Dynamic per phase (eg. `#00ddff`, `#ff0055`) |
| **Font (Display)** | JetBrains Mono |
| **Font (Body)** | Inter |

---

## ⟡ Contributing

We welcome contributions! Whether it's:
- ⚠ **Bug fixes**
- ◆ **New visualizations** for physics concepts
- ▪ **Documentation improvements**
- ◉ **UI/UX enhancements**

Please read our [**Contributing Guidelines**](DOCS_CONTRIBUTING.md) before submitting a PR.

---

## ⬢ License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details.

You are free to use, modify, and distribute this project with attribution.

---

## ◇ Acknowledgments

- **Three.js** for 3D rendering capabilities
- **Physics community** for accurate representations
- **Contributors** who help improve this project

---

*Built with curiosity about the fundamental nature of reality.*

---

## ⚛ Scientific Accuracy

This project is **scientific communication**, not a physics engine. All established physics — equations, descriptions, and concepts — is sourced from standard textbooks and peer-reviewed literature.

Content labeled **"Waveism"** represents speculative interpretive bridges between established theories.

Every mode carries one of three badges (Established, Open Question, Waveism Metaphor); the **Key** button on the home screen explains them.

### Accuracy Audit
The codebase has undergone a physics accuracy audit verifying:
- ✅ Heisenberg uncertainty (`Δx·Δp ≥ ℏ/2`) — correct inverse relationship
- ✅ Lorenz attractor (σ=10, ρ=28, β=8/3) — canonical parameters with RK4 integration
- ✅ Double-slit interference — textbook superposition with Fraunhofer intensity
- ✅ Boyer–Lindquist orbital dynamics & redshift — `Ω = √(GM/r³)` with `√(1 - 1.5 rₛ/r)` photon redshift + Doppler beaming
- ✅ Landauer's principle — Maxwell's Demon equation corrected to `ΔS_erase ≥ k_B ln 2`
