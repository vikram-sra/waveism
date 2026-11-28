/** Frame time the controller steers toward (60 fps). */
const TARGET_FRAME_MS = 16.7;
/** Frames to wait after a DPR change before judging the new resolution. */
const COOLDOWN_FRAMES = 120;
/** Steady frames at vsync (~10 s at 60 Hz) before probing one step back up. */
const VSYNC_PROBE_FRAMES = 600;

export interface AdaptiveDprOptions {
    minDpr?: number;
    maxDpr?: number;
    slowThresholdMs?: number;
    fastThresholdMs?: number;
    downFrames?: number;
    upFrames?: number;
}

/**
 * Hysteretic frame-time controller that preserves full native DPR at rest
 * and steps down resolution smoothly under sustained mobile GPU pressure.
 */
export class AdaptiveDprController {
    private readonly minDpr: number;
    private readonly maxDpr: number;
    private readonly slowThresholdMs: number;
    private readonly fastThresholdMs: number;
    private readonly downFrames: number;
    private readonly upFrames: number;

    private nativeDpr: number;
    private currentDpr: number;
    private emaMs = 16.67;
    private slowStreak = 0;
    private fastStreak = 0;
    private cooldown = 0;
    /** Highest DPR still allowed: just below the lowest DPR that has been measured as too slow. */
    private ceilingDpr = Infinity;

    constructor(nativeDpr = 1, opts: AdaptiveDprOptions = {}) {
        this.minDpr = opts.minDpr ?? 1.0;
        this.maxDpr = opts.maxDpr ?? 2.5;
        this.slowThresholdMs = opts.slowThresholdMs ?? 24.0;
        this.fastThresholdMs = opts.fastThresholdMs ?? 14.0;
        this.downFrames = opts.downFrames ?? 18;
        this.upFrames = opts.upFrames ?? 180;

        this.nativeDpr = this.clampDpr(nativeDpr);
        this.currentDpr = this.nativeDpr;
    }

    private clampDpr(dpr: number): number {
        const finite = Number.isFinite(dpr) ? dpr : this.minDpr;
        return Math.max(this.minDpr, Math.min(this.maxDpr, finite));
    }

    setNativeDpr(dpr: number): number {
        this.nativeDpr = this.clampDpr(dpr);
        this.currentDpr = this.nativeDpr;
        this.emaMs = 16.67;
        this.slowStreak = 0;
        this.fastStreak = 0;
        this.cooldown = 0;
        this.ceilingDpr = Infinity;
        return this.currentDpr;
    }

    getCurrentDpr(): number {
        return this.currentDpr;
    }

    getEmaMs(): number {
        return this.emaMs;
    }

    /**
     * Every DPR change reallocates the full-screen WebGL backbuffer, which is itself a visible hitch,
     * so changes must be rare and decisive:
     * - Down: after a sustained slow streak, jump once to the DPR that should meet the 60 fps budget
     *   (cost scales with pixel count, i.e. DPR²), then wait a cooldown before judging again.
     * - Up: only after a long fast streak, in small steps, and never back up to a DPR that was
     *   already measured as too slow (no oscillation).
     */
    recordFrame(frameMs: number): number {
        if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) {
            return this.currentDpr;
        }

        this.emaMs = this.emaMs * 0.9 + frameMs * 0.1;
        if (this.cooldown > 0) {
            this.cooldown--;
            return this.currentDpr;
        }

        // A drop needs *sustained* slow frames: the raw frame and the average both over budget, every
        // frame of the streak. A brief hitch (e.g. a shader compiling on scene mount) never triggers it.
        const slowFrame = frameMs > this.slowThresholdMs && this.emaMs > this.slowThresholdMs;
        if (slowFrame) {
            this.slowStreak++;
            this.fastStreak = 0;
            if (this.slowStreak >= this.downFrames && this.currentDpr > this.minDpr) {
                this.ceilingDpr = Math.min(this.ceilingDpr, this.currentDpr - 0.25);
                const target = this.currentDpr * Math.sqrt(TARGET_FRAME_MS / this.emaMs);
                const next = Math.max(this.minDpr, Math.floor(Math.min(target, this.currentDpr - 0.125) * 8) / 8);
                this.currentDpr = next;
                this.slowStreak = 0;
                this.emaMs = TARGET_FRAME_MS;
                this.cooldown = COOLDOWN_FRAMES;
            }
            return this.currentDpr;
        }
        this.slowStreak = 0;

        const ceiling = Math.min(this.nativeDpr, this.ceilingDpr);
        const up = this.currentDpr + 0.25;
        const fast = this.emaMs < this.fastThresholdMs;
        // On a 60 Hz screen rAF deltas are pinned to vsync, so spare headroom is invisible. A long,
        // steady run at vsync earns one probe step up (the ceiling stops it repeating if it fails).
        const atVsync = !fast && this.emaMs < TARGET_FRAME_MS * 1.1;
        if (fast || atVsync) {
            this.fastStreak++;
            // Predict the frame time at the higher resolution (cost ∝ pixels ∝ DPR²) and only step up
            // with clear headroom, so a step up is never immediately undone by a step down
            const predictedOk = fast && this.emaMs * (up / this.currentDpr) ** 2 < TARGET_FRAME_MS * 0.8;
            const vsyncProbe = atVsync && this.fastStreak >= VSYNC_PROBE_FRAMES;
            if (this.fastStreak >= this.upFrames && up <= ceiling + 1e-9 && (predictedOk || vsyncProbe)) {
                this.currentDpr = Math.round(up * 8) / 8;
                this.fastStreak = 0;
                this.cooldown = COOLDOWN_FRAMES;
            }
        } else if (this.fastStreak > 0) {
            this.fastStreak--;
        }

        return this.currentDpr;
    }
}
