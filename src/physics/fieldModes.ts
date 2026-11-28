/**
 * Coherent-state expectation value of a free real Klein–Gordon field (ħ = c = 1).
 *
 * With φ̂ = ∫ d³k/(2π)³ (2ω_k)^(-1/2) (a_k e^{-ik·x} + a_k† e^{ik·x}) and a coherent state
 * a_k|α⟩ = α_k|α⟩, α_k = |α| e^{iθ_k}, a finite set of modes gives
 *
 *   ⟨φ⟩(r, t) = |α| Σₙ cₙ cos(kₙ·r − ωₙ t + θₙ),   cₙ = 2/√(2ωₙ),   ωₙ = √(|kₙ|² + μ²),
 *
 * an exact solution of (∂ₜ² − ∇² + μ²)φ = 0. Wavevectors lie in the render plane (x, z).
 * The GLSL in WaveTheoryScene reads these same frozen constants as uniforms.
 */

export const KG_MU = 0.6;
export const KG_MODE_COUNT = 8;

export interface KleinGordonMode {
    readonly kx: number;
    readonly kz: number;
    readonly omega: number;
    /** cₙ = 2/√(2ωₙ): the P&S 1/√(2ω_k) normalisation times the α + α* pair. */
    readonly c: number;
    readonly theta: number;
}

/** (kx, kz, θ) per mode; mode 0 is k = 0, so ω_min = μ. */
const RAW_MODES: ReadonlyArray<readonly [number, number, number]> = [
    [0.0, 0.0, 0.0],
    [0.42, 0.1, 0.7],
    [-0.18, 0.55, 1.9],
    [0.7, -0.38, 3.1],
    [-0.85, -0.2, 4.4],
    [0.3, 1.05, 5.2],
    [1.2, 0.55, 0.4],
    [-0.95, 1.1, 2.6],
];

export function kleinGordonOmega(kx: number, kz: number, mu = KG_MU): number {
    return Math.sqrt(kx * kx + kz * kz + mu * mu);
}

export const KG_MODES: ReadonlyArray<KleinGordonMode> = Object.freeze(
    RAW_MODES.map(([kx, kz, theta]) => {
        const omega = kleinGordonOmega(kx, kz);
        return Object.freeze({ kx, kz, omega, c: 2 / Math.sqrt(2 * omega), theta });
    }),
);

/** ⟨φ⟩(x, z, t) for coherent amplitude |α| = amp. Linear in amp. */
export function kleinGordonModeSum(x: number, z: number, t: number, amp: number): number {
    let s = 0;
    for (let n = 0; n < KG_MODES.length; n++) {
        const m = KG_MODES[n];
        s += m.c * Math.cos(m.kx * x + m.kz * z - m.omega * t + m.theta);
    }
    return amp * s;
}
