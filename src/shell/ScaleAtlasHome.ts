import * as THREE from 'three';
import type { WaveAudioEngine } from '../audio/WaveAudioEngine';
import type { RendererSingleton } from '../engine/RendererSingleton';
import { EPISTEMIC_META, MODULE_CATALOG, getEquationMathML } from '../ontology/catalog';
import type { WaveManifoldScene } from '../scenes/home/WaveManifoldScene';
import type { FibonacciCursor } from './FibonacciCursor';
import { Page1MotionSystem, type CameraBasis, type ScaleGuides, type ScaleInfo } from './motionSystem';
import { drawSphereTotem } from './sphereTotems';

export interface HomeShellHandlers {
    onOpenPortedModule: (moduleId: string) => void;
}

interface SphereDomEntry {
    id: string;
    title: string;
    accentHex: string;
    el: HTMLAnchorElement;
    ctx2d: CanvasRenderingContext2D | null;
    logicalSize: number;
}

function wireNativePopoverFallback(trigger: HTMLButtonElement, target: HTMLElement): () => void {
    const supportsInvoker = 'commandForElement' in HTMLButtonElement.prototype;
    const supportsPopover = Object.hasOwn(HTMLElement.prototype, 'popover');

    if (supportsInvoker && supportsPopover) {
        return () => {};
    }

    const onTriggerClick = () => {
        if (supportsPopover) {
            target.togglePopover();
        } else {
            const isOpen = target.classList.toggle(':popover-open');
            trigger.setAttribute('aria-expanded', String(isOpen));
        }
    };

    const onOutsideClick = (e: MouseEvent) => {
        if (!supportsPopover && target.classList.contains(':popover-open')) {
            if (!target.contains(e.target as Node) && !trigger.contains(e.target as Node)) {
                target.classList.remove(':popover-open');
                trigger.setAttribute('aria-expanded', 'false');
            }
        }
    };

    trigger.addEventListener('click', onTriggerClick);
    document.addEventListener('click', onOutsideClick);
    return () => {
        trigger.removeEventListener('click', onTriggerClick);
        document.removeEventListener('click', onOutsideClick);
    };
}

const SUPERSCRIPT: Record<string, string> = {
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻',
};

function formatPow10(exponent: number): string {
    const e = Math.round(exponent);
    return `10${String(e).replace(/[-0-9]/g, (c) => SUPERSCRIPT[c] ?? c)}`;
}

export function isScaleFree(scaleLabel: string): boolean {
    return !/^10/.test(scaleLabel.trim());
}

export function buildScaleInfo(): Map<string, ScaleInfo> {
    return new Map(
        MODULE_CATALOG.map((m) => [m.id, { scaleOrder: m.scaleOrder, scaleFree: isScaleFree(m.scaleLabel) }]),
    );
}

/** How long the intro title stays on screen before fading away. */
const HERO_VISIBLE_MS = 6000;

export class ScaleAtlasHome {
    private readonly layoutSeed = 20260;
    private readonly scaleInfo = buildScaleInfo();
    private readonly motion = new Page1MotionSystem();
    private readonly cleanups: Array<() => void> = [];
    private nodeCleanups: Array<() => void> = [];
    private spheres = new Map<string, SphereDomEntry>();

    private readonly camRight = new THREE.Vector3();
    private readonly camUp = new THREE.Vector3();
    private readonly camBack = new THREE.Vector3();

    private motionRafId = 0;
    private reducedMotion = false;
    private lastTickMs = 0;
    private localTime = 0;

    constructor(
        private readonly root: HTMLElement,
        private readonly renderer: RendererSingleton,
        private readonly audio: WaveAudioEngine,
        private readonly waveScene: WaveManifoldScene,
        private readonly handlers: HomeShellHandlers,
        private readonly cursor?: FibonacciCursor,
    ) {}

