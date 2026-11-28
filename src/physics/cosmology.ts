/**
 * Pure TypeScript Relativistic, Wormhole & Cosmology Math Kernels (zero DOM/Three.js deps).
 */

export function lorentzGamma(betaIn: number): number {
    const beta = Math.max(-0.995, Math.min(0.995, Number.isFinite(betaIn) ? betaIn : 0));
    return 1 / Math.sqrt(1 - beta * beta);
}

/** Flamm paraboloid embedding z(r) = +- 2 sqrt(b0 * (r - b0)). */
export function flammEmbeddingZ(r: number, b0: number, branch: 1 | -1 = 1): number {
    const throat = Math.max(0.5, b0);
    const radial = Math.max(throat, r);
    return branch * 2 * Math.sqrt(throat * (radial - throat));
}

/** Ellis drainhole / catenoid throat profile r(z) = a * cosh(z / a). */
export function ellisRadius(z: number, a: number): number {
    const throat = Math.max(0.5, a);
    return throat * Math.cosh(z / throat);
}

/**
 * Alcubierre warp drive York extrinsic curvature trace:
 * theta = v_s * (x_s / r_s) * df/dr_s.
 * Negative ahead of bubble (space contracts, x_s > 0 => df/dr < 0), positive behind.
 */
export function alcubierreYorkTheta(
    x: number,
    y: number,
    z: number,
    xs = 0,
    vWarp = 1.0,
    R = 4.0,
    sigma = 1.2,
): number {
    const dx = x - xs;
    const rs = Math.hypot(dx, y, z);
    if (rs < 1e-6) return 0;

    const tanhPlus = Math.tanh(sigma * (rs + R));
    const tanhMinus = Math.tanh(sigma * (rs - R));
    const denom = 2 * Math.tanh(sigma * R);
    const sech2Plus = 1 - tanhPlus * tanhPlus;
    const sech2Minus = 1 - tanhMinus * tanhMinus;
    const dfDr = (sigma * (sech2Plus - sech2Minus)) / Math.max(1e-6, denom);

    return vWarp * (dx / rs) * dfDr;
}

/**
 * Flat LambdaCDM Friedmann scale factor a(t) in Gyr using exact analytical
 * matter + cosmological constant solution:
 * a(t) = (Omega_m / Omega_L)^(1/3) * sinh^(2/3)(1.5 * sqrt(Omega_L) * H0 * t)
 * Normalized so a(13.8 Gyr) ≈ 1.0.
 */
export function friedmannScaleFactor(tGyr: number): number {
    const t = Math.max(0.01, Number.isFinite(tGyr) ? tGyr : 13.8);
    const omegaM = 0.315;
    const omegaL = 0.685;
    // H0 ≈ 0.0689 Gyr^-1 (67.4 km/s/Mpc)
    const h0Gyr = 0.0689;
    const tau = 1.5 * Math.sqrt(omegaL) * h0Gyr * t;
    const pre = Math.cbrt(omegaM / omegaL);
    return pre * Math.pow(Math.sinh(tau), 2 / 3);
}
