const STORAGE_KEY = 'wave_audio_enabled';

/**
 * Persistent Web Audio synthesizer that survives SPA route transitions,
 * enabling smooth pitch glides across the 61-order scale ladder.
 */
export class WaveAudioEngine {
    private ctx: AudioContext | null = null;
    private osc: OscillatorNode | null = null;
    private filter: BiquadFilterNode | null = null;
    private gain: GainNode | null = null;
    private delayNode: DelayNode | null = null;
    private enabled: boolean;
    private readonly listeners = new Set<(enabled: boolean) => void>();

    constructor() {
        this.enabled = typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) === 'true';
    }

    isEnabled(): boolean {
        return this.enabled;
    }

    subscribe(cb: (enabled: boolean) => void): () => void {
        this.listeners.add(cb);
        return () => this.listeners.delete(cb);
    }

    toggle(): boolean {
        this.init();
        void this.ctx?.resume();
        this.enabled = !this.enabled;
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(STORAGE_KEY, this.enabled ? 'true' : 'false');
        }
        if (this.enabled) {
            this.setVolume(0.12, 0.1);
            this.ping(220, 0.9);
        } else {
            this.setVolume(0, 0.15);
        }
        this.listeners.forEach((cb) => cb(this.enabled));
        return this.enabled;
    }

    setFrequency(freq: number, glideSeconds = 0.25): void {
        if (!this.enabled || !this.ctx || !this.osc || !this.filter) return;
        if (this.ctx.state === 'suspended') void this.ctx.resume();
        const clamped = Math.max(40, Math.min(1800, freq));
        const now = this.ctx.currentTime;
        this.osc.frequency.setTargetAtTime(clamped, now, glideSeconds);
        this.filter.frequency.setTargetAtTime(clamped * 1.6, now, glideSeconds);
    }

    ping(freq = 330, duration = 0.65): void {
        if (!this.enabled || !this.ctx || !this.osc || !this.filter || !this.gain) return;
        if (this.ctx.state === 'suspended') void this.ctx.resume();
        const now = this.ctx.currentTime;
        const clamped = Math.max(40, Math.min(1800, freq));
        this.osc.frequency.setValueAtTime(clamped, now);
        this.filter.frequency.setValueAtTime(clamped * 2.0, now);
        this.gain.gain.cancelScheduledValues(now);
        this.gain.gain.setValueAtTime(0.001, now);
        this.gain.gain.exponentialRampToValueAtTime(0.11, now + 0.04);
        this.gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    }

    private setVolume(vol: number, time = 0.1): void {
        if (!this.ctx || !this.gain) return;
        this.gain.gain.setTargetAtTime(vol, this.ctx.currentTime, time);
    }

    private init(): void {
        if (this.ctx || typeof window === 'undefined') return;
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        osc.type = 'sine';

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(900, ctx.currentTime);
        filter.Q.setValueAtTime(1.0, ctx.currentTime);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, ctx.currentTime);

        const delay = ctx.createDelay(1.0);
        delay.delayTime.setValueAtTime(0.32, ctx.currentTime);
        const delayGain = ctx.createGain();
        delayGain.gain.setValueAtTime(0.35, ctx.currentTime);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        filter.connect(delay);
        delay.connect(delayGain);
        delayGain.connect(filter);

        osc.start();
        this.ctx = ctx;
        this.osc = osc;
        this.filter = filter;
        this.gain = gain;
        this.delayNode = delay;
        void this.delayNode;
    }
}