    mount(): void {
        this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

        this.root.innerHTML = `
            <header class="topbar topbar-home">
                <div class="brand-cluster">
                    <a href="/" class="brand-mark">WAVEISM</a>
                </div>
                <div class="topbar-actions">
                    <button
                        type="button"
                        class="hud-btn"
                        id="epistemic-key-btn"
                        commandfor="epistemic-key-popover"
                        command="toggle-popover"
                        aria-controls="epistemic-key-popover"
                    >Key</button>
                    <button type="button" class="hud-btn" id="home-audio-btn" aria-pressed="${this.audio.isEnabled()}">
                        ${this.audio.isEnabled() ? 'Audio On' : 'Audio'}
                    </button>
                    <button type="button" class="hud-btn" id="home-pause-btn" aria-pressed="${this.renderer.isPaused()}">
                        ${this.renderer.isPaused() ? 'Play' : 'Pause'}
                    </button>
                </div>
            </header>

            <div id="epistemic-key-popover" class="epistemic-popover" popover>
                <h2>Epistemic Separation Key</h2>
                <p class="epistemic-intro">
                    Sphere rim halos distinguish empirical physics from open conjectures and Waveism metaphors.
                </p>
                <div class="epistemic-tier-list">
                    ${Object.values(EPISTEMIC_META)
                        .map(
                            (meta) => `
                        <div class="epistemic-tier-item">
                            <span class="tier-badge tier-${meta.tier}">${meta.badge}</span>
                            <p>${meta.description}</p>
                        </div>`,
                        )
                        .join('')}
                </div>
                <button
                    type="button"
                    class="hud-btn"
                    commandfor="epistemic-key-popover"
                    command="hide-popover"
                >Close</button>
            </div>

            <section class="home-hero" id="home-hero" aria-labelledby="home-heading">
                <p class="home-hero-kicker">Interactive physics atlas</p>
                <h1 id="home-heading" class="home-hero-title" tabindex="-1">From the Planck length <br>to the cosmic web</h1>
                <p class="home-hero-lede">${MODULE_CATALOG.length} real-time 3D simulations, ordered by physical scale across 61 orders of magnitude. Scale-free ideas orbit above the ruler.</p>
            </section>

            <svg class="space-nav-signals" id="space-nav-signals" aria-hidden="true"></svg>

            <main class="wave-field-stage" id="wave-field-stage" aria-label="Drifting physics spheres in 3D space"></main>

            <div class="wave-whisper" id="wave-whisper" aria-live="polite"></div>
        `;

        const heroTimer = window.setTimeout(() => {
            this.root.querySelector('#home-hero')?.classList.add('retired');
        }, HERO_VISIBLE_MS);
        this.cleanups.push(() => window.clearTimeout(heroTimer));

        const keyBtn = this.root.querySelector<HTMLButtonElement>('#epistemic-key-btn');
        const keyPopover = this.root.querySelector<HTMLElement>('#epistemic-key-popover');
        if (keyBtn && keyPopover) {
            this.cleanups.push(wireNativePopoverFallback(keyBtn, keyPopover));
            const closeBtn = keyPopover.querySelector<HTMLButtonElement>('[command="hide-popover"]');
            if (closeBtn && !('commandForElement' in HTMLButtonElement.prototype)) {
                const onClose = () => {
                    if (Object.hasOwn(HTMLElement.prototype, 'popover')) keyPopover.hidePopover();
                    else keyPopover.classList.remove(':popover-open');
                    keyBtn.focus();
                };
                closeBtn.addEventListener('click', onClose);
                this.cleanups.push(() => closeBtn.removeEventListener('click', onClose));
            }
        }

        const audioBtn = this.root.querySelector<HTMLButtonElement>('#home-audio-btn');
        if (audioBtn) {
            const onAudio = () => {
                const on = this.audio.toggle();
                audioBtn.setAttribute('aria-pressed', String(on));
                audioBtn.textContent = on ? 'Audio On' : 'Audio';
            };
            audioBtn.addEventListener('click', onAudio);
            this.cleanups.push(() => audioBtn.removeEventListener('click', onAudio));
        }

        const pauseBtn = this.root.querySelector<HTMLButtonElement>('#home-pause-btn');
        if (pauseBtn) {
            const onPause = () => this.renderer.togglePaused();
            pauseBtn.addEventListener('click', onPause);
            this.cleanups.push(() => pauseBtn.removeEventListener('click', onPause));
            this.cleanups.push(
                this.renderer.subscribePaused((paused) => {
                    pauseBtn.setAttribute('aria-pressed', String(paused));
                    pauseBtn.textContent = paused ? 'Play' : 'Pause';
                    if (paused) this.stopMotionLoop();
                    else this.startMotionLoop();
                }),
            );
        }

        const onPointerMove = (e: PointerEvent) => {
            const vw = Math.max(1, window.innerWidth);
            const vh = Math.max(1, window.innerHeight);
            const ndcX = (e.clientX / vw) * 2 - 1;
            const ndcY = -(e.clientY / vh) * 2 + 1;
            this.waveScene.setPointerGravityNdc(ndcX, ndcY, 0);
            this.motion.setPointer(ndcX, ndcY);
            if (this.renderer.isPaused()) {
                this.stepAndRenderFrame(1 / 60);
            } else {
                this.startMotionLoop();
            }
        };

        const onPointerOut = (e: PointerEvent) => {
            if (!e.relatedTarget) this.motion.clearPointer();
        };

        const onWheel = () => {
            if (this.renderer.isPaused()) this.stepAndRenderFrame(1 / 60);
        };

        const onVisibility = () => {
            if (document.hidden) this.stopMotionLoop();
            else if (!this.renderer.isPaused()) this.startMotionLoop();
        };

        const onResize = () => this.renderNodes();

        window.addEventListener('pointermove', onPointerMove, { passive: true });
        document.addEventListener('pointerout', onPointerOut);
        window.addEventListener('wheel', onWheel, { passive: true });
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('resize', onResize);

        this.cleanups.push(
            () => window.removeEventListener('pointermove', onPointerMove),
            () => document.removeEventListener('pointerout', onPointerOut),
            () => window.removeEventListener('wheel', onWheel),
            () => document.removeEventListener('visibilitychange', onVisibility),
            () => window.removeEventListener('resize', onResize),
        );

        this.motion.initOrbits(
            MODULE_CATALOG.map((m) => m.id),
            this.layoutSeed,
            this.scaleInfo,
        );
        this.renderNodes();
    }

