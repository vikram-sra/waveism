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

    // Estimate peak density for rejection sampling
    let maxPdf = 1e-6;
    for (let s = 1; s <= 120; s++) {
        const r = (s / 120) * rMax;
        const rho = (2 * r) / n;
        const R = Math.exp(-0.5 * rho) * Math.pow(rho, l) * assocLaguerre(n - l - 1, 2 * l + 1, rho);
        const pdf = r * r * R * R;
        if (pdf > maxPdf) maxPdf = pdf;
    }

    let i = 0;
    let guard = 0;
    while (i < count && guard < count * 80) {
        guard++;
        const r = rand() * rMax;
        const cosT = rand() * 2 - 1;
        const phi = rand() * Math.PI * 2;
        const rho = (2 * r) / n;
        const R = Math.exp(-0.5 * rho) * Math.pow(rho, l) * assocLaguerre(n - l - 1, 2 * l + 1, rho);
        const Y = sphericalHarmonicReal(l, mAbs, cosT) * (m >= 0 ? Math.cos(mAbs * phi) : Math.sin(mAbs * phi));
        const pdf = (r * r * R * R * Y * Y) / maxPdf;

        if (rand() < Math.min(1, pdf * 1.4)) {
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
