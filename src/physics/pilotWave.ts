/**
 * Analytic de Broglie–Bohm two-slit model, ħ = m = σ₀ = 1, free 1D evolution.
 *
 * Each slit emits a free Gaussian of initial width σ₀ centred at cⱼ (∓d/2), zero mean momentum:
 *   ψⱼ(x,t) = (2π)^(-1/4) (1+iτ)^(-1/2) exp(−(x−cⱼ)² / (4(1+iτ))),   τ = t/2.
 * Guidance law ẋ = (ħ/m) Im(∂ₓψ/ψ), with ψ = Σⱼ ψⱼ.
 * Closed forms: single-slit x(t) = c + (x₀−c)√(1+τ²); relative phase Δφ = τxd/(2(1+τ²));
 * fringe spacing Δx = 4π(1+τ²)/(τd).
 * Sign convention: a plane wave e^{ikx} has v = +k.
 */

export const PILOT_T_END = 24;
export const PILOT_STEPS = 1200;
export const PILOT_SAMPLE_EVERY = 10;
export const PILOT_TRAJECTORIES = 32;

const INV_SQRT_SQRT_2PI = Math.pow(2 * Math.PI, -0.25);

/** Two slits at ∓d/2. */
export function twoSlitCenters(d: number): number[] {
    return [-0.5 * d, 0.5 * d];
}

/** Writes [Re ψ, Im ψ, Re ∂ₓψ, Im ∂ₓψ] of ψ = Σⱼ ψⱼ (each ψⱼ unit-normalised) into out. */
export function pilotPsi(x: number, t: number, centers: readonly number[], out: Float64Array): Float64Array {
    const tau = 0.5 * t;
    const s = 1 + tau * tau;
    // (1+iτ)^(-1/2) = s^(-1/4) e^{-i atan(τ)/2}
    const pm = INV_SQRT_SQRT_2PI * Math.pow(s, -0.25);
    const pa = -0.5 * Math.atan(tau);
    let re = 0, im = 0, dre = 0, dim = 0;
    for (const c of centers) {
        const u = x - c;
        const mag = pm * Math.exp((-u * u) / (4 * s));
        const ph = pa + (tau * u * u) / (4 * s);
        const pr = mag * Math.cos(ph);
        const pi = mag * Math.sin(ph);
        // ∂ₓψⱼ = ψⱼ · g,  g = −u(1−iτ)/(2s)
        const gr = -u / (2 * s);
        const gi = (u * tau) / (2 * s);
        re += pr;
        im += pi;
        dre += pr * gr - pi * gi;
        dim += pr * gi + pi * gr;
    }
    out[0] = re;
    out[1] = im;
    out[2] = dre;
    out[3] = dim;
    return out;
}

/** ẋ = Im(ψ'/ψ) = Im(ψ* ψ')/|ψ|² from raw ψ, ψ'. Invariant under ψ → cψ. */
export function guidanceVelocity(re: number, im: number, dre: number, dim: number): number {
    return (re * dim - im * dre) / (re * re + im * im);
}

/** ⟨Σψⱼ|Σψₖ⟩ = Σⱼₖ exp(−(cⱼ−cₖ)²/8); time independent under free evolution. */
export function pilotNorm(centers: readonly number[]): number {
    let n = 0;
    for (const a of centers) for (const b of centers) n += Math.exp(-((a - b) * (a - b)) / 8);
    return n;
}

/** Normalised |ψ|². */
export function pilotDensity(x: number, t: number, centers: readonly number[], scratch = new Float64Array(4)): number {
    pilotPsi(x, t, centers, scratch);
    return (scratch[0] * scratch[0] + scratch[1] * scratch[1]) / pilotNorm(centers);
}

/** Closed-form two-slit ρ(x,t); the scene's vertex shader evaluates the same expression. */
export function twoSlitDensity(x: number, t: number, d: number): number {
    const tau = 0.5 * t;
    const s = 1 + tau * tau;
    const c = 0.5 * d;
    const a = Math.exp(-((x + c) * (x + c)) / (2 * s));
    const b = Math.exp(-((x - c) * (x - c)) / (2 * s));
    const cross = 2 * Math.exp(-(x * x + c * c) / (2 * s)) * Math.cos((tau * x * d) / (2 * s));
    return (a + b + cross) / (Math.sqrt(2 * Math.PI * s) * 2 * (1 + Math.exp(-(d * d) / 8)));
}

/**
 * Bohmian velocity evaluated in log space: wⱼ = exp(Lⱼ − max Re L) keeps the ratio finite
 * in the far tails where each ψⱼ underflows. The common (1+iτ)^(-1/2) prefactor cancels.
 */
