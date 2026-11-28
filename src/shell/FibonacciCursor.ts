export const PHI = (1 + Math.sqrt(5)) / 2;
export const GOLDEN_GROWTH_B = (2 * Math.log(PHI)) / Math.PI;

const BASE_CURSOR_PX = 38;
const SILENCE_DELAY_SEC = 1.6;
const DOLLY_DURATION_SEC = 22.0;
const SPIN_PERIOD_SEC = 7.5;
/** Touch mode: pause after a finger lifts before the spiral glides home, and the glide rate (1/s). */
const GLIDE_DELAY_SEC = 0.25;
const GLIDE_RATE = 6;
const ENDLESS_SPIRAL_MAX_THETA = Math.PI * 14.8; // 7.4 turns: 0.0008 -> 1230.7 base units
const ENDLESS_SPIRAL_R0 = 0.0008;
const ENDLESS_SPIRAL_SAMPLES = 720;

export interface CursorDollyState {
    dollyProgress: number;
    scale: number;
    ndcX: number;
    ndcY: number;
}

export interface SpiralBasis3D {
    ux: number;
    uy: number;
    uz: number;
    vx: number;
    vy: number;
    vz: number;
    nx: number;
    ny: number;
    nz: number;
    tiltRad: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

/**
 * Samples an exact logarithmic golden spiral r(theta) = r0 * exp(b * theta)
 * where every quarter turn (pi/2) scales radius by phi ≈ 1.618.
 */
export function buildFibonacciSpiralPath(
    cx = 22,
    cy = 22,
    r0 = 0.85,
    maxTheta = Math.PI * 3.1,
    samples = 96,
    phaseOffset = 0,
): string {
    const steps = Math.max(8, Math.round(samples));
    const parts: string[] = [];

    for (let i = 0; i <= steps; i++) {
        const theta = (i / steps) * maxTheta;
        const r = r0 * Math.exp(GOLDEN_GROWTH_B * theta);
        const angle = theta + phaseOffset;
        const x = (cx + r * Math.cos(angle)).toFixed(3);
        const y = (cy + r * Math.sin(angle)).toFixed(3);
        parts.push(i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`);
    }

    return parts.join(' ');
}

/**
 * Normalized [0..1] silence dolly-in progress on the Home page:
 * 0 while active / off-Home / audio playing; smoothly eases from 0 -> 1
 * over 22 seconds after 1.6s of total silence, arriving at exact 1.0.
 */
export function computeSilenceDollyProgress(idleSeconds: number, isHome: boolean, isSilent: boolean): number {
    if (!isHome || !isSilent || !Number.isFinite(idleSeconds) || idleSeconds <= SILENCE_DELAY_SEC) {
        return 0;
    }
    const u = Math.max(0, Math.min(1, (idleSeconds - SILENCE_DELAY_SEC) / DOLLY_DURATION_SEC));
    return u * u * (3 - 2 * u);
}

/**
 * Target scale factor corresponding to computeSilenceDollyProgress, reaching
 * fullScreenScale when progress hits 1.0.
 */
export function computeSilenceDollyTarget(
    idleSeconds: number,
    isHome: boolean,
    isSilent: boolean,
    fullScreenScale = 48,
): number {
    const p = computeSilenceDollyProgress(idleSeconds, isHome, isSilent);
    return 1 + (Math.max(1, fullScreenScale) - 1) * p;
}

/**
 * Computes the spiral's 3D Z-depth from the camera as it emerges from deep inside the screen
 * toward the viewer: starts at `focalPx * maxScale` (deep space) and glides exponentially
 * forward to `focalPx * 0.92` (coming right out of the screen).
 */
export function computeSpiralDepthZ(dollyProgress: number, focalPx: number, maxScale: number): number {
    const p = Math.max(0, Math.min(1, dollyProgress));
    const depthDeep = focalPx * Math.max(1, maxScale);
    const depthNear = focalPx * 0.92;
    return depthDeep * Math.pow(depthNear / depthDeep, p);
}

/**
 * Orthonormal 3D basis (u, v, n) for the single Fibonacci spiral:
 * - At dollyProgress = 0: flat in 2D screen plane (tiltRad = 0, uz = vz = 0, n = (0,0,1)).
 * - As dollyProgress -> 1: smoothly wakes into full 360-degree 3D gyroscopic precession,
 *   pitch, yaw, and roll while bounding max tilt <= 49 deg so the 3D perspective
 *   horizon always stays outside all 4 corners of the viewport (zero ends visible).
 */
export function compute3dSpiralBasis(
    dollyProgress: number,
    silenceTimeSec: number,
    spinAngle: number,
): SpiralBasis3D {
    const d3 = smoothstep(0.05, 0.72, dollyProgress);
    if (d3 <= 1e-5) {
        const c = Math.cos(spinAngle);
        const s = Math.sin(spinAngle);
        return { ux: c, uy: s, uz: 0, vx: -s, vy: c, vz: 0, nx: 0, ny: 0, nz: 1, tiltRad: 0 };
    }

    const maxTilt = 0.86; // ~49 deg -> perspective horizon stays cleanly past all 4 corners
    const nutation = 0.72 + 0.28 * Math.sin(silenceTimeSec * 0.27 + 0.6);
    const tilt = d3 * maxTilt * nutation;
    const precessAzimuth = silenceTimeSec * 0.34 + 0.35 * Math.sin(silenceTimeSec * 0.17);
    const bankRoll = spinAngle + d3 * Math.sin(silenceTimeSec * 0.21) * 0.55;

    const cs = Math.cos(bankRoll);
    const ss = Math.sin(bankRoll);

    const ca = Math.cos(precessAzimuth);
    const sa = Math.sin(precessAzimuth);
    const kx = -sa;
    const ky = ca;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    const oneMinusCt = 1 - ct;

    const rotVec = (x: number, y: number): [number, number, number] => {
        const kDotV = kx * x + ky * y;
        const rx = x * ct + kx * kDotV * oneMinusCt;
        const ry = y * ct + ky * kDotV * oneMinusCt;
        const rz = (kx * y - ky * x) * st;
        return [rx, ry, rz];
    };

    const [ux, uy, uz] = rotVec(cs, ss);
    const [vx, vy, vz] = rotVec(-ss, cs);
    // Normal n = u x v (points out of the screen along +Z when flat)
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;

    return { ux, uy, uz, vx, vy, vz, nx, ny, nz, tiltRad: tilt };
}

/**
 * Projects a local 3D spiral point (lx, ly, lz) rotated by SpiralBasis3D onto viewport pixels
 * at camera-to-origin distance `spiralDepth`.
 */
export function projectSpiralPoint3D(
    lx: number,
    ly: number,
    basis: SpiralBasis3D,
    cx: number,
    cy: number,
    focalPx: number,
    spiralDepth: number,
    lz = 0,
): { sx: number; sy: number; depth: number } {
    const wx = lx * basis.ux + ly * basis.vx + lz * basis.nx;
    const wy = lx * basis.uy + ly * basis.vy + lz * basis.ny;
    const wz = lx * basis.uz + ly * basis.vz + lz * basis.nz;
    const depth = Math.max(focalPx * 0.08, spiralDepth - wz);
    const k = focalPx / depth;
    return {
        sx: cx + wx * k,
        sy: cy + wy * k,
        depth,
    };
}

interface PrecomputedSpiralArm {
    xs: Float32Array;
    ys: Float32Array;
    rs: Float32Array;
}

function createEndlessArm(): PrecomputedSpiralArm {
    const len = ENDLESS_SPIRAL_SAMPLES + 2;
    const xs = new Float32Array(len);
    const ys = new Float32Array(len);
    const rs = new Float32Array(len);
    xs[0] = 0;
    ys[0] = 0;
    rs[0] = 0;
    for (let i = 0; i <= ENDLESS_SPIRAL_SAMPLES; i++) {
        const theta = (i / ENDLESS_SPIRAL_SAMPLES) * ENDLESS_SPIRAL_MAX_THETA;
        const r = ENDLESS_SPIRAL_R0 * Math.exp(GOLDEN_GROWTH_B * theta);
        xs[i + 1] = r * Math.cos(theta);
        ys[i + 1] = r * Math.sin(theta);
        rs[i + 1] = r;
    }
    return { xs, ys, rs };
}

/**
 * Single spinning Fibonacci spiral pointer:
 * - Zero JS overhead during normal pointer use (single-arm 38x38 GPU SVG rotor).
 * - In total silence on Home, hands off at exact phase to a deep-space 3D canvas layered
 *   BEHIND the floating planets: the single endless spiral emerges forward out of the screen
 *   along Z (with subtle conical Z-lift so outer coils curve toward the viewer while the core
 *   sits deep inside), rotating 360° in 3D with zero inner or outer ends visible.
 */
export class FibonacciCursor {
    private el: HTMLDivElement | null = null;
    private rotorEl: HTMLDivElement | null = null;
    private canvasEl: HTMLCanvasElement | null = null;
    private ctx2d: CanvasRenderingContext2D | null = null;
    private readonly singleArmData = createEndlessArm();
    private readonly cleanups: Array<() => void> = [];

    private isHome = false;
    private visible = false;
    private reducedMotion = false;
    private canvasActive = false;
    private canvasW = 0;
    private canvasH = 0;
    private canvasDpr = 1;
    private lastActivityMs = 0;
    private lastTickMs = 0;
    private silenceElapsedSec = 0;
    private spinAngle = 0;
    private currentProgress = 0;
    private rawX = 640;
    private rawY = 360;
    private ndcX = 0;
    private ndcY = 0;
    private dollyRafId = 0;
    private silenceWatchTimer = 0;

    /** Touch screens: the spiral is a resting body in the atlas instead of a mouse pointer. */
    private touchMode = false;
    private touching = false;
    private releasedAtMs = -Infinity;
    private restProvider: (() => { x: number; y: number; scale: number } | null) | null = null;
    private restRafId = 0;
    private bodyScale = 1;

    constructor(
        private readonly isSilentCheck: () => boolean = () => true,
        /** Static rendering for deterministic snapshots: no silence dolly, no easing. */
        private readonly frozen = false,
    ) {}

    isTouchMode(): boolean {
        return this.touchMode;
    }

    /**
     * Where the spiral rests as a body of the home atlas (projected screen point + perspective
     * scale). Touch mode only; pass null when leaving Home.
     */
    setRestProvider(provider: (() => { x: number; y: number; scale: number } | null) | null): void {
        this.restProvider = provider;
        if (this.touchMode) this.syncToRest(0);
    }

    getDollyState(): CursorDollyState {
        const vw = typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight || 720 : 720;
        const maxScale = Math.max(46, Math.hypot(vw, vh) / 28);
        const centerPull = Math.pow(this.currentProgress, 0.82);

        return {
            dollyProgress: this.currentProgress,
            scale: 1 + (maxScale - 1) * this.currentProgress,
            ndcX: this.ndcX * (1 - centerPull),
            ndcY: this.ndcY * (1 - centerPull),
        };
    }

    setHomeRoute(isHome: boolean): void {
        this.isHome = isHome;
        this.lastActivityMs = typeof performance !== 'undefined' ? performance.now() : 0;
        if (this.touchMode) {
            // On touch screens the spiral only exists as a body of the home atlas
            this.visible = isHome;
            this.el?.classList.toggle('is-visible', isHome);
            if (isHome) this.syncToRest(0);
        }
        this.ensureDollyLoop();
    }

    /** Place the pointer element at a screen point with a perspective scale. */
    private placeElement(x: number, y: number): void {
        if (!this.el) return;
        this.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        const svg = this.el.querySelector<SVGElement>('.fib-cursor-svg');
        if (svg) svg.style.scale = this.bodyScale.toFixed(3);
        if (this.touchMode) this.el.style.setProperty('--fib-body', `${(BASE_CURSOR_PX * this.bodyScale).toFixed(1)}px`);
    }

    private setRaw(x: number, y: number): void {
        this.rawX = x;
        this.rawY = y;
        const vw = Math.max(1, window.innerWidth);
        const vh = Math.max(1, window.innerHeight);
        this.ndcX = (x / vw) * 2 - 1;
        this.ndcY = -(y / vh) * 2 + 1;
    }

    /**
     * Touch mode: keep the resting spiral on its place in the atlas. Called every frame by the home
     * atlas's own loop (so it stops whenever the atlas is paused, hidden or settled) and by the
     * short glide that runs after a finger lifts. Frame-rate independent; snaps under reduced motion.
     */
    syncToRest(dt: number): void {
        if (!this.touchMode || !this.isHome || !this.el) return;
        const rest = this.restProvider?.();
        if (!rest) return;
        this.bodyScale = 1.45 * rest.scale;
        // Current resting place, for tests and debugging
        this.el.dataset.restX = rest.x.toFixed(1);
        this.el.dataset.restY = rest.y.toFixed(1);
        if (!this.touching && !this.canvasActive) {
            const sinceRelease = (performance.now() - this.releasedAtMs) * 0.001;
            if (sinceRelease >= GLIDE_DELAY_SEC) {
                const k = this.frozen || this.reducedMotion ? 1 : 1 - Math.exp(-GLIDE_RATE * Math.max(0, dt));
                this.setRaw(this.rawX + (rest.x - this.rawX) * k, this.rawY + (rest.y - this.rawY) * k);
            }
        }
        if (!this.canvasActive) this.placeElement(this.rawX, this.rawY);
    }

    /** Short-lived loop after a release, until the spiral is back on its rest point. */
    private ensureRestLoop(): void {
        if (!this.touchMode || this.restRafId !== 0 || typeof requestAnimationFrame === 'undefined') return;
        let last = performance.now();
        const tick = (now: number) => {
            this.restRafId = 0;
            if (!this.touchMode || !this.isHome || document.hidden) return;
            // Real elapsed time (not a 1/20 s clamp) keeps the glide on schedule on slow devices
            const dt = Math.min(0.25, Math.max(0, (now - last) * 0.001));
            last = now;
            this.syncToRest(dt);
            const rest = this.restProvider?.();
            const away = rest ? Math.hypot(rest.x - this.rawX, rest.y - this.rawY) : 0;
            const waiting = (performance.now() - this.releasedAtMs) * 0.001 < GLIDE_DELAY_SEC;
            if (!this.frozen && !this.touching && (waiting || away > 0.5)) {
                this.restRafId = requestAnimationFrame(tick);
            }
        };
        this.restRafId = requestAnimationFrame(tick);
    }

    mount(): void {
        if (typeof window === 'undefined' || typeof document === 'undefined') return;
        const finePointer = window.matchMedia?.('(pointer: fine)').matches === true;
        // Phones and tablets get the spiral too, as a resting body of the home atlas
        this.touchMode = !finePointer;

        this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        this.lastActivityMs = performance.now();

        const el = document.createElement('div');
        el.className = 'fib-cursor is-visible';
        el.setAttribute('aria-hidden', 'true');

        // Exact same r0=0.0008 spiral in 1:1 CSS-pixel viewBox (-19..19) so SVG -> 3D canvas has 0° phase seam
        const cursorMaxTheta = Math.log(19 / ENDLESS_SPIRAL_R0) / GOLDEN_GROWTH_B;
        const singleSvgPath = `M 0 0 L ${buildFibonacciSpiralPath(0, 0, ENDLESS_SPIRAL_R0, cursorMaxTheta, 220, 0).slice(2)}`;

        el.innerHTML = `
            <div class="fib-cursor-rotor">
                <svg class="fib-cursor-svg" viewBox="-19 -19 38 38" width="${BASE_CURSOR_PX}" height="${BASE_CURSOR_PX}" fill="none">
                    <defs>
                        <radialGradient id="fib-ptr-fade">
                            <stop offset="58%" stop-color="white" stop-opacity="1" />
                            <stop offset="100%" stop-color="white" stop-opacity="0" />
                        </radialGradient>
                        <mask id="fib-ptr-mask">
                            <circle cx="0" cy="0" r="19" fill="url(#fib-ptr-fade)" />
                        </mask>
                    </defs>
                    <g mask="url(#fib-ptr-mask)">
                        <path class="fib-cursor-arm" d="${singleSvgPath}" />
                    </g>
                    <circle class="fib-cursor-dot" cx="0" cy="0" r="1.4" />
                </svg>
            </div>
        `;

        const canvas = document.createElement('canvas');
        canvas.className = 'fib-cursor-canvas';
        canvas.setAttribute('aria-hidden', 'true');

        this.setRaw((window.innerWidth || 1280) * 0.5, (window.innerHeight || 720) * 0.5);
        el.style.transform = `translate3d(${this.rawX.toFixed(1)}px, ${this.rawY.toFixed(1)}px, 0)`;
        this.visible = this.touchMode ? this.isHome : true;
        if (this.touchMode) {
            el.classList.add('is-body');
            el.classList.toggle('is-visible', this.isHome);
        }

        document.body.appendChild(el);
        document.body.appendChild(canvas);
        this.el = el;
        this.rotorEl = el.querySelector<HTMLDivElement>('.fib-cursor-rotor');
        this.canvasEl = canvas;
        this.ctx2d = canvas.getContext('2d');

        const markActivity = () => {
            this.lastActivityMs = performance.now();
            if (this.currentProgress > 0.0005) {
                this.ensureDollyLoop();
            }
        };

        const onMove = (e: PointerEvent) => {
            if (this.touchMode) {
                // The finger carries the spiral through the atlas while it is down
                if (!this.touching) return;
                markActivity();
                this.setRaw(e.clientX, e.clientY);
                if (!this.canvasActive) this.placeElement(e.clientX, e.clientY);
                return;
            }
            if (e.pointerType === 'touch') {
                this.visible = false;
                el.classList.remove('is-visible');
                document.documentElement.classList.remove('has-fib-cursor');
                return;
            }
            markActivity();
            this.visible = true;
            this.rawX = e.clientX;
            this.rawY = e.clientY;

            const vw = Math.max(1, window.innerWidth);
            const vh = Math.max(1, window.innerHeight);
            this.ndcX = (e.clientX / vw) * 2 - 1;
            this.ndcY = -(e.clientY / vh) * 2 + 1;

            document.documentElement.classList.add('has-fib-cursor');
            if (!this.canvasActive) {
                el.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
            }
            el.classList.add('is-visible');

            const target = e.target as Element | null;
            const interactive = Boolean(target?.closest?.('a, button, input, summary, [role="tab"]'));
            el.classList.toggle('is-interactive', interactive);
        };

        const onDown = (e: PointerEvent) => {
            if (this.touchMode) {
                markActivity();
                if (!this.isHome || this.frozen) return;
                // Only empty space picks the spiral up: a tap on a sphere or a control must stay visible
                const target = e.target as Element | null;
                if (target?.closest?.('a, button, input, summary, [role="tab"], [popover], .wave-node')) return;
                this.touching = true;
                this.setRaw(e.clientX, e.clientY);
                if (!this.canvasActive) this.placeElement(e.clientX, e.clientY);
                return;
            }
            if (e.pointerType === 'touch') return;
            markActivity();
            el.classList.add('is-pressing');
        };

        const onUp = () => {
            markActivity();
            if (this.touchMode && this.touching) {
                this.touching = false;
                this.releasedAtMs = performance.now();
                this.ensureRestLoop();
            }
            el.classList.remove('is-pressing');
        };

        const onHide = () => {
            if (this.touchMode) return;
            this.visible = false;
            el.classList.remove('is-visible', 'is-pressing', 'is-interactive');
        };

        window.addEventListener('pointermove', onMove, { passive: true });
        window.addEventListener('pointerdown', onDown, { passive: true });
        window.addEventListener('pointerup', onUp, { passive: true });
        window.addEventListener('pointercancel', onUp, { passive: true });
        window.addEventListener('wheel', markActivity, { passive: true });
        window.addEventListener('keydown', markActivity, { passive: true });
        window.addEventListener('blur', onHide);
        document.addEventListener('mouseleave', onHide);

        if (this.touchMode) this.syncToRest(0);

        this.silenceWatchTimer = window.setInterval(() => {
            if (this.frozen) return;
            if (this.reducedMotion || document.hidden || !this.visible || !this.isHome) return;
            const idleSec = (performance.now() - this.lastActivityMs) * 0.001;
            if (idleSec > SILENCE_DELAY_SEC && this.isSilentCheck()) {
                this.ensureDollyLoop();
            }
        }, 250);

        this.cleanups.push(
            () => window.removeEventListener('pointermove', onMove),
            () => window.removeEventListener('pointerdown', onDown),
            () => window.removeEventListener('pointerup', onUp),
            () => window.removeEventListener('pointercancel', onUp),
            () => window.removeEventListener('wheel', markActivity),
            () => window.removeEventListener('keydown', markActivity),
            () => window.removeEventListener('blur', onHide),
            () => document.removeEventListener('mouseleave', onHide),
            () => window.clearInterval(this.silenceWatchTimer),
        );
    }

    private syncAngleFromCssRotor(): void {
        if (!this.rotorEl || typeof window === 'undefined') return;
        const anim = this.rotorEl.getAnimations?.()[0];
        if (anim && typeof anim.currentTime === 'number' && Number.isFinite(anim.currentTime)) {
            this.spinAngle = ((anim.currentTime * 0.001) / SPIN_PERIOD_SEC) * Math.PI * 2;
            return;
        }
        const tf = window.getComputedStyle(this.rotorEl).transform;
        if (tf && tf !== 'none') {
            const match = tf.match(/matrix\(([^)]+)\)/);
            if (match) {
                const parts = match[1].split(',').map(Number);
                if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
                    this.spinAngle = Math.atan2(parts[1], parts[0]);
                }
            }
        }
    }

    private setCanvasMode(active: boolean): void {
        if (this.canvasActive === active || !this.el || !this.canvasEl || !this.rotorEl) return;
        this.canvasActive = active;
        if (active) {
            this.syncAngleFromCssRotor();
            this.silenceElapsedSec = 0;
            this.canvasEl.style.display = 'block';
            this.canvasEl.style.opacity = '0';
        } else {
            const twoPi = Math.PI * 2;
            const norm = ((this.spinAngle % twoPi) + twoPi) % twoPi;
            this.rotorEl.style.animationDelay = `${-((norm / twoPi) * SPIN_PERIOD_SEC).toFixed(3)}s`;
            this.rotorEl.style.opacity = '1';
            this.rotorEl.style.visibility = 'visible';
            this.canvasEl.style.display = 'none';
            this.canvasEl.style.opacity = '0';
            this.el.style.setProperty('--fib-disc', '1');
            this.el.style.transform = `translate3d(${this.rawX.toFixed(1)}px, ${this.rawY.toFixed(1)}px, 0)`;
        }
    }

    private ensureDollyLoop(): void {
        if (this.frozen || this.reducedMotion || this.dollyRafId !== 0 || typeof requestAnimationFrame === 'undefined') {
            return;
        }
        this.lastTickMs = performance.now();
        this.dollyRafId = requestAnimationFrame(this.tickDolly);
    }

    private drawSingleArm3D(
        ctx: CanvasRenderingContext2D,
        arm: PrecomputedSpiralArm,
        worldScale: number,
        coneLift: number,
        basis: SpiralBasis3D,
        cx: number,
        cy: number,
        focalPx: number,
        spiralDepth: number,
        cullRadiusPx: number,
        baseWidth: number,
    ): void {
        const xs = arm.xs;
        const ys = arm.ys;
        const rs = arm.rs;
        const total = xs.length;
        const bandLen = 110;
        const dNear = focalPx * 0.08;
        const rRef = focalPx * 0.25;

        for (let start = 0; start < total - 1; start += bandLen) {
            const end = Math.min(total - 1, start + bandLen);

            // Fast skip once inner start of band is already far past screen
            const projectedStartR = (rs[start] * worldScale * focalPx) / Math.max(dNear, spiralDepth);
            if (projectedStartR > cullRadiusPx * 2.6) break;

            const mid = (start + end) >> 1;
            const mlr = rs[mid] * worldScale;
            const mlz = coneLift > 0 ? coneLift * Math.log(1 + mlr / rRef) : 0;
            const mwz = (xs[mid] * basis.uz + ys[mid] * basis.vz) * worldScale + mlz * basis.nz;
            const midDepth = Math.max(dNear, spiralDepth - mwz);
            const perspBoost = Math.max(0.62, Math.min(1.85, spiralDepth / midDepth));

            ctx.beginPath();
            let hasPrev = false;
            let prevWx = 0;
            let prevWy = 0;
            let prevD = 0;

            for (let i = start; i <= end; i++) {
                const lx = xs[i] * worldScale;
                const ly = ys[i] * worldScale;
                const lr = rs[i] * worldScale;
                // Conical Z-emergence: core stays deep inside the screen while outer coils curve forward out of screen
                const lz = coneLift > 0 ? coneLift * Math.log(1 + lr / rRef) : 0;

                const wx = lx * basis.ux + ly * basis.vx + lz * basis.nx;
                const wy = lx * basis.uy + ly * basis.vy + lz * basis.ny;
                const wz = lx * basis.uz + ly * basis.vz + lz * basis.nz;
                const d = spiralDepth - wz;

                if (i === start) {
                    if (d >= dNear) {
                        const k = focalPx / d;
                        ctx.moveTo(cx + wx * k, cy + wy * k);
                        hasPrev = true;
                    }
                } else if (prevD >= dNear && d >= dNear) {
                    const k = focalPx / d;
                    if (!hasPrev) {
                        const kp = focalPx / prevD;
                        ctx.moveTo(cx + prevWx * kp, cy + prevWy * kp);
                        hasPrev = true;
                    }
                    ctx.lineTo(cx + wx * k, cy + wy * k);
                } else if (prevD >= dNear && d < dNear) {
                    const t = (prevD - dNear) / (prevD - d);
                    const cwx = prevWx + (wx - prevWx) * t;
                    const cwy = prevWy + (wy - prevWy) * t;
                    const k = focalPx / dNear;
                    ctx.lineTo(cx + cwx * k, cy + cwy * k);
                    hasPrev = false;
                } else if (prevD < dNear && d >= dNear) {
                    const t = (dNear - prevD) / (d - prevD);
                    const cwx = prevWx + (wx - prevWx) * t;
                    const cwy = prevWy + (wy - prevWy) * t;
                    const k = focalPx / dNear;
                    ctx.moveTo(cx + cwx * k, cy + cwy * k);
                    const k2 = focalPx / d;
                    ctx.lineTo(cx + wx * k2, cy + wy * k2);
                    hasPrev = true;
                }

                prevWx = wx;
                prevWy = wy;
                prevD = d;
            }

            ctx.strokeStyle = `rgba(0, 221, 255, ${(0.16 * Math.min(1.3, perspBoost)).toFixed(3)})`;
            ctx.lineWidth = baseWidth * 4.4 * perspBoost;
            ctx.stroke();

            ctx.strokeStyle = `rgba(56, 234, 255, ${Math.min(1, 0.78 + 0.22 * perspBoost).toFixed(3)})`;
            ctx.lineWidth = baseWidth * perspBoost;
            ctx.stroke();
        }
    }

    private readonly tickDolly = (now: number): void => {
        if (document.hidden || !this.el || !this.canvasEl || !this.ctx2d) {
            this.dollyRafId = 0;
            return;
        }

        const dt = Math.min(0.05, Math.max(0.004, (now - this.lastTickMs) * 0.001));
        this.lastTickMs = now;

        const idleSec = (now - this.lastActivityMs) * 0.001;
        const silentOnHome = this.visible && this.isHome && this.isSilentCheck();
        const targetProgress = silentOnHome ? computeSilenceDollyProgress(idleSec, true, true) : 0;

        const rate = targetProgress > this.currentProgress ? 1.8 : 5.8;
        this.currentProgress += (targetProgress - this.currentProgress) * (1 - Math.exp(-rate * dt));
        if (targetProgress === 1 && this.currentProgress > 0.998) this.currentProgress = 1;
        if (targetProgress === 0 && this.currentProgress < 0.0008) this.currentProgress = 0;

        if (this.currentProgress <= 0) {
            this.setCanvasMode(false);
            this.dollyRafId = 0;
            return;
        }

        this.setCanvasMode(true);
        this.spinAngle += dt * ((Math.PI * 2) / SPIN_PERIOD_SEC);
        if (silentOnHome && idleSec > SILENCE_DELAY_SEC) {
            this.silenceElapsedSec += dt;
        }

        const vw = Math.max(1, window.innerWidth || 1280);
        const vh = Math.max(1, window.innerHeight || 720);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (this.canvasW !== vw || this.canvasH !== vh || this.canvasDpr !== dpr) {
            this.canvasW = vw;
            this.canvasH = vh;
            this.canvasDpr = dpr;
            this.canvasEl.width = Math.round(vw * dpr);
            this.canvasEl.height = Math.round(vh * dpr);
        }

        const ctx = this.ctx2d;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, vw, vh);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const diag = Math.hypot(vw, vh);
        const maxScale = Math.max(46, diag / 28);
        const focalPx = diag * 0.95;

        // True 3D Z-emergence: spiral lives at full worldScale deep inside the screen and
        // glides forward along Z toward the camera so relative zoom feels like coming out of the screen.
        const spiralDepth = computeSpiralDepthZ(this.currentProgress, focalPx, maxScale);
        const coneLift = smoothstep(0.08, 0.85, this.currentProgress) * focalPx * 0.14;

        // Smooth C1 crossfade (zero velocity jump & zero visual pop between SVG pointer and 3D canvas)
        const handoff = smoothstep(0, 0.045, this.currentProgress);
        if (this.rotorEl) {
            this.rotorEl.style.opacity = (1 - handoff).toFixed(3);
            this.rotorEl.style.visibility = handoff >= 0.999 ? 'hidden' : 'visible';
        }
        this.canvasEl.style.opacity = handoff.toFixed(3);
        // The resting body's glass disc dissolves as the camera flies into the spiral
        this.el.style.setProperty('--fib-disc', (1 - handoff).toFixed(3));

        const centerPull = smoothstep(0, 0.82, this.currentProgress);
        const renderX = this.rawX + (vw * 0.5 - this.rawX) * centerPull;
        const renderY = this.rawY + (vh * 0.5 - this.rawY) * centerPull;
        if (handoff < 0.999) {
            this.el.style.transform = `translate3d(${renderX.toFixed(1)}px, ${renderY.toFixed(1)}px, 0)`;
        }

        const basis = compute3dSpiralBasis(this.currentProgress, this.silenceElapsedSec, this.spinAngle);

        // Soft circular horizon blooms smoothly from 19px (exact pointer radius) to >17,000px
        const fadeRadiusPx = 19 * this.bodyScale * Math.pow(900, smoothstep(0, 0.62, this.currentProgress));
        const cullRadiusPx = Math.max(fadeRadiusPx, diag * 6.5);
        const mainWidth = 1.45 + this.currentProgress * 0.7;

        this.drawSingleArm3D(
            ctx,
            this.singleArmData,
            maxScale,
            coneLift,
            basis,
            renderX,
            renderY,
            focalPx,
            spiralDepth,
            cullRadiusPx,
            mainWidth,
        );

        if (fadeRadiusPx < diag * 1.15) {
            ctx.save();
            ctx.globalCompositeOperation = 'destination-in';
            const grad = ctx.createRadialGradient(
                renderX,
                renderY,
                fadeRadiusPx * 0.58,
                renderX,
                renderY,
                fadeRadiusPx,
            );
            grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
            grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, vw, vh);
            ctx.restore();
        }

        // Pinpoint center dot fades smoothly away so the infinite spiral center has zero cap/end
        const dotAlpha = Math.max(0, 1 - this.currentProgress * 3.2);
        if (dotAlpha > 0.01) {
            ctx.beginPath();
            ctx.arc(renderX, renderY, 1.4, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(248, 250, 252, ${dotAlpha.toFixed(3)})`;
            ctx.fill();
        }

        const keepRunning = this.currentProgress > 0 || (silentOnHome && idleSec > SILENCE_DELAY_SEC);
        if (keepRunning) {
            this.dollyRafId = requestAnimationFrame(this.tickDolly);
        } else {
            this.setCanvasMode(false);
            this.dollyRafId = 0;
        }
    };

    dispose(): void {
        if (this.dollyRafId !== 0) {
            cancelAnimationFrame(this.dollyRafId);
            this.dollyRafId = 0;
        }
        if (this.restRafId !== 0) {
            cancelAnimationFrame(this.restRafId);
            this.restRafId = 0;
        }
        for (const fn of this.cleanups) fn();
        this.cleanups.length = 0;
        this.el?.remove();
        this.canvasEl?.remove();
        this.el = null;
        this.rotorEl = null;
        this.canvasEl = null;
        this.ctx2d = null;
        this.canvasActive = false;
        if (typeof document !== 'undefined') {
            document.documentElement.classList.remove('has-fib-cursor');
        }
    }
}
