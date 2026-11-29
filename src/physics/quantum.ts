/**
 * Pure TypeScript Quantum, Wave & Resonance Math Kernels (zero DOM/Three.js deps).
 */

export function fraunhoferIntensity(
    thetaRad: number,
    slitSepNm: number,
    slitWidthNm: number,
    wavelengthNm: number,
): number {
    const wl = Math.max(10, Number.isFinite(wavelengthNm) ? wavelengthNm : 500);
    const s = Math.sin(thetaRad);
    const delta = (Math.PI * slitSepNm * s) / wl;
    const beta = (Math.PI * slitWidthNm * s) / wl;
    const sinc = Math.abs(beta) < 1e-6 ? 1.0 : Math.sin(beta) / beta;
    const interference = Math.cos(delta);
    return interference * interference * sinc * sinc;
}

export function wkbTransmission(kappaPerNm: number, barrierWidthNm: number): number {
    const k = Math.max(0, kappaPerNm);
    const l = Math.max(0.5, barrierWidthNm);
    return Math.exp(-2 * k * l);
}

export function heisenbergDeltaX(deltaP: number): number {
    return 0.5 / Math.max(0.05, deltaP);
}

/**
 * Exact normalized 1D Schrödinger cat-state Wigner function:
 * psi(x) ~ exp(-(x-x0)^2 / 2) + exp(-(x+x0)^2 / 2)
 * Attains genuine negative interference fringes (W < 0) around p = odd * pi / (2*x0).
 */
export function wignerCatValue(x: number, p: number, x0: number, phase = 0): number {
    const sep = Math.max(0.1, x0);
    const norm = 1 / (Math.PI * (1 + Math.exp(-sep * sep)));
    const plus = 0.5 * Math.exp(-(x - sep) * (x - sep) - p * p);
    const minus = 0.5 * Math.exp(-(x + sep) * (x + sep) - p * p);
    const cross = Math.exp(-x * x - p * p) * Math.cos(2 * sep * p + phase);
    return norm * (plus + minus + cross);
}

function assocLaguerre(k: number, alpha: number, x: number): number {
    if (k <= 0) return 1;
    if (k === 1) return 1 + alpha - x;
    let l0 = 1;
    let l1 = 1 + alpha - x;
    for (let i = 2; i <= k; i++) {
        const l2 = ((2 * i - 1 + alpha - x) * l1 - (i - 1 + alpha) * l0) / i;
        l0 = l1;
        l1 = l2;
    }
    return l1;
}

function sphericalHarmonicReal(l: number, mAbs: number, cosTheta: number): number {
    const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
    if (l === 0) return 1;
    if (l === 1) return mAbs === 0 ? cosTheta : sinTheta;
    if (l === 2) {
        if (mAbs === 0) return 0.5 * (3 * cosTheta * cosTheta - 1);
        if (mAbs === 1) return cosTheta * sinTheta;
        return sinTheta * sinTheta;
    }
    // l === 3
    if (mAbs === 0) return 0.5 * (5 * cosTheta * cosTheta * cosTheta - 3 * cosTheta);
    if (mAbs === 1) return (5 * cosTheta * cosTheta - 1) * sinTheta;
    if (mAbs === 2) return cosTheta * sinTheta * sinTheta;
    return sinTheta * sinTheta * sinTheta;
}

