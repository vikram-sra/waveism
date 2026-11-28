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

    constructor(nativeDpr = 1, opts: AdaptiveDprOptions = {}) {
        this.minDpr = opts.minDpr ?? 1.0;
        this.maxDpr = opts.maxDpr ?? 2.5;
        this.slowThresholdMs = opts.slowThresholdMs ?? 24.0;
        this.fastThresholdMs = opts.fastThresholdMs ?? 14.0;
        this.downFrames = opts.downFrames ?? 18;
        this.upFrames = opts.upFrames ?? 45;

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
        return this.currentDpr;
    }

    getCurrentDpr(): number {
        return this.currentDpr;
    }

    getEmaMs(): number {
        return this.emaMs;
    }

    recordFrame(frameMs: number): number {
        if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) {
            return this.currentDpr;
        }

        this.emaMs = this.emaMs * 0.9 + frameMs * 0.1;

        if (this.emaMs > this.slowThresholdMs) {
            this.slowStreak++;
            this.fastStreak = 0;
            if (this.slowStreak >= this.downFrames && this.currentDpr > this.minDpr) {
                this.currentDpr = Math.max(this.minDpr, Math.round(this.currentDpr * 0.85 * 8) / 8);
                this.slowStreak = 0;
            }
        } else if (this.emaMs < this.fastThresholdMs) {
            this.fastStreak++;
            this.slowStreak = 0;
            if (this.fastStreak >= this.upFrames && this.currentDpr < this.nativeDpr) {
                this.currentDpr = Math.min(this.nativeDpr, Math.round((this.currentDpr + 0.125) * 8) / 8);
                this.fastStreak = 0;
            }
        } else {
            if (this.slowStreak > 0) this.slowStreak--;
            if (this.fastStreak > 0) this.fastStreak--;
        }

        return this.currentDpr;
    }
}