    private extractCameraBasis(): CameraBasis {
        const cam = this.renderer.camera;
        cam.updateMatrixWorld();
        cam.matrixWorld.extractBasis(this.camRight, this.camUp, this.camBack);
        const vw = Math.max(1, window.innerWidth);
        const vh = Math.max(1, window.innerHeight);
        return {
            posX: cam.position.x,
            posY: cam.position.y,
            posZ: cam.position.z,
            rightX: this.camRight.x,
            rightY: this.camRight.y,
            rightZ: this.camRight.z,
            upX: this.camUp.x,
            upY: this.camUp.y,
            upZ: this.camUp.z,
            fwdX: -this.camBack.x,
            fwdY: -this.camBack.y,
            fwdZ: -this.camBack.z,
            tanHalfFov: Math.tan(THREE.MathUtils.degToRad(cam.fov * 0.5)),
            aspect: vw / vh,
            viewportW: vw,
            viewportH: vh,
        };
    }

    private stopMotionLoop(): void {
        if (this.motionRafId !== 0) {
            cancelAnimationFrame(this.motionRafId);
            this.motionRafId = 0;
        }
    }

    private startMotionLoop(): void {
        if (this.renderer.isPaused() || document.hidden || this.motionRafId !== 0) {
            return;
        }
        this.lastTickMs = performance.now();
        this.motionRafId = requestAnimationFrame(this.tickMotion);
    }

    private readonly tickMotion = (now: number): void => {
        if (this.renderer.isPaused() || document.hidden) {
            this.motionRafId = 0;
            return;
        }

        const dt = Math.min(0.05, Math.max(0.004, (now - this.lastTickMs) * 0.001));
        this.lastTickMs = now;
        if (!this.reducedMotion) {
            this.localTime += dt;
        }

        this.stepAndRenderFrame(dt);

        if (!this.reducedMotion) {
            this.motionRafId = requestAnimationFrame(this.tickMotion);
        } else {
            this.motionRafId = 0;
        }
    };

