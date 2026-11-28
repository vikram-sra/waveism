import * as THREE from 'three';
import type { WaveAudioEngine } from '../audio/WaveAudioEngine';
import type { RendererSingleton } from '../engine/RendererSingleton';
import { EPISTEMIC_META, MODULE_CATALOG, getEquationMathML } from '../ontology/catalog';
import type { WaveManifoldScene } from '../scenes/home/WaveManifoldScene';
import type { FibonacciCursor } from './FibonacciCursor';
import { nearestScaleReference, type ScaleReference } from '../ontology/scaleReferences';
import { nodeMetricsFor, sphereSizeFor, Page1MotionSystem, type CameraBasis, type ScaleGuides, type ScaleInfo } from './motionSystem';
import { FREEZE_MODE } from './freezeMode';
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
    /** On-screen sphere diameter (CSS px) at perspective scale 1. */
    logicalSize: number;
    /** Diameter the node is actually laid out and drawn at (logicalSize × SPHERE_SUPERSAMPLE). */
    drawSize: number;
    /** Distance from the node's top edge to its sphere centre, in unscaled node px. */
    anchorY: number;
    tier: ModuleTier;
    lastPhase: number;
    lastLock: number;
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
        MODULE_CATALOG.map((m) => [
            m.id,
            { scaleOrder: m.scaleOrder, scaleFree: isScaleFree(m.scaleLabel), labelChars: m.title.length },
        ]),
    );
}

const SVG_NS = 'http://www.w3.org/2000/svg';

interface GuideDom {
    root: SVGSVGElement;
    glow: SVGElement;
    axis: SVGElement;
    ticks: SVGElement;
    tethers: SVGElement;
    endDots: SVGElement[];
    endText: Array<{ name: SVGElement; value: SVGElement }>;
    freeLabel: SVGElement;
    probe: SVGElement;
    probeTether: SVGElement;
    probeFoot: SVGElement;
    probeLabel: SVGElement;
    probeRef: SVGElement;
}

function svgEl(parent: Element, tag: string, cls?: string): SVGElement {
    const el = document.createElementNS(SVG_NS, tag) as SVGElement;
    if (cls) el.setAttribute('class', cls);
    parent.appendChild(el);
    return el;
}

function setAttrs(el: Element, attrs: Record<string, string>): void {
    for (const k in attrs) {
        if (el.getAttribute(k) !== attrs[k]) el.setAttribute(k, attrs[k]);
    }
}

function setText(el: Element, text: string): void {
    if (el.textContent !== text) el.textContent = text;
}