export function sampleHydrogenOrbital(
    nIn: number,
    lIn: number,
    mIn: number,
    count = 6000,
): { positions: Float32Array; colors: Float32Array } {
    const n = Math.max(1, Math.min(4, Math.round(nIn)));
    const l = Math.max(0, Math.min(n - 1, Math.round(lIn)));
    const m = Math.max(-l, Math.min(l, Math.round(mIn)));
    const mAbs = Math.abs(m);

    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const rMax = n * n * 4.5 + 8;
    const scale = 3.2;
    let seed = (n * 73856093) ^ (l * 19349663) ^ ((m + 10) * 83492791);
    const rand = () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    // Estimate peak density for rejection sampling (radial × angular maxima)
    let maxRadial = 1e-6;
    for (let s = 1; s <= 120; s++) {
        const r = (s / 120) * rMax;
        const rho = (2 * r) / n;
        const R = Math.exp(-0.5 * rho) * Math.pow(rho, l) * assocLaguerre(n - l - 1, 2 * l + 1, rho);
        const rad = r * r * R * R;
        if (rad > maxRadial) maxRadial = rad;
    }
    let maxAngular = 1e-6;
    for (let s = 0; s <= 64; s++) {
        const c = -1 + (2 * s) / 64;
        const yVal = sphericalHarmonicReal(l, mAbs, c);
        if (yVal * yVal > maxAngular) maxAngular = yVal * yVal;
    }
    const maxPdf = Math.max(1e-12, maxRadial * maxAngular);

    let i = 0;
    let guard = 0;
    while (i < count && guard < count * 250) {
        guard++;
        const r = rand() * rMax;
        const cosT = rand() * 2 - 1;
        const phi = rand() * Math.PI * 2;
        const rho = (2 * r) / n;
        const R = Math.exp(-0.5 * rho) * Math.pow(rho, l) * assocLaguerre(n - l - 1, 2 * l + 1, rho);
        const Y = sphericalHarmonicReal(l, mAbs, cosT) * (m >= 0 ? Math.cos(mAbs * phi) : Math.sin(mAbs * phi));
        const pdf = (r * r * R * R * Y * Y) / maxPdf;

        if (rand() < pdf) {
            const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
            const idx = i * 3;
            positions[idx] = r * scale * sinT * Math.cos(phi);
            positions[idx + 1] = r * scale * cosT;
            positions[idx + 2] = r * scale * sinT * Math.sin(phi);

            const sign = R * Y >= 0 ? 1 : -1;
            if (sign > 0) {
                colors[idx] = 0.18;
                colors[idx + 1] = 0.85;
                colors[idx + 2] = 0.98;
            } else {
                colors[idx] = 0.96;
                colors[idx + 1] = 0.32;
                colors[idx + 2] = 0.78;
            }
            i++;
        }
    }

    return { positions, colors };
}

export function chladniAmplitude(x: number, y: number, m: number, n: number): number {
    return Math.cos(m * Math.PI * x) * Math.cos(n * Math.PI * y) - Math.cos(n * Math.PI * x) * Math.cos(m * Math.PI * y);
}

/**
 * Analytic gradient (∂A/∂x, ∂A/∂y) of the membrane Chladni amplitude on the unit square.
 * Writes into `out[0..1]` and returns A itself.
 */
export function chladniGradient(x: number, y: number, m: number, n: number, out: Float64Array): number {
    const mp = m * Math.PI;
    const np = n * Math.PI;
    const cmx = Math.cos(mp * x), smx = Math.sin(mp * x);
    const cnx = Math.cos(np * x), snx = Math.sin(np * x);
    const cmy = Math.cos(mp * y), smy = Math.sin(mp * y);
    const cny = Math.cos(np * y), sny = Math.sin(np * y);
    out[0] = -mp * smx * cny + np * snx * cmy;
    out[1] = -np * cmx * sny + mp * cnx * smy;
    return cmx * cny - cnx * cmy;
}

/** Upper bound G_max² = 2π²(m+n)² on |∇A|² for the membrane Chladni amplitude. */
export function chladniGradMaxSq(m: number, n: number): number {
    const s = Math.PI * (m + n);
    return 2 * s * s;
}

/** Grain mobility μ = 2.5 / G_max² (stable explicit gradient flow for dt < 0.4). */
export function chladniMobility(m: number, n: number): number {
    return 2.5 / chladniGradMaxSq(m, n);
}

const chladniScratch = new Float64Array(2);

