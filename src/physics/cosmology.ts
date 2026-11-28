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

// ---------------------------------------------------------------------------
// Baryon acoustic oscillations: sound horizon at the baryon drag epoch
// ---------------------------------------------------------------------------

/** Photon density ω_γ = Ω_γ h² (T_CMB = 2.7255 K). */
export const OMEGA_GAMMA_H2 = 2.473e-5;
/** Planck 2018 VI r_d (Mpc); BAO shells are drawn at soundHorizonDragMpc(ω_m) / PLANCK_RD_MPC. */
export const PLANCK_RD_MPC = 147.09;
/** Metres per megaparsec. */
export const METRES_PER_MPC = 3.0857e22;

/**
 * Comoving sound horizon at the baryon drag epoch r_d in Mpc (Eisenstein & Hu 1998 eq. 6):
 * r_d = (2/(3k_eq))·√(6/R_eq)·ln[(√(1+R_d) + √(R_d+R_eq)) / (1+√R_eq)].
 * Densities are physical ω = Ω h² (not Ω). z_d is held fixed.
 */
export function soundHorizonDragMpc(
    omegaMIn: number,
    omegaB = 0.02237,
    nEff = 3.046,
    zDrag = 1059.94,
): number {
    const omegaM = Number.isFinite(omegaMIn) ? Math.max(0.01, Math.min(1, omegaMIn)) : 0.143;
    const omegaR = OMEGA_GAMMA_H2 * (1 + 0.2271 * nEff);
    const onePlusZeq = omegaM / omegaR;
    const kEq = Math.sqrt(2 * omegaM * onePlusZeq) / 2997.92; // Mpc⁻¹ (c/H₀ = 2997.92 h⁻¹ Mpc)
    const r0 = (3 * omegaB) / (4 * OMEGA_GAMMA_H2); // R(z) = r0 / (1 + z)
    const rEq = r0 / onePlusZeq;
    const rD = r0 / (1 + zDrag);
    const lg = Math.log((Math.sqrt(1 + rD) + Math.sqrt(rD + rEq)) / (1 + Math.sqrt(rEq)));
    return (2 / (3 * kEq)) * Math.sqrt(6 / rEq) * lg;
}

// ---------------------------------------------------------------------------
// Relativistic mass shell
// ---------------------------------------------------------------------------

/** Mass-shell energy E = √(p² + m²) in natural units (c = 1). */
export function massShellEnergy(p: number, m: number): number {
    return Math.hypot(p, m);
}

// ---------------------------------------------------------------------------
// Zel'dovich approximation x = q − D ∇_q φ on a periodic box
// ---------------------------------------------------------------------------

