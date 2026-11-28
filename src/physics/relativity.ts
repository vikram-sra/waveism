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