/**
 * One explicit gradient-flow step dx/dt = −μ ∇(A²) = −2μA∇A for interleaved (x, y) grains
 * on the unit square, clamped to [lo, 1 − lo]. Recompute μ per mode (m, n).
 */
export function chladniGrainStep(uv: Float64Array, m: number, n: number, dt: number, lo = 0): void {
    const k = 2 * chladniMobility(m, n) * dt;
    const hi = 1 - lo;
    for (let i = 0; i < uv.length; i += 2) {
        const a = chladniGradient(uv[i], uv[i + 1], m, n, chladniScratch);
        const x = uv[i] - k * a * chladniScratch[0];
        const y = uv[i + 1] - k * a * chladniScratch[1];
        uv[i] = x < lo ? lo : x > hi ? hi : x;
        uv[i + 1] = y < lo ? lo : y > hi ? hi : y;
    }
}

/**
 * Bohm guidance velocity v = Im(∇ψ/ψ) (ħ/m = 1, display units) for a 2-D superposition of
 * outgoing waves ψ = Σ_j e^{ik r_j}/√r_j. |ψ|² is floored at nodes. Writes v into `out[0..1]`.
 */
export function bohmVelocity2D(
    x: number,
    y: number,
    k: number,
    srcX: ArrayLike<number>,
    srcY: ArrayLike<number>,
    out: Float64Array,
    floor = 1e-9,
): void {
    let re = 0, im = 0, gxr = 0, gxi = 0, gyr = 0, gyi = 0;
    for (let j = 0; j < srcX.length; j++) {
        const dx = x - srcX[j];
        const dy = y - srcY[j];
        const r = Math.max(1e-6, Math.hypot(dx, dy));
        const a = 1 / Math.sqrt(r);
        const c = Math.cos(k * r) * a;
        const s = Math.sin(k * r) * a;
        // ∂ψ/∂r = (ik − 1/(2r)) ψ_j
        const dRe = -0.5 / r * c - k * s;
        const dIm = -0.5 / r * s + k * c;
        re += c;
        im += s;
        gxr += dRe * dx / r; gxi += dIm * dx / r;
        gyr += dRe * dy / r; gyi += dIm * dy / r;
    }
    const rho = Math.max(floor, re * re + im * im);
    // Im(ψ* ∇ψ) / |ψ|²
    out[0] = (re * gxi - im * gxr) / rho;
    out[1] = (re * gyi - im * gyr) / rho;
}

/** Kuramoto order parameter R e^{iψ} = (1/N) Σ e^{iθ_j}. Writes [R, ψ] into `out` and returns R. */
export function kuramotoOrder(theta: ArrayLike<number>, out?: Float64Array): number {
    let c = 0, s = 0;
    for (let i = 0; i < theta.length; i++) {
        c += Math.cos(theta[i]);
        s += Math.sin(theta[i]);
    }
    const n = Math.max(1, theta.length);
    const r = Math.hypot(c, s) / n;
    if (out) {
        out[0] = r;
        out[1] = Math.atan2(s, c);
    }
    return r;
}

function kuramotoRhs(theta: Float64Array, omega: Float64Array, K: number, d: Float64Array, ord: Float64Array): void {
    kuramotoOrder(theta, ord);
    const kr = K * ord[0];
    const psi = ord[1];
    for (let i = 0; i < theta.length; i++) d[i] = omega[i] + kr * Math.sin(psi - theta[i]);
}

/** Reusable RK4 scratch for `kuramotoStep` (5 × N doubles). */
export function createKuramotoScratch(n: number): Float64Array {
    return new Float64Array(5 * n + 2);
}

/**
 * One RK4 step of the mean-field Kuramoto model θ̇_i = ω_i + K R sin(ψ − θ_i)
 * (≡ ω_i + (K/N) Σ_j sin(θ_j − θ_i)). Allocation-free when `scratch` is supplied. Returns R.
 */