const SUPERSCRIPT_RUN = /[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g;
const FROM_SUPERSCRIPT: Record<string, string> = {
    '⁻': '−', '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
};
const plainDigits = (run: string) => [...run].map((ch) => FROM_SUPERSCRIPT[ch] ?? ch).join('');

/**
 * The bundled mono font subset has no superscript digits (U+2070–2079) or ⁻, so they fall back to
 * another font and read as "10-³s". Render them as real superscripts set in the font's own digits.
 */
export function superscriptHtml(text: string): string {
    return text.replace(SUPERSCRIPT_RUN, (run) => `<sup>${plainDigits(run)}</sup>`);
}

/** SVG equivalent of superscriptHtml: rebuilds the text's children only when the string changes. */
function setSciText(el: SVGElement, text: string): void {
    if (el.dataset.sci === text) return;
    el.dataset.sci = text;
    el.replaceChildren();
    let last = 0;
    for (const m of text.matchAll(SUPERSCRIPT_RUN)) {
        if (m.index! > last) el.appendChild(document.createTextNode(text.slice(last, m.index)));
        const sup = document.createElementNS(SVG_NS, 'tspan');
        sup.setAttribute('baseline-shift', 'super');
        sup.setAttribute('font-size', '72%');
        sup.textContent = plainDigits(m[0]);
        el.appendChild(sup);
        last = m.index! + m[0].length;
    }
    if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
}

/** Grow or shrink a group's children to exactly n, reusing existing nodes. */
function pool(group: Element, n: number, make: () => SVGElement): SVGElement[] {
    while (group.childElementCount < n) make();
    while (group.childElementCount > n) group.lastElementChild!.remove();
    return Array.from(group.children) as SVGElement[];
}

type ModuleTier = (typeof MODULE_CATALOG)[number]['epistemicTier'];

/**
 * Sphere nodes are laid out and drawn this many times larger than their on-screen size and scaled
 * down by the per-frame transform. Covers the largest perspective × hover scale (~1.6) crisply.
 */
const SPHERE_SUPERSAMPLE = 1.6;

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

    /** Sphere under the mouse or keyboard focus: the atlas holds still so it is easy to hit. */
    private holdId: string | null = null;
    /** Touch screens: whether the layout still keeps a place free for the resting spiral. */
    private spiralHoleOpen = false;
    /** Touch: first tap previews a sphere, a second tap on the same sphere opens it. */
    private armedId: string | null = null;
    private lastPointerType = 'mouse';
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
        private readonly getCursor: () => FibonacciCursor | null = () => null,
    ) {}

    /** Hand the home atlas the spiral so, on touch screens, it rests as a body in the layout. */
    attachCursor(cursor: FibonacciCursor): void {
        if (!cursor.isTouchMode()) return;
        cursor.setRestProvider(() => this.motion.getSpiralRest());
        this.cleanups.push(() => cursor.setRestProvider(null));
    }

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
                <p class="home-hero-lede">${MODULE_CATALOG.length} real-time 3D simulations, ordered by physical scale across 60 orders of magnitude. Scale-free ideas orbit above the ruler.</p>
            </section>

            <svg class="space-nav-signals" id="space-nav-signals" aria-hidden="true"></svg>

            <main class="wave-field-stage" id="wave-field-stage" aria-label="Drifting physics spheres in 3D space"></main>

            <div class="wave-whisper" id="wave-whisper" aria-live="polite"></div>
        `;

        const heroTimer = FREEZE_MODE ? 0 : window.setTimeout(() => {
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

        // A tap anywhere but the armed sphere cancels its preview
        const onDocPointerDown = (e: PointerEvent) => {
            if (!this.armedId) return;
            const node = (e.target as Element | null)?.closest?.('.wave-node') as HTMLElement | null;
            if (node?.dataset.moduleId !== this.armedId) this.releaseHold();
        };

        const onWheel = () => {
            if (this.renderer.isPaused()) this.stepAndRenderFrame(1 / 60);
        };

        const onVisibility = () => {
            if (document.hidden) this.stopMotionLoop();
            else if (!this.renderer.isPaused()) this.startMotionLoop();
        };

        const onResize = () => {
            this.updateObstacles();
            if (this.spiralHoleOpen) {
                this.motion.setSpiralRestBody(sphereSizeFor(window.innerWidth, window.innerHeight));
            }
            this.renderNodes();
        };

        window.addEventListener('pointermove', onPointerMove, { passive: true });
        document.addEventListener('pointerout', onPointerOut);
        document.addEventListener('pointerdown', onDocPointerDown, true);
        window.addEventListener('wheel', onWheel, { passive: true });
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('resize', onResize);

        this.cleanups.push(
            () => window.removeEventListener('pointermove', onPointerMove),
            () => document.removeEventListener('pointerout', onPointerOut),
            () => document.removeEventListener('pointerdown', onDocPointerDown, true),
            () => window.removeEventListener('wheel', onWheel),
            () => document.removeEventListener('visibilitychange', onVisibility),
            () => window.removeEventListener('resize', onResize),
        );

        this.motion.initOrbits(
            MODULE_CATALOG.map((m) => m.id),
            this.layoutSeed,
            this.scaleInfo,
        );
        // Touch screens: the spiral rests at the heart of the scale-free ring as a sphere-sized body,
        // so the layout keeps every sphere off it (desktop: the spiral is the mouse pointer instead)
        const touchSpiral = window.matchMedia?.('(pointer: fine)').matches !== true;
        this.spiralHoleOpen = touchSpiral && (this.getCursor()?.isResting() ?? true);
        this.motion.setSpiralRestBody(this.spiralHoleOpen ? sphereSizeFor(window.innerWidth, window.innerHeight) : 0);
        const existing = this.getCursor();
        if (existing) this.attachCursor(existing);
        this.updateObstacles();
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
        if (!this.reducedMotion && this.holdId === null) {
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
        const dolly = this.getCursor()?.getDollyState() ?? { dollyProgress: 0, scale: 1, ndcX: 0, ndcY: 0 };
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
        const cursor = this.getCursor();
        const outputs = this.motion.step(dt, this.localTime, camBasis, gravity, {
            progress: dolly.dollyProgress,
            ndcX: dolly.ndcX,
            ndcY: dolly.ndcY,
        });

        // Touch screens: the resting spiral moves with its place in the atlas; once a finger has
        // carried it elsewhere, its place in the layout is released and the ring closes up smoothly
        if (cursor?.isTouchMode()) {
            cursor.syncToRest(dt);
            if (!cursor.isResting() && this.spiralHoleOpen) {
                this.spiralHoleOpen = false;
                this.motion.setSpiralRestBody(0);
            }
        }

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
            // Nodes are laid out SPHERE_SUPERSAMPLE× larger and only ever scaled down, so the compositor
            // never magnifies a rasterised layer (which is what made spheres and labels look soft)
            // Sphere centre (not the node box, which includes the label) lands on the projected point
            style.transform = `translate3d(${out.screenX.toFixed(1)}px, ${out.screenY.toFixed(1)}px, 0) scale(${(out.scale / SPHERE_SUPERSAMPLE).toFixed(4)}) translate(-50%, ${(-sp.anchorY).toFixed(1)}px)`;
            style.opacity = out.opacity.toFixed(3);
            style.visibility = out.opacity < 0.01 ? 'hidden' : '';
            style.pointerEvents = offscreen || dolly.dollyProgress > 0.15 ? 'none' : 'auto';
            style.filter = '';
            style.zIndex = String(out.zIndex);
            sp.el.classList.toggle('nav-locked', out.signalLock > 0.22 && !offscreen);

            // Redraw the 2D totem only when it visibly changed (~0.7° of spin or a lock change)
            if (
                sp.ctx2d &&
                !offscreen &&
                out.opacity > 0.01 &&
                (Math.abs(out.spinPhase - sp.lastPhase) > 0.012 || Math.abs(out.signalLock - sp.lastLock) > 0.02)
            ) {
                drawSphereTotem(sp.ctx2d, sp.id, sp.accentHex, sp.drawSize, out.spinPhase, out.signalLock, { tier: sp.tier });
                sp.lastPhase = out.spinPhase;
                sp.lastLock = out.signalLock;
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

    /** Retained SVG nodes for the ruler overlay; built once, then only attributes change per frame. */
    private guideDom: GuideDom | null = null;
    /** Last reference shown under the probe read-out (hysteresis input). */
    private lastScaleRef: ScaleReference | null = null;

    private ensureGuideDom(svg: SVGSVGElement): GuideDom {
        if (this.guideDom && this.guideDom.root === svg) return this.guideDom;
        svg.replaceChildren();
        const g = (cls?: string) => svgEl(svg, 'g', cls);
        const glow = svgEl(svg, 'path', 'atlas-axis-glow');
        const axis = svgEl(svg, 'path', 'atlas-axis');
        const ticks = g();
        const tethers = g();
        const ends = g();
        const endDots = [svgEl(ends, 'circle', 'atlas-end-dot'), svgEl(ends, 'circle', 'atlas-end-dot')];
        const endText = [0, 1].map(() => ({ name: svgEl(ends, 'text', 'atlas-end'), value: svgEl(ends, 'text', 'atlas-end-sub') }));
        endDots.forEach((d) => d.setAttribute('r', '3'));
        const freeLabel = svgEl(svg, 'text', 'atlas-free-label');
        freeLabel.setAttribute('text-anchor', 'middle');
        freeLabel.textContent = 'SCALE-FREE · APPLIES AT EVERY SCALE';
        const probe = g();
        const probeTether = svgEl(probe, 'line', 'atlas-probe-tether');
        const probeFoot = svgEl(probe, 'circle', 'atlas-probe-foot');
        probeFoot.setAttribute('r', '5');
        const probeLabel = svgEl(probe, 'text', 'atlas-probe-label');
        const probeRef = svgEl(probe, 'text', 'atlas-probe-ref');
        this.guideDom = {
            root: svg,
            glow,
            axis,
            ticks,
            tethers,
            endDots,
            endText,
            freeLabel,
            probe,
            probeTether,
            probeFoot,
            probeLabel,
            probeRef,
        };
        return this.guideDom;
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
            svg.style.visibility = 'hidden';
            return;
        }
        svg.style.visibility = '';
        const dom = this.ensureGuideDom(svg);
        const viewBox = `0 0 ${vw} ${vh}`;
        if (svg.getAttribute('viewBox') !== viewBox) svg.setAttribute('viewBox', viewBox);
        const f = (n: number) => n.toFixed(1);
        const colorById = new Map(coords.map((c) => [c.id, c.color]));

        // The ruler itself, projected through the same 3D frame as the spheres
        const d = guides.axis.map((p, i) => `${i === 0 ? 'M' : 'L'}${f(p.x)} ${f(p.y)}`).join(' ');
        dom.glow.setAttribute('d', d);
        dom.axis.setAttribute('d', d);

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
        const tickEls = pool(dom.ticks, guides.ticks.length, () => svgEl(dom.ticks, 'line', 'atlas-tick'));
        guides.ticks.forEach((t, i) => {
            const { tx, ty } = axisDir(t.x, t.y);
            const len = t.major ? 7 : 3.5;
            const el = tickEls[i];
            el.classList.toggle('major', t.major);
            setAttrs(el, { x1: f(t.x + ty * len), y1: f(t.y - tx * len), x2: f(t.x - ty * len), y2: f(t.y + tx * len) });
        });

        // Tethers: each sphere pinned to its exact scale on the ruler
        const tetherEls = pool(dom.tethers, guides.tethers.length, () => {
            const grp = svgEl(dom.tethers, 'g');
            const line = svgEl(grp, 'line');
            setAttrs(line, { 'stroke-width': '1', 'stroke-dasharray': '2 4' });
            const dot = svgEl(grp, 'circle');
            dot.setAttribute('r', '2.6');
            return grp;
        });
        guides.tethers.forEach((t, i) => {
            const grp = tetherEls[i];
            const line = grp.firstElementChild as SVGElement;
            const dot = grp.lastElementChild as SVGElement;
            const color = colorById.get(t.id) ?? '#94a3b8';
            setAttrs(line, {
                x1: f(t.from.x),
                y1: f(t.from.y),
                x2: f(t.to.x),
                y2: f(t.to.y),
                stroke: color,
                'stroke-opacity': (0.22 + t.lock * 0.55).toFixed(3),
            });
            setAttrs(dot, { cx: f(t.to.x), cy: f(t.to.y), fill: color, 'fill-opacity': (0.55 + t.lock * 0.45).toFixed(3) });
        });

        // Ruler end labels sit on the side opposite the end spheres
        const ends = [
            { p: guides.axis[0], side: guides.startSide, name: 'PLANCK', exponent: guides.minExponent, isStart: true },
            {
                p: guides.axis[guides.axis.length - 1],
                side: guides.endSide,
                // The Cosmic Web sphere is tethered right at this end, so naming it again reads as a typo
                name: '',
                exponent: guides.maxExponent,
                isStart: false,
            },
        ];
        // Approximate on-screen boxes of every sphere + its label (sphere on top, two text lines below)
        const nm = nodeMetricsFor(vw, vh);
        const nodeBoxes = coords.map((c) => {
            const sp = this.spheres.get(c.id);
            const r = (nm.spherePx / 2 + 4) * c.scale;
            const halfW = Math.max(r, (((sp?.title.length ?? 10) * nm.glyphPx) / 2 + 4) * c.scale);
            return { l: c.x - halfW, r: c.x + halfW, t: c.y - r, b: c.y + r + nm.labelHPx * c.scale };
        });
        const clear = (box: { l: number; r: number; t: number; b: number }) =>
            box.l >= 4 &&
            box.r <= vw - 4 &&
            box.t >= 52 &&
            box.b <= vh - 4 &&
            nodeBoxes.every((n) => box.r < n.l || box.l > n.r || box.b < n.t || box.t > n.b);

        ends.forEach((end, i) => {
            const { name, value } = dom.endText[i];
            setAttrs(dom.endDots[i], { cx: f(end.p.x), cy: f(end.p.y) });
            setText(name, end.name);
            setSciText(value, `${formatPow10(end.exponent)} m`);
            const w = Math.max(end.name.length * 7.4, 8 * 6.6);
            const h = end.name ? 26 : 14;
            // Candidate spots around the ruler end, preferred first; take the first that clears every
            // sphere and label, falling back to the preferred spot
            type Spot = { x: number; y: number; anchor: 'start' | 'middle' | 'end' };
            const beyond: Spot = guides.vertical
                ? end.isStart
                    ? { x: end.p.x, y: end.p.y + 20, anchor: 'middle' }
                    : { x: end.p.x, y: end.p.y - 22, anchor: 'middle' }
                : end.isStart
                  ? { x: end.p.x - 64, y: end.p.y + 2, anchor: 'end' }
                  : { x: end.p.x + 64, y: end.p.y + 2, anchor: 'start' };
            const spots: Spot[] = [
                beyond,
                { x: end.p.x - end.side * 16, y: end.p.y - 2, anchor: end.side > 0 ? 'end' : 'start' },
                { x: end.p.x + end.side * 16, y: end.p.y - 2, anchor: end.side > 0 ? 'start' : 'end' },
                { x: end.p.x, y: end.p.y + 20, anchor: 'middle' },
                { x: end.p.x, y: end.p.y - 22, anchor: 'middle' },
                { x: end.isStart ? end.p.x - 14 : end.p.x + 14, y: end.p.y + 22, anchor: end.isStart ? 'end' : 'start' },
            ];
            const boxOf = (sp: Spot) => {
                const l = sp.anchor === 'start' ? sp.x : sp.anchor === 'end' ? sp.x - w : sp.x - w / 2;
                return { l, r: l + w, t: sp.y - 10, b: sp.y - 10 + h };
            };
            const spot = spots.find((sp) => clear(boxOf(sp))) ?? beyond;
            setAttrs(name, { x: f(spot.x), y: f(spot.y), 'text-anchor': spot.anchor });
            setAttrs(value, { x: f(spot.x), y: f(spot.y + (end.name ? 12 : 0)), 'text-anchor': spot.anchor });
        });

        if (guides.freeLabel) {
            dom.freeLabel.style.display = '';
            setAttrs(dom.freeLabel, { x: f(guides.freeLabel.x), y: f(guides.freeLabel.y) });
        } else {
            dom.freeLabel.style.display = 'none';
        }

        // The pointer as an object in scale-space: tether to the ruler + live scale read-out
        const p = guides.probe;
        if (!p) {
            this.lastScaleRef = null;
            dom.probe.style.display = 'none';
        } else {
            dom.probe.style.display = '';
            dom.probe.setAttribute('opacity', p.strength.toFixed(3));
            const above = guides.vertical ? 0 : p.at.y > p.foot.y ? 20 : -12;
            const lx = guides.vertical ? p.foot.x + 14 : p.foot.x;
            const ly = guides.vertical ? p.foot.y + 4 : p.foot.y + above;
            setAttrs(dom.probeTether, { x1: f(p.at.x), y1: f(p.at.y), x2: f(p.foot.x), y2: f(p.foot.y) });
            setAttrs(dom.probeFoot, { cx: f(p.foot.x), cy: f(p.foot.y) });
            setSciText(dom.probeLabel, `${formatPow10(p.exponent)} m`);
            setAttrs(dom.probeLabel, { x: f(lx), y: f(ly), 'text-anchor': guides.vertical ? 'start' : 'middle' });

            // "What lives at this scale": nearest real reference length, never while a sphere is previewed.
            // Shows the reference's own exponent (≈), not the pointer's, so it never claims an exact match.
            const ref = this.holdId === null ? nearestScaleReference(p.exponent, this.lastScaleRef) : null;
            this.lastScaleRef = ref;
            if (!ref) {
                dom.probeRef.style.display = 'none';
            } else {
                dom.probeRef.style.display = '';
                const text = `≈ ${formatPow10(ref.exponent)} m · ${ref.label}${ref.tier === 'open_question' ? ' · open question' : ''}`;
                setSciText(dom.probeRef, text);
                dom.probeRef.classList.toggle('is-open-question', ref.tier === 'open_question');
                // Keep the line on screen on narrow portrait layouts (~6.2 px per glyph at 10 px mono)
                const approxW = [...text].length * 6.2;
                let rx = lx;
                let anchor = guides.vertical ? 'start' : 'middle';
                if (anchor === 'start' && rx + approxW > vw - 8) {
                    rx = vw - 8;
                    anchor = 'end';
                } else if (anchor === 'middle') {
                    rx = Math.min(Math.max(rx, approxW / 2 + 8), vw - approxW / 2 - 8);
                }
                setAttrs(dom.probeRef, { x: f(rx), y: f(ly + 14), 'text-anchor': anchor });
            }
        }
    }

    private clearNodeListeners(): void {
        this.stopMotionLoop();
        for (const fn of this.nodeCleanups) fn();
        this.nodeCleanups.length = 0;
        this.spheres.clear();
        this.holdId = null;
        this.armedId = null;
        this.motion.setHoveredId(null);
        this.setWhisper(null);
    }

    /** Keep spheres clear of the intro text (its visible lines, not the wider section box). */
    private updateObstacles(): void {
        const hero = this.root.querySelector<HTMLElement>('#home-hero');
        if (!hero) {
            this.motion.setObstacles([]);
            return;
        }
        // One obstacle per rendered text line, so a short last line doesn't reserve a full-width block
        const lines: DOMRect[] = [];
        for (const child of hero.children) {
            if (getComputedStyle(child).display === 'none') continue;
            const range = document.createRange();
            range.selectNodeContents(child);
            for (const r of range.getClientRects()) if (r.width > 0 && r.height > 0) lines.push(r);
        }
        this.motion.setObstacles(lines.map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })));
    }

    private wakeFrame(): void {
        if (this.renderer.isPaused()) this.stepAndRenderFrame(1 / 60);
        else this.startMotionLoop();
    }

    private releaseHold(id?: string): void {
        if (id && this.holdId !== id) return;
        this.holdId = null;
        this.armedId = null;
        this.motion.setHoveredId(null);
        this.setWhisper(null);
        this.wakeFrame();
    }

    private setWhisper(modId: string | null, tapHint = false): void {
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
            ${tapHint ? '<span class="wave-whisper-tap">Tap again to open</span>' : ''}
        `;
    }

    private renderNodes(): void {
        const stage = this.root.querySelector<HTMLElement>('#wave-field-stage');
        if (!stage) return;

        this.clearNodeListeners();
        const vw = window.innerWidth || 1280;
        const sphereSize = sphereSizeFor(vw, window.innerHeight || 800);
        const drawSize = Math.round(sphereSize * SPHERE_SUPERSAMPLE);
        stage.style.setProperty('--atlas-k', String(SPHERE_SUPERSAMPLE));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        // DOM (and so Tab) order follows the ruler: scale-bound modules small → large, then scale-free ones
        const ordered = [...MODULE_CATALOG].sort((a, b) => {
            const fa = this.scaleInfo.get(a.id)?.scaleFree ? 1 : 0;
            const fb = this.scaleInfo.get(b.id)?.scaleFree ? 1 : 0;
            return fa - fb || a.scaleOrder - b.scaleOrder;
        });

        stage.innerHTML = ordered.map(
            (mod) => `
                <a
                    href="/modules/${mod.id}"
                    class="wave-node tier-ring-${mod.epistemicTier}"
                    data-module-id="${mod.id}"
                    style="--card-accent:${mod.accentHex};"
                >
                    <span class="sphere-orb" style="width:${drawSize}px;height:${drawSize}px;">
                        <canvas class="sphere-orb-canvas" width="${Math.round(drawSize * dpr)}" height="${Math.round(drawSize * dpr)}"></canvas>
                    </span>
                    <span class="wave-node-body">
                        <span class="wave-node-title">${mod.title}</span>
                        <span class="wave-node-scale">${superscriptHtml(mod.scaleLabel)}</span>
                        <span class="sr-only">. ${EPISTEMIC_META[mod.epistemicTier].title}. ${mod.subtitle}</span>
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
                drawSize,
                anchorY: 4 * SPHERE_SUPERSAMPLE + drawSize / 2,
                tier: mod.epistemicTier,
                lastPhase: Number.NaN,
                lastLock: -1,
            });

            const preview = (tapHint: boolean) => {
                this.holdId = mod.id;
                this.motion.setHoveredId(mod.id);
                const freqScale = 0.84 + ((mod.scaleOrder + 35) / 61) * 0.45;
                this.waveScene.setPreviewAccent(mod.accentHex, freqScale);
                if (this.audio.isEnabled()) {
                    this.audio.setFrequency(mod.baseFreqHz, 0.2);
                }
                this.setWhisper(mod.id, tapHint);
                this.wakeFrame();
            };

            const onEnter = () => {
                if (this.armedId && this.armedId !== mod.id) return;
                preview(false);
            };

            const onFocus = () => {
                // Keyboard focus always wins over a pending touch preview of another sphere
                if (this.armedId && this.armedId !== mod.id) this.armedId = null;
                preview(false);
            };

            const onLeave = () => {
                if (this.armedId === mod.id) return;
                this.releaseHold(mod.id);
            };

            const onPointerDown = (e: PointerEvent) => {
                this.lastPointerType = e.pointerType || 'mouse';
            };

            const onClick = (e: MouseEvent) => {
                e.preventDefault();
                // e.detail === 0 for keyboard activation, which always opens directly
                const touchLike = this.lastPointerType !== 'mouse' && e.detail > 0;
                if (touchLike && this.armedId !== mod.id) {
                    this.armedId = mod.id;
                    preview(true);
                    return;
                }
                this.armedId = null;
                this.handlers.onOpenPortedModule(mod.id);
            };

            node.addEventListener('mouseenter', onEnter);
            node.addEventListener('focus', onFocus);
            node.addEventListener('mouseleave', onLeave);
            node.addEventListener('blur', onLeave);
            node.addEventListener('pointerdown', onPointerDown);
            node.addEventListener('click', onClick);
            this.nodeCleanups.push(() => {
                node.removeEventListener('mouseenter', onEnter);
                node.removeEventListener('focus', onFocus);
                node.removeEventListener('mouseleave', onLeave);
                node.removeEventListener('blur', onLeave);
                node.removeEventListener('pointerdown', onPointerDown);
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