    private stepAndRenderFrame(dt: number): void {
        const dolly = this.cursor?.getDollyState() ?? { dollyProgress: 0, scale: 1, ndcX: 0, ndcY: 0 };
        const targetFov = 54 + dolly.dollyProgress * 22;
        if (Math.abs(this.renderer.camera.fov - targetFov) > 0.02) {
            this.renderer.camera.fov = targetFov;
            this.renderer.camera.updateProjectionMatrix();
        }

        // Fade away topbar, whisper HUD, nav vectors, and dim background stage as the 3D spiral takes over
        const chromeAlpha = Math.max(0, 1 - dolly.dollyProgress / 0.65);
        const topbar = this.root.querySelector<HTMLElement>('.topbar-home');
        const whisper = this.root.querySelector<HTMLElement>('#wave-whisper');
        const navSvg = this.root.querySelector<SVGSVGElement>('#space-nav-signals');
        const hero = this.root.querySelector<HTMLElement>('#home-hero');
        if (hero) {
            hero.style.opacity = chromeAlpha.toFixed(3);
        }
        if (topbar) {
            topbar.style.opacity = chromeAlpha.toFixed(3);
            topbar.style.pointerEvents = chromeAlpha < 0.05 ? 'none' : 'auto';
        }
        if (whisper) {
            whisper.style.opacity = chromeAlpha.toFixed(3);
        }
        if (navSvg) {
            navSvg.style.opacity = chromeAlpha.toFixed(3);
        }
        this.renderer.canvas.style.opacity = (1 - dolly.dollyProgress * 0.78).toFixed(3);

        const camBasis = this.extractCameraBasis();
        const gravity = this.waveScene.getGravityState();
        const outputs = this.motion.step(dt, this.localTime, camBasis, gravity, {
            progress: dolly.dollyProgress,
            ndcX: dolly.ndcX,
            ndcY: dolly.ndcY,
        });

        const liveCoords: Array<{ id: string; x: number; y: number; scale: number; lock: number; color: string }> = [];

        for (const out of outputs) {
            const sp = this.spheres.get(out.id);
            if (!sp) continue;

            const offMargin = sp.logicalSize * out.scale * 1.4 + 40;
            const offscreen =
                out.screenX < -offMargin ||
                out.screenX > camBasis.viewportW + offMargin ||
                out.screenY < -offMargin ||
                out.screenY > camBasis.viewportH + offMargin;

            const style = sp.el.style;
            style.transform = `translate3d(${out.screenX.toFixed(1)}px, ${out.screenY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${out.scale.toFixed(3)})`;
            style.opacity = out.opacity.toFixed(3);
            style.visibility = out.opacity < 0.01 ? 'hidden' : '';
            style.pointerEvents = offscreen || dolly.dollyProgress > 0.15 ? 'none' : 'auto';
            style.filter = '';
            style.zIndex = String(out.zIndex);
            sp.el.classList.toggle('nav-locked', out.signalLock > 0.22 && !offscreen);

            if (sp.ctx2d && !offscreen) {
                drawSphereTotem(sp.ctx2d, sp.id, sp.accentHex, sp.logicalSize, out.spinPhase, out.signalLock);
            }

            liveCoords.push({
                id: sp.id,
                x: out.screenX,
                y: out.screenY,
                scale: out.scale,
                lock: out.signalLock,
                color: sp.accentHex,
            });
        }

        this.renderScaleGuides(this.motion.getGuides(), camBasis.viewportW, camBasis.viewportH, liveCoords);
    }