export function pilotVelocity(x: number, t: number, centers: readonly number[]): number {
    const tau = 0.5 * t;
    const s = 1 + tau * tau;
    let m = -Infinity;
    for (const c of centers) {
        const reL = -((x - c) * (x - c)) / (4 * s);
        if (reL > m) m = reL;
    }
    let nr = 0, ni = 0, dr = 0, di = 0;
    for (const c of centers) {
        const u = x - c;
        const mag = Math.exp(-(u * u) / (4 * s) - m);
        const ph = (tau * u * u) / (4 * s);
        const wr = mag * Math.cos(ph);
        const wi = mag * Math.sin(ph);
        const gr = -u / (2 * s);
        const gi = (u * tau) / (2 * s);
        nr += wr * gr - wi * gi;
        ni += wr * gi + wi * gr;
        dr += wr;
        di += wi;
    }
    return (ni * dr - nr * di) / (dr * dr + di * di);
}

/** Closed-form single-slit trajectory x(t) = c + (x₀ − c)√(1+τ²). */
export function singleSlitTrajectory(x0: number, c: number, t: number): number {
    const tau = 0.5 * t;
    return c + (x0 - c) * Math.sqrt(1 + tau * tau);
}

/** Two-slit fringe spacing Δx = 4π(1+τ²)/(τd). */
export function fringeSpacing(t: number, d: number): number {
    const tau = 0.5 * t;
    return (4 * Math.PI * (1 + tau * tau)) / (tau * d);
}

export function rk4Step(x: number, t: number, h: number, centers: readonly number[]): number {
    const k1 = pilotVelocity(x, t, centers);
    const k2 = pilotVelocity(x + 0.5 * h * k1, t + 0.5 * h, centers);
    const k3 = pilotVelocity(x + 0.5 * h * k2, t + 0.5 * h, centers);
    const k4 = pilotVelocity(x + h * k3, t + h, centers);
    return x + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
}

export interface CdfTable {
    x0: number;
    dx: number;
    cdf: Float64Array;
}

/** Trapezoid CDF of |ψ(x,t)|² on a uniform grid covering ±12σₜ around the slits. */
export function pilotCdfTable(t: number, centers: readonly number[], cells = 4096): CdfTable {
    const sigma = Math.sqrt(1 + 0.25 * t * t);
    const x0 = Math.min(...centers) - 12 * sigma;
    const dx = (Math.max(...centers) + 12 * sigma - x0) / cells;
    const cdf = new Float64Array(cells + 1);
    const scratch = new Float64Array(4);
    let prev = pilotDensity(x0, t, centers, scratch);
    for (let i = 1; i <= cells; i++) {
        const cur = pilotDensity(x0 + i * dx, t, centers, scratch);
        cdf[i] = cdf[i - 1] + 0.5 * (prev + cur) * dx;
        prev = cur;
    }
    const total = cdf[cells];
    for (let i = 0; i <= cells; i++) cdf[i] /= total;
    return { x0, dx, cdf };
}

export function evalCdf(table: CdfTable, x: number): number {
    const f = (x - table.x0) / table.dx;
    const last = table.cdf.length - 1;
    if (f <= 0) return 0;
    if (f >= last) return 1;
    const i = Math.floor(f);
    return table.cdf[i] + (f - i) * (table.cdf[i + 1] - table.cdf[i]);
}

/** Deterministic seeds xᵢ = F⁻¹((i + ½)/n) of |ψ(x,t)|², ascending. No randomness. */
export function quantileSeeds(n: number, centers: readonly number[], t = 0): Float64Array {
    const table = pilotCdfTable(t, centers);
    const { x0, dx, cdf } = table;
    const out = new Float64Array(n);
    let j = 0;
    for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        while (j < cdf.length - 2 && cdf[j + 1] < u) j++;
        const span = cdf[j + 1] - cdf[j];
        out[i] = x0 + (j + (span > 0 ? (u - cdf[j]) / span : 0)) * dx;
    }
    return out;
}

/**
 * RK4 trajectories from t = 0 to tEnd. Returns samples laid out time-major:
 * out[k · n + i] is trajectory i at t = k · sampleEvery · tEnd/steps.
 */
export function integrateTrajectories(
    seeds: Float64Array,
    centers: readonly number[],
    tEnd = PILOT_T_END,
    steps = PILOT_STEPS,
    sampleEvery = PILOT_SAMPLE_EVERY,
): Float64Array {
    const n = seeds.length;
    const rows = Math.floor(steps / sampleEvery) + 1;
    const out = new Float64Array(rows * n);
    const h = tEnd / steps;
    for (let i = 0; i < n; i++) {
        let x = seeds[i];
        out[i] = x;
        for (let s = 1; s <= steps; s++) {
            x = rk4Step(x, (s - 1) * h, h, centers);
            if (s % sampleEvery === 0) out[(s / sampleEvery) * n + i] = x;
        }
    }
    return out;
}

/** Number of (row, neighbour) pairs whose order differs from the ascending seed order. */
export function countCrossings(samples: Float64Array, n: number): number {
    let crossings = 0;
    for (let r = 0; r + n <= samples.length; r += n) {
        for (let i = 0; i + 1 < n; i++) if (!(samples[r + i] < samples[r + i + 1])) crossings++;
    }
    return crossings;
}
