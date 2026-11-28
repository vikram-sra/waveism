/**
 * Pure TypeScript General Relativity calculations (zero DOM/Three.js dependencies).
 * Geometric units G = c = 1 for Kerr formulas where lengths are in units of M = r_s / 2.
 */

export function clampSpin(aStar: number): number {
    if (!Number.isFinite(aStar)) return 0;
    return Math.max(0, Math.min(0.998, aStar));
}

/** Schwarzschild radius in km for a mass in solar masses (M_sun). */
export function schwarzschildRadiusKm(massSolar: number): number {
    const m = Math.max(0.01, Number.isFinite(massSolar) ? massSolar : 30);
    return 2.95325 * m;
}

/** Kerr outer event horizon radius r_+ / M = 1 + sqrt(1 - a_*^2). */
export function kerrHorizonM(aStar: number): number {
    const a = clampSpin(aStar);
    return 1 + Math.sqrt(1 - a * a);
}

/** Equatorial ergosphere radius in units of M (always 2M). */
export function kerrErgosphereEquatorialM(): number {
    return 2.0;
}

/** Static-limit ergosphere radius r_E(theta) / M = 1 + sqrt(1 - a_*^2 cos^2(theta)). */
export function kerrErgosphereRadiusM(aStar: number, cosTheta: number): number {
    const a = clampSpin(aStar);
    const c = Math.max(-1, Math.min(1, cosTheta));
    return 1 + Math.sqrt(Math.max(0, 1 - a * a * c * c));
}

/**
 * Bardeen-Press-Teukolsky (1972) prograde Innermost Stable Circular Orbit r_ISCO / M.
 * Smoothly shrinks from 6M (Schwarzschild, a*=0) toward 1M (extremal Kerr, a*->1).
 */
export function kerrProgradeIscoM(aStar: number): number {
    const a = clampSpin(aStar);
    const oneMinusA2 = Math.max(0, 1 - a * a);
    const z1 = 1 + Math.cbrt(oneMinusA2) * (Math.cbrt(1 + a) + Math.cbrt(1 - a));
    const z2 = Math.sqrt(3 * a * a + z1 * z1);
    return 3 + z2 - Math.sqrt(Math.max(0, (3 - z1) * (3 + z1 + 2 * z2)));
}

/** Novikov-Thorne thin-disk radiative efficiency eta = 1 - sqrt(1 - 2 / (3 * r_ISCO)). */
export function kerrRadiativeEfficiency(aStar: number): number {
    const rIsco = kerrProgradeIscoM(aStar);
    return 1 - Math.sqrt(Math.max(0, 1 - 2 / (3 * rIsco)));
}

/** Prograde Boyer-Lindquist coordinate angular velocity Omega = dphi/dt = 1 / (r^(3/2) + a*). */
export function kerrBoyerLindquistOmega(rM: number, aStar: number): number {
    const a = clampSpin(aStar);
    const r = Math.max(kerrHorizonM(a) + 1e-4, rM);
    return 1 / (Math.pow(r, 1.5) + a);
}

/** Hawking temperature in Kelvin: T_H ≈ 6.169e-8 K / (M / M_sun). */
export function hawkingTemperatureK(massSolar: number): number {
    const m = Math.max(1e-12, Number.isFinite(massSolar) ? massSolar : 10);
    return 6.169e-8 / m;
}

/** Apparent Schwarzschild shadow diameter in units of r_s: 3*sqrt(3) ≈ 5.196 r_s. */
export function shadowDiameterRs(): number {
    return 3 * Math.sqrt(3);
}

/* ------------------------------------------------------------------------------------------
 * Leading-order circular inspiral (Peters 1964), scene units G = c = M = 1 (M = m₁ + m₂).
 * Valid only well outside merger; the Resonance scene stops at r = 6.
 * ---------------------------------------------------------------------------------------- */

/** Symmetric mass ratio η = m₁m₂/M² = q/(1+q)² for q = m₂/m₁. */
export function etaFromQ(q: number): number {
    const x = Number.isFinite(q) && q > 0 ? q : 1;
    return x / ((1 + x) * (1 + x));
}

/** Peters circular-orbit separation decay dr/dt = −(64/5) η / r³ (units of M). */
export function petersCircularDrDtM(rM: number, eta: number): number {
    const r = Math.max(1e-6, rM);
    return ((-64 / 5) * eta) / (r * r * r);
}

/** Separation r(t) = (r₀⁴ − (256/5) η t)^{1/4}; returns 0 at or after coalescence. */
export function inspiralSeparationM(r0: number, eta: number, tM: number): number {
    const r4 = r0 * r0 * r0 * r0 - (256 / 5) * eta * Math.max(0, tM);
    return r4 > 0 ? Math.sqrt(Math.sqrt(r4)) : 0;
}

/** Accumulated orbital phase φ(r) − φ₀ = (r₀^{5/2} − r^{5/2}) / (32η) from r₀ down to r. */
export function inspiralPhase(r0: number, rM: number, eta: number): number {
    return (Math.pow(r0, 2.5) - Math.pow(Math.max(0, rM), 2.5)) / (32 * eta);
}

/** Time to coalescence τ = 5r⁴ / (256η) (units of GM/c³). */
export function inspiralTimeToCoalescenceM(rM: number, eta: number): number {
    return (5 * rM * rM * rM * rM) / (256 * eta);
}

/** Kepler orbital angular frequency ω = r^{−3/2} (units of c³/GM). */
export function keplerOmegaM(rM: number): number {
    return Math.pow(Math.max(1e-6, rM), -1.5);
}

/**
 * Retarded orbital state seen at distance R at scene time t (since the inspiral started at r₀):
 * t_ret = t − R / v. Before the start (t_ret < 0) the binary is held at r₀ with constant ω₀.
 * Writes [r_ret, φ_ret − φ₀] into `out`. `waveSpeed` = 1 is light speed; the scene uses 1/4
 * (wavelength squeezed 4×). Mirrors the Resonance vertex shader exactly.
 */
export function gwRetardedState(R: number, tM: number, r0: number, eta: number, waveSpeed: number, out: Float64Array): void {
    const tr = tM - R / waveSpeed;
    if (tr < 0) {
        out[0] = r0;
        out[1] = keplerOmegaM(r0) * tr;
        return;
    }
    const r = Math.max(1e-6, inspiralSeparationM(r0, eta, tr));
    out[0] = r;
    out[1] = inspiralPhase(r0, r, eta);
}

const gwScratch = new Float64Array(2);

/**
 * In-plane plus strain h₊ = (2η / (max(R, R_min) r_ret)) cos 2(φ_ret − θ), with outgoing phase.
 * `phaseOffset` is the scene's φ₀. Same formula as the shader, before visual exaggeration.
 */
export function gwStrainPlus(
    theta: number,
    R: number,
    tM: number,
    r0: number,
    eta: number,
    waveSpeed: number,
    rMin: number,
    phaseOffset = 0,
): number {
    gwRetardedState(R, tM, r0, eta, waveSpeed, gwScratch);
    const amp = (2 * eta) / (Math.max(R, rMin) * gwScratch[0]);
    return amp * Math.cos(2 * (phaseOffset + gwScratch[1] - theta));
}
