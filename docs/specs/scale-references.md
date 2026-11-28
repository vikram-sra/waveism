# Spec — "What lives at this scale" ruler reference labels

> **Author**: `phd-spec-auditor` agent · 2026-11-28 · **Status**: ✅ approved by the maintainer 2026-11-28 · implemented in `src/ontology/scaleReferences.ts`
> **Feature**: when the pointer probe sits on the home-atlas ruler, show the nearest real reference length under the `10ˣ m` read-out, e.g. `≈ 10⁻¹⁵ m · proton`.

## Verdict
Sound, with one correction: the ruler's top at 10²⁶ m is the **Hubble radius** (c/H₀ ≈ 1.4×10²⁶ m), not the cosmic web (10²³–10²⁵ m) and not the observable universe (comoving radius 4.4×10²⁶ m, outside the clamp). Below ~10⁻¹⁸ m nothing has observed structure, so those entries name *probe lengths*, and the Planck length is tiered `open_question`.

## Data → `src/ontology/scaleReferences.ts` (no DOM/THREE imports, `Object.freeze`)

| exp | label | lengthNote | tier | caveat | src |
|---|---|---|---|---|---|
| -35 | Planck length | ℓ_P = √(ħG/c³) ≈ 1.6×10⁻³⁵ m | open_question | The value is a CODATA constant; whether it is a physical minimum length is untested. | S1, S2 |
| -27 | cosmic-ray wavelength | ħc/E of the highest-energy cosmic ray recorded (3.2×10²⁰ eV, 1991) ≈ 6×10⁻²⁸ m | established | A lab-frame wavelength, not the size of anything. | S3, S1 |
| -20 | LHC resolving scale | ħc/√s at √s = 13.6 TeV ≈ 1.5×10⁻²⁰ m | established | Best-case probe distance; quark collisions resolve ~10⁻¹⁹ m. | S4, S1 |
| -15 | proton | charge radius ≈ 0.84 fm (diameter ≈ 1.7×10⁻¹⁵ m) | established | — | S1, S5 |
| -10 | hydrogen atom | Bohr radius ≈ 5.3×10⁻¹¹ m (diameter ≈ 1.1×10⁻¹⁰ m) | established | — | S1 |
| -7 | influenza virus | virion diameter ≈ 100 nm | established | — | S6 |
| -5 | red blood cell | disc diameter ≈ 7.8 µm | established | — | S7 |
| 0 | human height | adult height ≈ 1.6–1.8 m | established | — | S8 |
| 7 | Earth | diameter ≈ 12 742 km | established | — | S9 |
| 9 | Sun | diameter ≈ 1.39×10⁹ m | established | — | S10 |
| 11 | Earth–Sun distance | 1 au = 1.496×10¹¹ m | established | — | S11 |
| 13 | M87* black hole | Schwarzschild radius ≈ 1.9×10¹³ m (M ≈ 6.5×10⁹ M☉) | established | The horizon radius is computed from the EHT-measured mass; the shadow, not the horizon, is imaged. | S12 |
| 16.6 | nearest-star distance | Sun → Proxima Centauri ≈ 1.30 pc = 4.0×10¹⁶ m | established | — | S13 |
| 21 | Milky Way disk | stellar disk diameter, order of 30 kpc ≈ 1×10²¹ m | established | The disk fades out exponentially; any "diameter" depends on the cutoff chosen. | S14, S15 |
| 22.4 | distance to Andromeda | ≈ 0.78 Mpc = 2.4×10²² m | established | — | S16 |
| 24.7 | baryon acoustic scale | sound horizon r_d ≈ 147 Mpc = 4.5×10²⁴ m (comoving) | established | A statistical clustering length in the cosmic web, not a single object. | S17 |
| 26 | Hubble radius | c/H₀ ≈ 1.3–1.4×10²⁶ m (≈ 14 Gly) | established | Not the edge of the universe; the observable radius is about 3× larger. | S17, S18 |

Max gap is 8 decades (−35 → −27); nothing established exists in that range.

