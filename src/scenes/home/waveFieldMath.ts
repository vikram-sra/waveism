export const HOME_FIELD_HALF_HEIGHT = 4.5;

export interface GravityWaveState {
    targetX: number;
    targetY: number;
    centerX: number;
    centerY: number;
    velX: number;
    velY: number;
    phase: number;
    motionEnergy: number;
    pendingImpulse: number;
}

export interface WaveFieldSample {
    h: number;
    gx: number;
    gy: number;
}

export function createGravityWaveState(): GravityWaveState {
    return {
        targetX: 0,
        targetY: 0,
        centerX: 0,
        centerY: 0,
        velX: 0,
        velY: 0,
        phase: 0,
        motionEnergy: 0,
        pendingImpulse: 0,
    };
}

/**
 * Slow-motion gravitational anomaly tracker in the fabric of space:
 * At rest, motionEnergy decays smoothly to 0 (pure undisturbed deep space).
 * Moving the pointer pulls the gravitational epicenter in slow-motion and
 * triggers spacetime fabric distortion + nav-signal propagation.
 */
export function stepGravityWaveState(state: GravityWaveState, rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0, Number.isFinite(rawDt) ? rawDt : 1 / 60));
    if (dt <= 0) return;

    const pullRate = 1.15; // Slow-motion heavy gravitational lag
    const alpha = 1 - Math.exp(-pullRate * dt);
    const dx = state.targetX - state.centerX;
    const dy = state.targetY - state.centerY;

    const instVx = dx * pullRate;
    const instVy = dy * pullRate;
    const velSmooth = 1 - Math.exp(-3.2 * dt);
    state.velX += (instVx - state.velX) * velSmooth;
    state.velY += (instVy - state.velY) * velSmooth;

    state.centerX += dx * alpha;
    state.centerY += dy * alpha;

    const speed = Math.hypot(state.velX, state.velY);
    const targetEnergy = Math.min(1.0, speed * 0.36 + state.pendingImpulse);
    state.pendingImpulse *= Math.exp(-2.2 * dt);

    // Smooth slow-mo rise on movement, lingering gravitational fade back to vacuum
    const energyRate = targetEnergy > state.motionEnergy ? 2.1 : 0.58;
    state.motionEnergy += (targetEnergy - state.motionEnergy) * (1 - Math.exp(-energyRate * dt));

    // Slow-motion gravitational signal wavefront propagation
    state.phase += (0.18 + state.motionEnergy * 1.05) * dt;
}

/**
 * Evaluates gravitational metric depression & slow-mo nav signal waves around uCenter.
 * Returns 0 in undisturbed deep space (motionEnergy == 0).
 */
export function evalHomeWaveHeight(px: number, py: number, freqScale: number, state: GravityWaveState): number {
    if (state.motionEnergy <= 1e-4) return 0;

    const rawDx = px - state.centerX;
    const rawDy = py - state.centerY;
    const rawD = Math.hypot(rawDx, rawDy);

    const lag = Math.tanh(rawD * 0.18) * 0.85;
    const retX = state.centerX - state.velX * lag;
    const retY = state.centerY - state.velY * lag;
    const d = Math.hypot(px - retX, py - retY);

    const signalRing = (Math.sin(d * 2.2 * freqScale - state.phase * 1.6) * 0.5 + 0.5) * Math.exp(-d * 0.28);
    const gravityWell = -Math.exp(-rawD * 0.65) * 0.55;

    return (signalRing * 0.45 + gravityWell) * state.motionEnergy;
}

export function sampleHomeWaveField(
    ndcX: number,
    ndcY: number,
    aspect: number,
    freqScale: number,
    state: GravityWaveState,
): WaveFieldSample {
    const safeAspect = Math.max(0.4, Number.isFinite(aspect) ? aspect : 1.6);
    const px = ndcX * safeAspect * HOME_FIELD_HALF_HEIGHT;
    const py = ndcY * HOME_FIELD_HALF_HEIGHT;
    const eps = 0.14;

    const h = evalHomeWaveHeight(px, py, freqScale, state);
    const hx = evalHomeWaveHeight(px + eps, py, freqScale, state);
    const hy = evalHomeWaveHeight(px, py + eps, freqScale, state);

    return {
        h,
        gx: (hx - h) / eps,
        gy: (hy - h) / eps,
    };
}