export function kuramotoStep(
    theta: Float64Array,
    omega: Float64Array,
    K: number,
    dt: number,
    scratch: Float64Array = createKuramotoScratch(theta.length),
): number {
    const n = theta.length;
    const k1 = scratch.subarray(0, n);
    const k2 = scratch.subarray(n, 2 * n);
    const k3 = scratch.subarray(2 * n, 3 * n);
    const k4 = scratch.subarray(3 * n, 4 * n);
    const tmp = scratch.subarray(4 * n, 5 * n);
    const ord = scratch.subarray(5 * n, 5 * n + 2);
    if (!(dt > 0) || !Number.isFinite(K)) return kuramotoOrder(theta);
    kuramotoRhs(theta, omega, K, k1, ord);
    for (let i = 0; i < n; i++) tmp[i] = theta[i] + 0.5 * dt * k1[i];
    kuramotoRhs(tmp, omega, K, k2, ord);
    for (let i = 0; i < n; i++) tmp[i] = theta[i] + 0.5 * dt * k2[i];
    kuramotoRhs(tmp, omega, K, k3, ord);
    for (let i = 0; i < n; i++) tmp[i] = theta[i] + dt * k3[i];
    kuramotoRhs(tmp, omega, K, k4, ord);
    const twoPi = 2 * Math.PI;
    for (let i = 0; i < n; i++) {
        const t = theta[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
        theta[i] = t - twoPi * Math.floor(t / twoPi);
    }
    return kuramotoOrder(theta);
}

/**
 * Full-locking threshold K_L of the finite Kuramoto model for natural frequencies ω:
 * the smallest K admitting a phase-locked state, K_L = min_{u ≥ max|Δω|} u / R(u) with
 * R(u) = (1/N) Σ √(1 − (Δω_i/u)²) and Δω_i = ω_i − ⟨ω⟩ (⟨ω⟩ computed from the array).
 */
export function kuramotoLockingThreshold(omega: ArrayLike<number>): number {
    const n = omega.length;
    if (n < 2) return 0;
    let mean = 0;
    for (let i = 0; i < n; i++) mean += omega[i];
    mean /= n;
    let dMax = 0;
    for (let i = 0; i < n; i++) dMax = Math.max(dMax, Math.abs(omega[i] - mean));
    if (dMax === 0) return 0;
    const f = (u: number): number => {
        let r = 0;
        for (let i = 0; i < n; i++) {
            const x = (omega[i] - mean) / u;
            r += Math.sqrt(Math.max(0, 1 - x * x));
        }
        return u / (r / n);
    };
    // u/R(u) is unimodal on [dMax, ∞): golden-section search on a bracket
    let a = dMax, b = dMax * 4;
    const g = (Math.sqrt(5) - 1) / 2;
    let c = b - g * (b - a), d = a + g * (b - a);
    let fc = f(c), fd = f(d);
    for (let it = 0; it < 80; it++) {
        if (fc < fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = f(c); }
        else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = f(d); }
    }
    return Math.min(f(dMax), f(0.5 * (a + b)));
}

/** Peters-Mathews inspiral shrinkage dr/dt = -k / r^3. */
export function petersMathewsDrDt(r: number, chirpConstant = 85): number {
    const safeR = Math.max(1.2, r);
    return -chirpConstant / (safeR * safeR * safeR);
}

/** CIE-like spectral wavelength (380..750nm) to linear sRGB triple. */
export function wavelengthToRgb(nm: number): [number, number, number] {
    const w = Math.max(380, Math.min(750, nm));
    let r = 0, g = 0, b = 0;
    if (w < 440) { r = -(w - 440) / 60; b = 1; }
    else if (w < 490) { g = (w - 440) / 50; b = 1; }
    else if (w < 510) { g = 1; b = -(w - 510) / 20; }
    else if (w < 580) { r = (w - 510) / 70; g = 1; }
    else if (w < 645) { r = 1; g = -(w - 645) / 65; }
    else { r = 1; }
    return [r, g, b];
}