    private renderScaleGuides(
        guides: ScaleGuides | null,
        vw: number,
        vh: number,
        coords: Array<{ id: string; x: number; y: number; scale: number; lock: number; color: string }>,
    ): void {
        const svg = this.root.querySelector<SVGSVGElement>('#space-nav-signals');
        if (!svg) return;
        if (!guides) {
            if (svg.innerHTML !== '') svg.innerHTML = '';
            return;
        }

        svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
        const f = (n: number) => n.toFixed(1);
        const colorById = new Map(coords.map((c) => [c.id, c.color]));
        const parts: string[] = [];

        // The ruler itself, projected through the same 3D frame as the spheres
        const d = guides.axis.map((p, i) => `${i === 0 ? 'M' : 'L'}${f(p.x)} ${f(p.y)}`).join(' ');
        parts.push(`<path class="atlas-axis-glow" d="${d}" />`, `<path class="atlas-axis" d="${d}" />`);

        // Tick marks perpendicular to the local ruler direction
        const axisDir = (x: number, y: number) => {
            let best = 0;
            let bestD = Infinity;
            for (let i = 0; i < guides.axis.length; i++) {
                const dd = (guides.axis[i].x - x) ** 2 + (guides.axis[i].y - y) ** 2;
                if (dd < bestD) {
                    bestD = dd;
                    best = i;
                }
            }
            const a = guides.axis[Math.max(0, best - 1)];
            const b = guides.axis[Math.min(guides.axis.length - 1, best + 1)];
            const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
            return { tx: (b.x - a.x) / len, ty: (b.y - a.y) / len };
        };
        for (const t of guides.ticks) {
            const { tx, ty } = axisDir(t.x, t.y);
            const nx = -ty;
            const ny = tx;
            const len = t.major ? 7 : 3.5;
            parts.push(
                `<line class="atlas-tick${t.major ? ' major' : ''}" x1="${f(t.x - nx * len)}" y1="${f(t.y - ny * len)}" x2="${f(t.x + nx * len)}" y2="${f(t.y + ny * len)}" />`,
            );
        }

        // Tethers: each sphere pinned to its exact scale on the ruler
        for (const t of guides.tethers) {
            const color = colorById.get(t.id) ?? '#94a3b8';
            const alpha = (0.22 + t.lock * 0.55).toFixed(3);
            parts.push(
                `<line x1="${f(t.from.x)}" y1="${f(t.from.y)}" x2="${f(t.to.x)}" y2="${f(t.to.y)}" stroke="${color}" stroke-opacity="${alpha}" stroke-width="1" stroke-dasharray="2 4" />`,
                `<circle cx="${f(t.to.x)}" cy="${f(t.to.y)}" r="2.6" fill="${color}" fill-opacity="${(0.55 + t.lock * 0.45).toFixed(3)}" />`,
            );
        }

        // Ruler end labels sit on the side opposite the end spheres
        const startP = guides.axis[0];
        const endP = guides.axis[guides.axis.length - 1];
        const endLabel = (p: { x: number; y: number }, side: 1 | -1, name: string, exponent: number) => {
            const value = `${formatPow10(exponent)} m`;
            if (guides.vertical && p === startP) {
                return `<text class="atlas-end" x="${f(p.x)}" y="${f(p.y + 20)}" text-anchor="middle">${name}</text><text class="atlas-end-sub" x="${f(p.x)}" y="${f(p.y + 32)}" text-anchor="middle">${value}</text>`;
            }
            if (guides.vertical) {
                const x = p.x - side * 16;
                const anchor = side > 0 ? 'end' : 'start';
                return `<text class="atlas-end" x="${f(x)}" y="${f(p.y - 2)}" text-anchor="${anchor}">${name}</text><text class="atlas-end-sub" x="${f(x)}" y="${f(p.y + 11)}" text-anchor="${anchor}">${value}</text>`;
            }
            const isStart = p === startP;
            const x = isStart ? p.x - 14 : p.x + 14;
            const anchor = isStart ? 'end' : 'start';
            const y = side > 0 ? p.y + 22 : p.y - 18;
            return `<text class="atlas-end" x="${f(x)}" y="${f(y)}" text-anchor="${anchor}">${name}</text><text class="atlas-end-sub" x="${f(x)}" y="${f(y + 12)}" text-anchor="${anchor}">${value}</text>`;
        };
        parts.push(
            `<circle class="atlas-end-dot" cx="${f(startP.x)}" cy="${f(startP.y)}" r="3" />`,
            `<circle class="atlas-end-dot" cx="${f(endP.x)}" cy="${f(endP.y)}" r="3" />`,
            endLabel(startP, guides.startSide, 'PLANCK', guides.minExponent),
            endLabel(endP, guides.endSide, 'COSMIC WEB', guides.maxExponent),
        );

        if (guides.freeLabel) {
            parts.push(
                `<text class="atlas-free-label" x="${f(guides.freeLabel.x)}" y="${f(guides.freeLabel.y)}" text-anchor="middle">SCALE-FREE · APPLIES AT EVERY SCALE</text>`,
            );
        }

        // The pointer as an object in scale-space: tether to the ruler + live scale read-out
        if (guides.probe) {
            const p = guides.probe;
            const a = p.strength.toFixed(3);
            const label = `${formatPow10(p.exponent)} m`;
            const above = guides.vertical ? 0 : p.at.y > p.foot.y ? 20 : -12;
            const lx = guides.vertical ? p.foot.x + 14 : p.foot.x;
            const ly = guides.vertical ? p.foot.y + 4 : p.foot.y + above;
            parts.push(
                `<g opacity="${a}">`,
                `<line class="atlas-probe-tether" x1="${f(p.at.x)}" y1="${f(p.at.y)}" x2="${f(p.foot.x)}" y2="${f(p.foot.y)}" />`,
                `<circle class="atlas-probe-foot" cx="${f(p.foot.x)}" cy="${f(p.foot.y)}" r="5" />`,
                `<text class="atlas-probe-label" x="${f(lx)}" y="${f(ly)}" text-anchor="${guides.vertical ? 'start' : 'middle'}">${label}</text>`,
                `</g>`,
            );
        }

        svg.innerHTML = parts.join('');
    }

    private clearNodeListeners(): void {
        this.stopMotionLoop();
        for (const fn of this.nodeCleanups) fn();
        this.nodeCleanups.length = 0;
        this.spheres.clear();
        this.motion.setHoveredId(null);
    }

