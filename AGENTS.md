# Waveism — Agent Guide

Interactive 3D physics atlas: 12 real-time simulations ordered by physical scale, from the Planck length (10⁻³⁵ m) to the cosmic web (10²³–10²⁵ m). Vite 6 + strict TypeScript + Three.js r172 (WebGL2), no UI framework. Live at `waveism.duar.one` (Netlify, publishes `dist/`).

This file is the shared brief for every coding agent (Claude Code, Gemini CLI, Antigravity, Codex…). Specialist agents live in [`agents/`](agents/).

## Commands

| Task | Command |
| :--- | :--- |
| Dev server | `npm run dev` (Vite, http://localhost:5173) |
| Typecheck | `npm run typecheck` |
| Unit / physics tests | `npm test` (Vitest, Node — no browser) |
| Production build | `npm run build` (tsc → vite build → prerender SEO shells) |
| Browser tests | `npm run build && npm run e2e` (Playwright on `vite preview`, pages loaded with `?freeze`) |
| Screenshot baselines | `npm run e2e:update` (rewrites this OS's baselines in `e2e/__screenshots__/`; review the images before committing) |
| Full release gate | `npm run verify` (typecheck + tests + build + budgets + `run.mjs` source guards + agent sync check) |
| Regenerate agent wrappers | `npm run agents:sync` |

Never report work as done without `npm run typecheck && npm test` passing; for anything that touches the bundle, also `npm run build && node scripts/verify-budgets.mjs`.

## Architecture map

```
src/main.ts                     router: Home ⇄ /modules/<id>, view transitions, SW registration
src/engine/                     RendererSingleton (one WebGL context), CameraRig, PointerController,
                                AdaptiveDpr, DisposableRegistry, Starfield3D, SceneModule contract (types.ts)
src/scenes/<id>/                <Name>Scene.ts implements SceneModule · <id>.modes.ts → ModeSpec[]
src/scenes/registry.ts          lazy import + camera preset per scene
src/scenes/home/                WaveManifoldScene (background wave field) + waveFieldMath
src/physics/                    pure Float64Array kernels (no THREE/DOM) — unit-tested directly
src/ontology/catalog.ts         MODULE_CATALOG (ModuleMeta), EPISTEMIC_META, REGIME_META
src/ontology/equations.source.json  LaTeX → MathML at build time (virtual:waveism-mathml, temml)
src/shell/                      ScaleAtlasHome + motionSystem (home), ModuleShell (module HUD),
                                FibonacciCursor (silence spiral), sphereTotems, shell.css
tests/*.test.ts                 Vitest: physics conservation, lifecycle fuzzers, VRAM swap stress, atlas layout
e2e/*.pw.ts                     Playwright: home layout/label overlap, touch & keyboard, every module route, screenshots
scripts/                        verify-budgets.mjs, prerender-routes.mjs, sync-agents.mjs
run.mjs                         CLI: dev / serve dist / source guards (`verify`) / list routes
```

### SceneModule contract (`src/engine/types.ts`)

`mount(ctx)` → `update(realDt, elapsed)` → `dispose()`, plus `isSettled()` and optional `getModes/setMode/setParam/setTimeScale/reset/getTelemetry/onPointerTap/onPointerHover`. Each mode is a `ModeSpec` (`src/ontology/types.ts`) with `epistemicTier`, `equationKey`, `slider` bounds, `caveat`, `waveismBridge`, `sources`.

Adding a module touches: `src/scenes/<id>/` (scene + modes), `registry.ts`, `MODULE_CATALOG`, `equations.source.json`, `vite.config.ts` `PORTED_MODULES`, `scripts/verify-budgets.mjs` `ALL_SLUGS`, `scripts/prerender-routes.mjs`, and tests (`tests/phase5.test.ts` *3D Scale Atlas Home Layout* covers ruler order and overlap).

## Invariants (hard rules — distilled from real bugs)

**Time & loop**
- Integrate with the clamped `realDt` passed to `update()` (≤ 0.05 s). Never hardcode per-frame steps; 120 Hz displays will run 2× fast.
- Damping is frame-rate independent: `1 - Math.exp(-k * dt)` or `1 - Math.pow(1 - d, dt * 60)`.
- Return `true` from `isSettled()` only when nothing animates, so the renderer can drop to 0 % rAF. Call `ctx.wake()` after any state change.
- Periodic DOM work must skip while `document.hidden || renderer.isPaused()`.

**GPU lifecycle**
- Every geometry/material/texture goes through the scene's `DisposableRegistry` (`track`, `trackGroup`, `release`, `disposeGroup`). Rebuilt resources are released before replacement — including inside `setParam` when topology depends on the slider.
- `dispose()` leaves `scene.children.length === 0`; the 50-swap stress test enforces it.
- WebGL2 only: use `fwidth()` directly, never `extensions: { derivatives: true }`.
- Prefer analytical `fwidth()`/`smoothstep` contours over wireframes or `CanvasTexture` sprites; prefer `InstancedMesh` over many meshes.

**Physics**
- Kernels live in `src/physics/` with no THREE/DOM imports, so Vitest can prove them.
- Conservation tests: symplectic integrators for Hamiltonian systems; assert `|ΔE/E₀|` and momentum bounds. Choose energy datums so `E₀ > 0`.
- Mesh transforms derive from the ODE's coordinate convention (sign bugs detached pendulum rods once).
- Preserve reversibility at boundaries (specular reflection, not clamping).
- Slider domains must be non-singular at `min`, `max` and default; the fuzzer feeds extremes and `NaN`.

**Epistemics (non-negotiable)**
- Every mode and every claim carries exactly one tier: `established` (textbook / experimentally verified), `open_question` (valid theory, unresolved or unobserved), `waveism_metaphor` (interpretive analogy, not physics).
- Metaphor text never appears under a heading that implies physics. Unverified numbers are not shown as facts.
- `sources` cite real, checkable references. Do not invent citations.

**Shell & UX**
- Pointer and touch share one bounded state machine; clamp pitch on both.
- Respect `prefers-reduced-motion`; keep `viewport-fit=cover` safe areas.
- `?freeze` (src/shell/freezeMode.ts) must stay deterministic: seeded `Math.random`, paused renderer, no transitions, no silence dolly. Mouse-pointer devices load no cursor; touch devices load the resting spiral body statically (placed from the atlas, never carried by taps). Wait for `.fib-cursor.is-visible` before snapshotting a touch context. Never let the first paint wait on a view transition or a rendered frame.
- The pre-SPA `modules/*.html` and `components/` are retired (last present at tag `v2.0.0-rc1`); `run.mjs verify` fails if they reappear.
- Ruler reference labels come from `src/ontology/scaleReferences.ts` (spec in `docs/specs/scale-references.md`); edit that data only through the spec workflow.
- Home atlas: spheres are DOM nodes positioned from `Page1MotionSystem.step()`; the ruler/probe overlay comes from `getGuides()`. Scale-bound modules sit on the ruler by `scaleOrder`; labels that don't start with `10` are scale-free and orbit above.

**Build & security**
- 100 % self-hosted: CSP is `'self'`; no CDN URLs in `dist/` (budget script fails otherwise).
- Gzip budgets: shell ≤ 40 kB, three ≤ 150 kB, initial ≤ 180 kB, CSS ≤ 15 kB, each scene chunk ≤ 12 kB.
- Service worker is Workbox via `vite-plugin-pwa`; localhost unregisters SWs on boot.

## Agent team

| Agent | Use it for | Writes code? |
| :--- | :--- | :--- |
| [`phd-spec-auditor`](agents/phd-spec-auditor.md) | Turning a module idea, mode, or copy change into a reviewable physics + epistemic spec | No |
| [`scene-shader-implementer`](agents/scene-shader-implementer.md) | Building an approved spec into a `SceneModule`, modes, catalog entries and tests | Yes |
| [`physics-qa-verifier`](agents/physics-qa-verifier.md) | Independent verification of a change: gates, disposal, epistemic labels, budgets | No |

### Workflow

1. **Spec** — `phd-spec-auditor` produces the spec (equations, units, slider domains, tiers, sources, test invariants).
2. **Human gate** — the maintainer approves or edits the spec. Implementation does not start without it.
3. **Build** — `scene-shader-implementer` implements exactly the approved spec.
4. **Verify** — `physics-qa-verifier` runs the gates and audits; it reports, it does not fix.
5. **Learn** — any new pitfall goes into `.gemini/lessons_learned.md`; if it is a hard rule, add it to *Invariants* above.

Small fixes (a typo, a CSS tweak) skip steps 1–2 but still pass step 4's commands.

### Using the agents per tool

- **Claude Code** — `npm run agents:sync` writes `.claude/agents/*.md`; invoke by name ("use the physics-qa-verifier agent…").
- **Gemini CLI / Antigravity** — the same sync writes `.gemini/agents/*.md`; or ask the agent to "act as `agents/<name>.md`".
- **Anything else** — paste or reference `agents/<name>.md` as the system prompt.

Edit only `agents/*.md`; the generated wrappers are overwritten on sync, and `npm run verify` fails if they drift.