/** Deterministic 32-bit PRNG (mulberry32), floats in [0, 1). */
export function mulberry32(seed: number): () => number {
    let a = (Number.isFinite(seed) ? Math.trunc(seed) : 0) >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Periodic box side L = 2π, so integer wavevectors tile it exactly. */
export const ZEL_BOX = 2 * Math.PI;
/** Lattice resolution per axis (N³ particles). */
export const ZEL_GRID = 24;
const ZEL_MODES = 24;

/**
 * Seeded toy potential φ(q) = Σ Aₙ cos(kₙ·q + θₙ), integer kₙ with 1 ≤ |kₙ|² ≤ 9 (periodic in L = 2π).
 * Gaussian amplitudes with a |k|⁻³ envelope. A toy spectrum, not ΛCDM.
 */
export interface ZeldovichField {
    k: Float64Array; // 3 per mode
    amp: Float64Array;
    phase: Float64Array;
}

export function zeldovichField(seed: number): ZeldovichField {
    const rand = mulberry32(seed);
    const k = new Float64Array(ZEL_MODES * 3);
    const amp = new Float64Array(ZEL_MODES);
    const phase = new Float64Array(ZEL_MODES);
    for (let n = 0; n < ZEL_MODES; ) {
        const kx = Math.floor(rand() * 7) - 3;
        const ky = Math.floor(rand() * 7) - 3;
        const kz = Math.floor(rand() * 7) - 3;
        const k2 = kx * kx + ky * ky + kz * kz;
        if (k2 === 0 || k2 > 9) continue;
        k[n * 3] = kx;
        k[n * 3 + 1] = ky;
        k[n * 3 + 2] = kz;
        const gauss = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
        amp[n] = gauss * Math.pow(k2, -1.5);
        phase[n] = rand() * 2 * Math.PI;
        n++;
    }
    return { k, amp, phase };
}

/** Analytic displacement ψ(q) = −∇_q φ, written to out[o..o+2]. */
export function zeldovichDisplacement(
    f: ZeldovichField,
    qx: number,
    qy: number,
    qz: number,
    out: Float64Array,
    o = 0,
): void {
    let px = 0;
    let py = 0;
    let pz = 0;
    for (let n = 0; n < f.amp.length; n++) {
        const kx = f.k[n * 3];
        const ky = f.k[n * 3 + 1];
        const kz = f.k[n * 3 + 2];
        // −∇[A cos(k·q + θ)] = A k sin(k·q + θ)
        const s = f.amp[n] * Math.sin(kx * qx + ky * qy + kz * qz + f.phase[n]);
        px += s * kx;
        py += s * ky;
        pz += s * kz;
    }
    out[o] = px;
    out[o + 1] = py;
    out[o + 2] = pz;
}

/** Hessian ∂ᵢ∂ⱼφ at q packed as [xx, yy, zz, xy, xz, yz] into out[o..o+5]. */
export function zeldovichHessian(
    f: ZeldovichField,
    qx: number,
    qy: number,
    qz: number,
    out: Float64Array,
    o = 0,
): void {
    let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0;
    for (let n = 0; n < f.amp.length; n++) {
        const kx = f.k[n * 3];
        const ky = f.k[n * 3 + 1];
        const kz = f.k[n * 3 + 2];
        const c = -f.amp[n] * Math.cos(kx * qx + ky * qy + kz * qz + f.phase[n]);
        xx += c * kx * kx;
        yy += c * ky * ky;
        zz += c * kz * kz;
        xy += c * kx * ky;
        xz += c * kx * kz;
        yz += c * ky * kz;
    }
    out[o] = xx;
    out[o + 1] = yy;
    out[o + 2] = zz;
    out[o + 3] = xy;
    out[o + 4] = xz;
    out[o + 5] = yz;
}

/** Largest eigenvalue of a packed symmetric 3×3 matrix (closed-form trigonometric solution). */
export function symmetricMaxEigenvalue(h: Float64Array, o = 0): number {
    const a = h[o], b = h[o + 1], c = h[o + 2], d = h[o + 3], e = h[o + 4], f = h[o + 5];
    const p1 = d * d + e * e + f * f;
    const q = (a + b + c) / 3;
    if (p1 < 1e-300) return Math.max(a, b, c);
    const p = Math.sqrt(((a - q) ** 2 + (b - q) ** 2 + (c - q) ** 2 + 2 * p1) / 6);
    const A = (a - q) / p, B = (b - q) / p, C = (c - q) / p, Dd = d / p, E = e / p, F = f / p;
    const detB = A * (B * C - F * F) - Dd * (Dd * C - F * E) + E * (Dd * F - B * E);
    return q + 2 * p * Math.cos(Math.acos(Math.max(-1, Math.min(1, detB / 2))) / 3);
}

/** Jacobian det(∂x/∂q) = det(I − D·H) for a packed Hessian; ρ/ρ̄ = 1/|det| = Π 1/|1 − Dλᵢ|. */
export function zeldovichJacobianDet(h: Float64Array, D: number, o = 0): number {
    const a = 1 - D * h[o], b = 1 - D * h[o + 1], c = 1 - D * h[o + 2];
    const d = -D * h[o + 3], e = -D * h[o + 4], f = -D * h[o + 5];
    return a * (b * c - f * f) - d * (d * c - f * e) + e * (d * f - b * e);
}

/** Cell-centred Lagrangian coordinate of particle i on an n³ lattice in [0, L). */
export function zeldovichLatticeQ(i: number, n: number, axis: 0 | 1 | 2): number {
    const idx = axis === 0 ? i % n : axis === 1 ? Math.floor(i / n) % n : Math.floor(i / (n * n));
    return ((idx + 0.5) / n) * ZEL_BOX;
}

/** Packed Hessians (6 per particle) for the n³ lattice. Independent of D. */
export function zeldovichHessians(seed: number, n = ZEL_GRID): Float64Array {
    const f = zeldovichField(seed);
    const count = n * n * n;
    const out = new Float64Array(count * 6);
    for (let i = 0; i < count; i++) {
        zeldovichHessian(f, zeldovichLatticeQ(i, n, 0), zeldovichLatticeQ(i, n, 1), zeldovichLatticeQ(i, n, 2), out, i * 6);
    }
    return out;
}

/**
 * First shell-crossing growth factor D_sc = 1 / max_q λ_max(∂ᵢ∂ⱼφ) over the lattice:
 * the smallest D at which a factor (1 − Dλ) of the Jacobian reaches zero.
 */
export function zeldovichShellCrossingD(hessians: Float64Array): number {
    let lMax = 0;
    for (let o = 0; o < hessians.length; o += 6) lMax = Math.max(lMax, symmetricMaxEigenvalue(hessians, o));
    return lMax > 0 ? 1 / lMax : Number.POSITIVE_INFINITY;
}

/**
 * Eulerian positions x = q − D∇φ(q) for the n³ lattice, wrapped into the periodic box [0, L).
 * Writes 3 values per particle into `out`. Pure and deterministic in (D, seed).
 */
export function zeldovichPositions(D: number, seed: number, out: Float64Array, n = ZEL_GRID): Float64Array {
    const f = zeldovichField(seed);
    const growth = Number.isFinite(D) ? D : 0;
    const count = n * n * n;
    for (let i = 0; i < count; i++) {
        const o = i * 3;
        const qx = zeldovichLatticeQ(i, n, 0);
        const qy = zeldovichLatticeQ(i, n, 1);
        const qz = zeldovichLatticeQ(i, n, 2);
        if (growth === 0) {
            out[o] = qx;
            out[o + 1] = qy;
            out[o + 2] = qz;
            continue;
        }
        zeldovichDisplacement(f, qx, qy, qz, out, o);
        out[o] = wrapBox(qx + growth * out[o]);
        out[o + 1] = wrapBox(qy + growth * out[o + 1]);
        out[o + 2] = wrapBox(qz + growth * out[o + 2]);
    }
    return out;
}

function wrapBox(x: number): number {
    const r = x % ZEL_BOX;
    return r < 0 ? r + ZEL_BOX : r;
}