    private setWhisper(modId: string | null): void {
        const whisper = this.root.querySelector<HTMLElement>('#wave-whisper');
        if (!whisper) return;
        if (!modId) {
            whisper.classList.remove('active');
            whisper.innerHTML = '';
            return;
        }
        const mod = MODULE_CATALOG.find((m) => m.id === modId);
        if (!mod) return;
        const tier = EPISTEMIC_META[mod.epistemicTier];
        whisper.classList.add('active');
        whisper.innerHTML = `
            <span class="tier-badge tier-${mod.epistemicTier}">${tier.badge}</span>
            <span class="wave-whisper-sub">${mod.subtitle}</span>
            <span class="wave-whisper-eq">${getEquationMathML(mod.id)}</span>
        `;
    }

    private renderNodes(): void {
        const stage = this.root.querySelector<HTMLElement>('#wave-field-stage');
        if (!stage) return;

        this.clearNodeListeners();
        const vw = window.innerWidth || 1280;
        const sphereSize = vw <= 640 ? 56 : 74;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        stage.innerHTML = MODULE_CATALOG.map(
            (mod) => `
                <a
                    href="/modules/${mod.id}"
                    class="wave-node tier-ring-${mod.epistemicTier}"
                    data-module-id="${mod.id}"
                    style="--card-accent:${mod.accentHex};"
                >
                    <span class="sphere-orb" style="width:${sphereSize}px;height:${sphereSize}px;">
                        <canvas class="sphere-orb-canvas" width="${Math.round(sphereSize * dpr)}" height="${Math.round(sphereSize * dpr)}"></canvas>
                    </span>
                    <span class="wave-node-body">
                        <span class="wave-node-title">${mod.title}</span>
                        <span class="wave-node-scale">${mod.scaleLabel}</span>
                    </span>
                </a>
            `,
        ).join('');

        const byId = new Map(MODULE_CATALOG.map((m) => [m.id, m]));
        stage.querySelectorAll<HTMLAnchorElement>('.wave-node').forEach((node) => {
            const id = node.dataset.moduleId;
            const mod = id ? byId.get(id) : undefined;
            if (!mod) return;

            const canvas = node.querySelector<HTMLCanvasElement>('.sphere-orb-canvas');
            const ctx2d = canvas?.getContext('2d') ?? null;
            if (ctx2d) {
                ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
            }

            this.spheres.set(mod.id, {
                id: mod.id,
                title: mod.title,
                accentHex: mod.accentHex,
                el: node,
                ctx2d,
                logicalSize: sphereSize,
            });

            const onEnter = () => {
                this.motion.setHoveredId(mod.id);
                const freqScale = 0.84 + ((mod.scaleOrder + 35) / 61) * 0.45;
                this.waveScene.setPreviewAccent(mod.accentHex, freqScale);
                if (this.audio.isEnabled()) {
                    this.audio.setFrequency(mod.baseFreqHz, 0.2);
                }
                this.setWhisper(mod.id);
                if (this.renderer.isPaused()) this.stepAndRenderFrame(1 / 60);
                else this.startMotionLoop();
            };

            const onLeave = () => {
                this.motion.setHoveredId(null);
                this.setWhisper(null);
                if (this.renderer.isPaused()) this.stepAndRenderFrame(1 / 60);
                else this.startMotionLoop();
            };

            const onClick = (e: MouseEvent) => {
                e.preventDefault();
                this.handlers.onOpenPortedModule(mod.id);
            };

            node.addEventListener('mouseenter', onEnter);
            node.addEventListener('focus', onEnter);
            node.addEventListener('mouseleave', onLeave);
            node.addEventListener('blur', onLeave);
            node.addEventListener('click', onClick);
            this.nodeCleanups.push(() => {
                node.removeEventListener('mouseenter', onEnter);
                node.removeEventListener('focus', onEnter);
                node.removeEventListener('mouseleave', onLeave);
                node.removeEventListener('blur', onLeave);
                node.removeEventListener('click', onClick);
            });
        });

        this.stepAndRenderFrame(1 / 60);
        this.startMotionLoop();
    }

    dispose(): void {
        this.clearNodeListeners();
        this.renderer.canvas.style.opacity = '1';
        if (this.renderer.camera.fov !== 54) {
            this.renderer.camera.fov = 54;
            this.renderer.camera.updateProjectionMatrix();
        }
        for (const fn of this.cleanups) fn();
        this.cleanups.length = 0;
        this.root.innerHTML = '';
    }
}