## Matching — `nearestScaleReference(e, prev)`
- Use the continuous `probe.exponent`, never a rounded one.
- Nearest by |e − exp|; on a tie the smaller exponent wins. Accept if d ≤ 1.5 (inclusive), otherwise `null`. A blank band means nothing is catalogued there.
- Hysteresis: keep `prev` while |e − prev| ≤ 1.6, unless the new best is more than 0.1 decade closer.
- Render only when the probe is active and no sphere is hovered.

## Copy
- Second line under the read-out: `≈ 10^{round(entry.exponent)} m · {label}`. Show the **entry's** exponent, never the pointer's.
- Labels are noun phrases. Never use "is", "smallest", "largest", "edge", or "size of the universe".
- Probe or derived lengths name the length, not an object.
- An `open_question` entry carries a visible tier hint.
- No `aria-live` on this text.

## Sources
- **S1** CODATA 2018, *Rev. Mod. Phys.* 93, 025010 (2021)
- **S2** Hossenfelder, *Living Rev. Relativ.* 16, 2 (2013); Garay, *IJMPA* 10, 145 (1995)
- **S3** Bird et al., *ApJ* 441, 144 (1995)
- **S4** PDG, *Phys. Rev. D* 110, 030001 (2024)
- **S5** Pohl et al., *Nature* 466, 213 (2010)
- **S6** Noda, *Front. Microbiol.* 2, 269 (2012)
- **S7** Guyton & Hall, *Textbook of Medical Physiology*, "Red Blood Cells"
- **S8** NCD-RisC, *eLife* 5, e13410 (2016)
- **S9** NASA NSSDCA Earth Fact Sheet
- **S10** IAU 2015 B3; Prša et al., *AJ* 152, 41 (2016)
- **S11** IAU 2012 B2
- **S12** EHT Collaboration, *ApJL* 875, L1 & L6 (2019)
- **S13** Gaia DR3, *A&A* 674, A1 (2023)
- **S14** Bland-Hawthorn & Gerhard, *ARA&A* 54, 529 (2016)
- **S15** López-Corredoira et al., *A&A* 612, L8 (2018)
- **S16** McConnachie, *AJ* 144, 4 (2012)
- **S17** Planck 2018 VI, *A&A* 641, A6 (2020)
- **S18** Riess et al., *ApJL* 934, L7 (2022)

## Test invariants
- 12–18 entries, with strictly increasing exponents.
- Every exponent lies in [−35, 26]; the first is −35 and the last is 26.
- Max gap ≤ 8.
- Labels are ≤ 22 code points, trimmed, and free of the banned words.
- Every entry has a real source.
- Tier is never `waveism_metaphor`; every `open_question` entry has a caveat.
- Exponents are integers, or have one decimal only when |frac| > 0.3.

Matching edge cases:
- nearest(−15) → proton; nearest(−13.5) → proton (inclusive bound); nearest(−13.4) → null
- nearest(−31), nearest(−23), nearest(3) → null
- nearest(−35) → Planck; nearest(26) → Hubble radius
- nearest(21.7) → Milky Way (tie goes to the smaller exponent); nearest(−12.5) → null
- NaN and ±Infinity → null
- Hysteresis: nearest(21.75, MW) → MW; nearest(21.85, MW) → Andromeda

## Existing copy the spec flagged — resolution
1. **Fixed.** The `cosmic` module is now `scaleLabel: '10²³–10²⁵ m'`, `scaleOrder: 25`, so the ruler's top end is `COSMIC WEB · 10²⁵ m` (no longer mislabelling the 10²⁶ m Hubble radius). Copy changed from "61" to "60 orders of magnitude". The Hubble-radius entry stays in the data but is beyond the ruler's top end.
2. **Kept.** `uncertainty` stays at `scaleOrder: −35`: its *Planck Foam* mode (tier `open_question`) is the module's Planck-scale content. Δx·Δp ≥ ħ/2 itself holds at every scale, and the module copy does not claim otherwise.
