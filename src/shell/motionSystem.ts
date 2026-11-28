import type { GravityWaveState } from '../scenes/home/waveFieldMath';

export interface CameraBasis {
    posX: number;
    posY: number;
    posZ: number;
    rightX: number;
    rightY: number;
    rightZ: number;
    upX: number;
    upY: number;
    upZ: number;
    fwdX: number;
    fwdY: number;
    fwdZ: number;
    tanHalfFov: number;
    aspect: number;
    viewportW: number;
    viewportH: number;
}

export interface DollyFieldInput {
    progress: number;
    ndcX: number;
    ndcY: number;
}

export interface MotionNodeOutput {
    id: string;
    worldX: number;
    worldY: number;
    worldZ: number;
    screenX: number;
    screenY: number;
    camDepth: number;
    scale: number;
    opacity: number;
    blurPx: number;
    zIndex: number;
    signalLock: number;
    spinPhase: number;
}

/** On-screen node geometry in CSS px at perspective scale 1 (sphere diameter, label block, glyph width). */
export interface NodeMetrics {
    spherePx: number;
    labelHPx: number;
    glyphPx: number;
}

/** Sphere diameter for a viewport: 74 px, 56 px on narrow screens, 46 px on short narrow screens. */
export function sphereSizeFor(viewportW: number, viewportH: number): number {
    if (viewportW > 640) return 74;
    return viewportH < 720 ? 46 : 56;
}

export function nodeMetricsFor(viewportW: number, viewportH: number): NodeMetrics {
    const spherePx = sphereSizeFor(viewportW, viewportH);
    const k = spherePx / 74;
    return { spherePx, labelHPx: 22 + 11 * k, glyphPx: 4.6 + 3.3 * k };
}

/** Physical scale of a module: log10(metres), or scale-free (applies at every scale). */
export interface ScaleInfo {
    scaleOrder: number;
    scaleFree: boolean;
    /** Characters in the sphere's title label, used to keep labels apart. */
    labelChars?: number;
}

export interface ScreenPoint {
    x: number;
    y: number;
}

export interface ScaleTick extends ScreenPoint {
    exponent: number;
    major: boolean;
}

export interface ScaleGuides {
    vertical: boolean;
    /** Projected ruler polyline (Planck end first). */
    axis: ScreenPoint[];
    ticks: ScaleTick[];
    /** Sphere -> its exact scale position on the ruler. */
    tethers: Array<{ id: string; from: ScreenPoint; to: ScreenPoint; lock: number }>;
    /** Where the pointer sits in scale-space, or null when the pointer is off the atlas. */
    probe: { at: ScreenPoint; foot: ScreenPoint; exponent: number; strength: number } | null;
    /** Anchor for the scale-free carousel label. */
    freeLabel: ScreenPoint | null;
    minExponent: number;
    maxExponent: number;
    /** Which side of the ruler (+1 = up/right) the first and last spheres sit on. */
    startSide: 1 | -1;
    endSide: 1 | -1;
}

interface Body {
    id: string;
    kind: 'axis' | 'free';
    /** Index among bodies of the same kind (axis bodies sorted by scale). */
    rank: number;
    /** Position along the ruler, 0 = smallest scale, 1 = largest. */
    t: number;
    scaleOrder: number;
    labelChars: number;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    phase: number;
    spinRate: number;
    hoverScale: number;
    dispDirX: number;
    dispDirY: number;
    dispDirZ: number;
    escapeSpeed: number;
    escapeZSpeed: number;
    escapeStagger: number;
    swirlSign: number;
    wanderFreq: number;
    wanderPhase: number;
}

/** Atlas geometry in camera-local units (x = screen right, y = screen up, z = toward the viewer). */
interface AtlasFrame {
    vertical: boolean;
    halfW: number;
    halfH: number;
    axisStartX: number;
    axisStartY: number;
    axisEndX: number;
    axisEndY: number;
    zig: number;
    depthAmp: number;
    ringCx: number;
    ringCy: number;
    ringRx: number;
    ringRz: number;
    ringTy: number;
    pivotY: number;
    /** Sphere radius, label block height, title glyph width and clearance, in local units at depth 0. */
    nodeR: number;
    labelH: number;
    glyphW: number;
    clearance: number;
    camDist: number;
    probeRadius: number;
}

function mulberry32(seed: number): () => number {
    let t = seed >>> 0;
    return () => {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

function clamp(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v));
}

export function createDefaultCameraBasis(viewportW = 1280, viewportH = 720): CameraBasis {
    return {
        posX: 0,
        posY: 0,
        posZ: 25,
        rightX: 1,
        rightY: 0,
        rightZ: 0,
        upX: 0,
        upY: 1,
        upZ: 0,
        fwdX: 0,
        fwdY: 0,
        fwdZ: -1,
        tanHalfFov: Math.tan((27 * Math.PI) / 180),
        aspect: Math.max(0.4, viewportW / Math.max(1, viewportH)),
        viewportW,
        viewportH,
    };
}

const DEFAULT_DOLLY: DollyFieldInput = { progress: 0, ndcX: 0, ndcY: 0 };

/** Stiffness of the node-box separation (per unit of overlap), against the layout springs (k = 3.2). */
const BOX_PUSH = 36;

/** Near spheres render up to ~20 % larger than at depth 0; ruler clearances allow for it. */
const RULER_PERSP_SLACK = 1.2;

/** A fixed screen rectangle (CSS px, viewport coordinates) that spheres keep away from. */
export interface ScreenObstacle {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

/** Blend between even (rank) spacing and true log spacing along the ruler. */
const LOG_BLEND_LANDSCAPE = 0.5;
const LOG_BLEND_PORTRAIT = 0.2;

/**
 * Scale-ordered 3D atlas motion system.
 *
 * Scale-bound modules sit on a 3D ruler running from the Planck length (10⁻³⁵ m) to the cosmic web (10²⁵ m),
 * alternating above/below the ruler and riding a slow depth wave. Scale-free modules orbit
 * on a tilted carousel above it. The pointer is a probe inside this space: the whole atlas
 * turns relative to it, nearby spheres lift toward the viewer, and the probe's position is
 * read out as a physical scale on the ruler. During the Home silence takeover, spheres
 * slingshot out past the lens as the 3D Fibonacci spiral fills the screen.
 */
export class Page1MotionSystem {
    private bodies: Body[] = [];
    private hoveredId: string | null = null;
    private obstacles: ScreenObstacle[] = [];
    /** Diameter (CSS px) of the resting spiral body, or 0 when the spiral is the mouse pointer. */
    private spiralRestPx = 0;
    private vertical = false;

    private probeActive = false;
    private probeNdcX = 0;
    private probeNdcY = 0;
    private probeStrength = 0;

    private yaw = 0;
    private waveTime = 0;
    private pitch = 0;

    /** Sorted (scaleOrder, t) knots for exponent <-> ruler mapping. */
    private knots: Array<{ e: number; t: number }> = [];
    private lastFrame: AtlasFrame | null = null;
    private lastCam: CameraBasis | null = null;
    private lastDolly = 0;
    private lastLocks = new Map<string, number>();
    private lastScreen = new Map<string, ScreenPoint>();

    initOrbits(ids: readonly string[], seed = 42, scaleInfo?: ReadonlyMap<string, ScaleInfo>): void {
        const rand = mulberry32(seed || 42);
        const n = Math.max(1, ids.length);

        const entries = ids.map((id, i) => {
            const info = scaleInfo?.get(id);
            return {
                id,
                scaleOrder: info?.scaleOrder ?? i,
                scaleFree: info?.scaleFree ?? false,
                labelChars: info?.labelChars ?? 10,
                order: i,
            };
        });
        const axisEntries = entries.filter((e) => !e.scaleFree).sort((a, b) => a.scaleOrder - b.scaleOrder || a.order - b.order);
        const freeEntries = entries.filter((e) => e.scaleFree);

        const nAxis = axisEntries.length;
        const minE = nAxis > 0 ? axisEntries[0].scaleOrder : 0;
        const maxE = nAxis > 0 ? axisEntries[nAxis - 1].scaleOrder : 1;
        const spanE = Math.max(1e-6, maxE - minE);
        const blend = this.vertical ? LOG_BLEND_PORTRAIT : LOG_BLEND_LANDSCAPE;

        const makeBody = (
            id: string,
            kind: Body['kind'],
            rank: number,
            t: number,
            scaleOrder: number,
            labelChars: number,
            i: number,
        ): Body => {
            const dispAz = (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.75;
            const rawDx = Math.cos(dispAz) + (rand() - 0.5) * 0.35;
            const rawDy = Math.sin(dispAz) + (rand() - 0.5) * 0.35;
            const dNorm = Math.hypot(rawDx, rawDy) || 1;
            const dir = i % 2 === 0 ? 1 : -1;
            return {
                id,
                kind,
                rank,
                t,
                scaleOrder,
                labelChars,
                x: 0,
                y: 0,
                z: 0,
                vx: 0,
                vy: 0,
                vz: 0,
                phase: rand() * Math.PI * 2,
                spinRate: dir * (0.28 + rand() * 0.25),
                hoverScale: 1,
                dispDirX: rawDx / dNorm,
                dispDirY: rawDy / dNorm,
                dispDirZ: (rand() - 0.5) * 0.6,
                escapeSpeed: 28.0 + rand() * 18.0,
                escapeZSpeed: 18.0 + rand() * 14.0,
                escapeStagger: (i / n) * 0.16 + rand() * 0.04,
                swirlSign: rand() > 0.5 ? 1 : -1,
                wanderFreq: 0.45 + rand() * 0.65,
                wanderPhase: rand() * Math.PI * 2,
            };
        };

        let i = 0;
        const axisBodies = axisEntries.map((e, rank) => {
            const rankT = nAxis > 1 ? rank / (nAxis - 1) : 0.5;
            const logT = (e.scaleOrder - minE) / spanE;
            const t = rankT * (1 - blend) + logT * blend;
            return makeBody(e.id, 'axis', rank, t, e.scaleOrder, e.labelChars, i++);
        });
        const freeBodies = freeEntries.map((e, rank) => makeBody(e.id, 'free', rank, 0.5, e.scaleOrder, e.labelChars, i++));

        this.bodies = [...axisBodies, ...freeBodies];
        this.knots = axisBodies.map((b) => ({ e: b.scaleOrder, t: b.t }));
        this.lastFrame = null;
    }

    /**
     * The Fibonacci spiral as a body of the atlas. On touch screens it rests at the heart of the
     * scale-free ring (a golden spiral is self-similar: the emblem of scale-free physics) and the
     * layout keeps other spheres off it. Pass 0 when the spiral is the mouse pointer instead.
     */
    setSpiralRestBody(diameterPx: number): void {
        this.spiralRestPx = Math.max(0, diameterPx);
    }

    /** Projected screen position and perspective scale of the spiral's resting place. */
    getSpiralRest(): { x: number; y: number; scale: number } | null {
        const f = this.lastFrame;
        const cam = this.lastCam;
        if (!f || !cam) return null;
        const r = this.rotate(f, f.ringCx, f.ringCy, 0);
        const w = this.toWorld(cam, r.x, r.y, r.z);
        const p = this.projectWorld(cam, w.x, w.y, w.z);
        return {
            x: (p.ndcX * 0.5 + 0.5) * cam.viewportW,
            y: (0.5 - p.ndcY * 0.5) * cam.viewportH,
            scale: clamp(24.0 / p.depth, 0.06, 4.2),
        };
    }

    /** Screen areas (e.g. the intro text) that the layout keeps clear of spheres and labels. */
    setObstacles(obstacles: ScreenObstacle[]): void {
        this.obstacles = obstacles.filter((o) => o.right > o.left && o.bottom > o.top);
    }

    setHoveredId(id: string | null): void {
        this.hoveredId = id;
    }

    /** Place the pointer probe in the atlas (normalized device coordinates). */
    setPointer(ndcX: number, ndcY: number): void {
        this.probeActive = true;
        this.probeNdcX = clamp(ndcX, -1, 1);
        this.probeNdcY = clamp(ndcY, -1, 1);
    }

    clearPointer(): void {
        this.probeActive = false;
    }

    isVertical(): boolean {
        return this.vertical;
    }

    /** Map a ruler position (0..1) to a log10 scale in metres. */
    exponentAt(t: number): number {
        const k = this.knots;
        if (k.length === 0) return 0;
        if (k.length === 1) return k[0].e;
        if (t <= k[0].t) return k[0].e;
        for (let i = 1; i < k.length; i++) {
            if (t <= k[i].t) {
                const span = Math.max(1e-6, k[i].t - k[i - 1].t);
                return k[i - 1].e + ((t - k[i - 1].t) / span) * (k[i].e - k[i - 1].e);
            }
        }
        return k[k.length - 1].e;
    }

    /** Map a log10 scale in metres to a ruler position (0..1). */
    tAt(exponent: number): number {
        const k = this.knots;
        if (k.length === 0) return 0.5;
        if (k.length === 1) return k[0].t;
        if (exponent <= k[0].e) return k[0].t;
        for (let i = 1; i < k.length; i++) {
            if (exponent <= k[i].e) {
                const span = Math.max(1e-6, k[i].e - k[i - 1].e);
                return k[i - 1].t + ((exponent - k[i - 1].e) / span) * (k[i].t - k[i - 1].t);
            }
        }
        return k[k.length - 1].t;
    }

    private computeFrame(cam: CameraBasis): AtlasFrame {
        const camDist = Math.hypot(cam.posX, cam.posY, cam.posZ) || 25;
        const halfH = camDist * cam.tanHalfFov;
        const halfW = halfH * cam.aspect;
        const pxU = (2 * halfH) / Math.max(1, cam.viewportH);
        const vertical = cam.aspect < 0.95;
        const hasFree = this.bodies.some((b) => b.kind === 'free');
        // Rendered node geometry, shared with ScaleAtlasHome so layout and DOM agree
        const m = nodeMetricsFor(cam.viewportW, cam.viewportH);
        const node = {
            nodeR: (m.spherePx / 2 + 4) * pxU,
            labelH: m.labelHPx * pxU,
            glyphW: m.glyphPx * pxU,
            clearance: 8 * pxU,
            camDist,
        };

        if (vertical) {
            const axisTop = hasFree ? -halfH * 0.03 : halfH * 0.6;
            return {
                vertical,
                halfW,
                halfH,
                axisStartX: 0,
                axisStartY: -halfH * 0.6,
                axisEndX: 0,
                axisEndY: axisTop,
                zig: Math.min(halfW * 0.42, 150 * pxU),
                depthAmp: 3.2,
                ringCx: 0,
                ringCy: halfH * 0.52,
                ringRx: Math.min(halfW * 0.62, 260 * pxU),
                ringRz: 3.0,
                ringTy: halfH * 0.14,
                pivotY: -halfH * 0.1,
                ...node,
                probeRadius: 120 * pxU,
            };
        }

        const axisY = hasFree ? -halfH * 0.3 : -halfH * 0.05;
        const axisHalf = Math.max(halfW * 0.45, (halfW - 150 * pxU) * 0.82);
        return {
            vertical,
            halfW,
            halfH,
            axisStartX: -axisHalf,
            axisStartY: axisY,
            axisEndX: axisHalf,
            axisEndY: axisY,
            zig: Math.min(halfH * 0.17, 86 * pxU),
            depthAmp: 5.0,
            ringCx: halfW * 0.16,
            ringCy: halfH * 0.32,
            ringRx: Math.min(halfW * 0.46, halfW - 260 * pxU),
            ringRz: 4.2,
            ringTy: halfH * 0.17,
            pivotY: (axisY + halfH * 0.32) * 0.5,
            ...node,
            probeRadius: 150 * pxU,
        };
    }

    /**
     * Projected screen-plane extent of a node (sphere + label below it), in local units at depth 0.
     * Uses the same perspective as the renderer, so near and far nodes are compared where they
     * actually land on screen.
     */
    private nodeBox(f: AtlasFrame, b: Body): { cx: number; halfW: number; top: number; bottom: number } {
        const pf = f.camDist / Math.max(6, f.camDist - b.z);
        const size = clamp(pf, 0.5, 2) * b.hoverScale;
        const r = f.nodeR * size;
        const halfW = Math.max(r, ((b.labelChars * f.glyphW) / 2 + 4 * (f.nodeR / 41)) * size);
        const cy = b.y * pf;
        return { cx: b.x * pf, halfW, top: cy + r, bottom: cy - r - f.labelH * size };
    }

    /** Rotate a local point about the atlas pivot by the current pointer-relative yaw/pitch. */
    private rotate(f: AtlasFrame, x: number, y: number, z: number): { x: number; y: number; z: number } {
        const py = y - f.pivotY;
        const cy = Math.cos(this.yaw);
        const sy = Math.sin(this.yaw);
        const x1 = x * cy + z * sy;
        const z1 = -x * sy + z * cy;
        const cp = Math.cos(this.pitch);
        const sp = Math.sin(this.pitch);
        const y2 = py * cp - z1 * sp;
        const z2 = py * sp + z1 * cp;
        return { x: x1, y: y2 + f.pivotY, z: z2 };
    }

    private toWorld(cam: CameraBasis, x: number, y: number, z: number): { x: number; y: number; z: number } {
        return {
            x: cam.rightX * x + cam.upX * y - cam.fwdX * z,
            y: cam.rightY * x + cam.upY * y - cam.fwdY * z,
            z: cam.rightZ * x + cam.upZ * y - cam.fwdZ * z,
        };
    }

    private projectWorld(cam: CameraBasis, wx: number, wy: number, wz: number): { ndcX: number; ndcY: number; depth: number } {
        const relX = wx - cam.posX;
        const relY = wy - cam.posY;
        const relZ = wz - cam.posZ;
        const camX = relX * cam.rightX + relY * cam.rightY + relZ * cam.rightZ;
        const camY = relX * cam.upX + relY * cam.upY + relZ * cam.upZ;
        const depth = Math.max(3.4, relX * cam.fwdX + relY * cam.fwdY + relZ * cam.fwdZ);
        const halfH = depth * cam.tanHalfFov;
        const halfW = halfH * cam.aspect;
        return { ndcX: camX / Math.max(1e-4, halfW), ndcY: camY / Math.max(1e-4, halfH), depth };
    }

    private projectLocal(cam: CameraBasis, f: AtlasFrame, x: number, y: number, z: number, rotate = true): ScreenPoint {
        const r = rotate ? this.rotate(f, x, y, z) : { x, y, z };
        const w = this.toWorld(cam, r.x, r.y, r.z);
        const p = this.projectWorld(cam, w.x, w.y, w.z);
        return { x: (p.ndcX * 0.5 + 0.5) * cam.viewportW, y: (0.5 - p.ndcY * 0.5) * cam.viewportH };
    }

    private axisPoint(f: AtlasFrame, t: number): { x: number; y: number } {
        return {
            x: f.axisStartX + (f.axisEndX - f.axisStartX) * t,
            y: f.axisStartY + (f.axisEndY - f.axisStartY) * t,
        };
    }

    /** The ruler is a slow travelling wave in depth; spheres ride it at their own scale position. */
    private axisDepth(f: AtlasFrame, t: number): number {
        return f.depthAmp * Math.sin(t * Math.PI * 2.3 + this.waveTime * 0.12);
    }

    private idealLocal(f: AtlasFrame, b: Body, elapsed: number, freeCount: number): { x: number; y: number; z: number } {
        if (b.kind === 'axis') {
            const p = this.axisPoint(f, b.t);
            const side = b.rank % 2 === 0 ? 1 : -1;
            const z = this.axisDepth(f, b.t);
            const breathe = 1 + 0.06 * Math.sin(elapsed * 0.4 + b.phase);
            if (f.vertical) {
                // Ruler is vertical: the label hangs below the sphere, so clear it by half the label width
                const halfLabel = Math.max(f.nodeR, (b.labelChars * f.glyphW) / 2) * RULER_PERSP_SLACK;
                const zig = Math.max(f.zig, halfLabel + f.clearance * 1.5) * breathe;
                return { x: p.x + side * zig, y: p.y, z };
            }
            // Ruler is horizontal: a sphere above it must lift its whole label clear of the line;
            // a sphere below only needs its own disc clear
            const above = (f.nodeR + f.labelH) * RULER_PERSP_SLACK + f.clearance * 1.5;
            const below = f.nodeR * RULER_PERSP_SLACK + f.clearance * 2.5;
            const zig = (side > 0 ? Math.max(f.zig, above) : Math.max(f.zig * 0.75, below)) * breathe;
            return { x: p.x, y: p.y + side * zig, z };
        }
        const phi = (b.rank / Math.max(1, freeCount)) * Math.PI * 2 + elapsed * 0.06;
        return {
            x: f.ringCx + f.ringRx * Math.cos(phi),
            y: f.ringCy - f.ringTy * Math.sin(phi),
            z: f.ringRz * Math.sin(phi),
        };
    }

    step(
        rawDt: number,
        elapsed: number,
        cam: CameraBasis,
        gravity: Readonly<GravityWaveState>,
        dolly: Readonly<DollyFieldInput> = DEFAULT_DOLLY,
    ): MotionNodeOutput[] {
        const dt = Math.min(0.05, Math.max(0.004, Number.isFinite(rawDt) ? rawDt : 1 / 60));
        const dollyProg = clamp(dolly.progress, 0, 1);

        const vertical = cam.aspect < 0.95;
        if (vertical !== this.vertical) {
            // Re-space the ruler for the new orientation, keeping the same bodies
            this.vertical = vertical;
            const blend = vertical ? LOG_BLEND_PORTRAIT : LOG_BLEND_LANDSCAPE;
            const axis = this.bodies.filter((b) => b.kind === 'axis');
            const nAxis = axis.length;
            if (nAxis > 0) {
                const minE = axis[0].scaleOrder;
                const spanE = Math.max(1e-6, axis[nAxis - 1].scaleOrder - minE);
                for (const b of axis) {
                    const rankT = nAxis > 1 ? b.rank / (nAxis - 1) : 0.5;
                    b.t = rankT * (1 - blend) + ((b.scaleOrder - minE) / spanE) * blend;
                }
                this.knots = axis.map((b) => ({ e: b.scaleOrder, t: b.t }));
            }
        }

        const f = this.computeFrame(cam);
        this.waveTime = elapsed;
        const firstFrame = this.lastFrame === null;
        const freeCount = this.bodies.filter((b) => b.kind === 'free').length;

        // Pointer-relative orientation: the atlas turns to face the probe, with a slow idle sway
        const probeOn = this.probeActive && dollyProg < 0.5;
        this.probeStrength += ((probeOn ? 1 : 0) - this.probeStrength) * (1 - Math.exp(-4 * dt));
        const px = probeOn ? this.probeNdcX : 0;
        const py = probeOn ? this.probeNdcY : 0;
        const targetYaw = (f.vertical ? 0.22 : 0.2) * px + 0.06 * Math.sin(elapsed * 0.05);
        const targetPitch = -(f.vertical ? 0.24 : 0.16) * py + 0.04 * Math.sin(elapsed * 0.037);
        const turnK = firstFrame ? 1 : 1 - Math.exp(-2.6 * dt);
        this.yaw += (targetYaw - this.yaw) * turnK;
        this.pitch += (targetPitch - this.pitch) * turnK;

        const probeX = this.probeNdcX * f.halfW;
        const probeY = this.probeNdcY * f.halfH;
        const activity = this.probeStrength * (0.6 + 0.4 * clamp(gravity.motionEnergy * 2, 0, 1));
        const locks = new Map<string, number>();

        // The first frame (and any layout reset) pre-relaxes for ~3 simulated seconds, so the very
        // first picture already has labels separated instead of snapping in over the next second
        // Obstacles in local units at depth 0 (y up), matching nodeBox's projected coordinates
        const pxToLocal = (2 * f.halfH) / Math.max(1, cam.viewportH);
        const obstacleBoxes = this.obstacles.map((o) => ({
            l: (o.left - cam.viewportW / 2) * pxToLocal,
            r: (o.right - cam.viewportW / 2) * pxToLocal,
            t: (cam.viewportH / 2 - o.top) * pxToLocal,
            b: (cam.viewportH / 2 - o.bottom) * pxToLocal,
        }));
        if (this.spiralRestPx > 0) {
            // The resting spiral is a body at the ring's centre: keep every sphere and label off it
            const c = this.rotate(f, f.ringCx, f.ringCy, 0);
            const half = (this.spiralRestPx / 2 + 6) * pxToLocal;
            obstacleBoxes.push({ l: c.x - half, r: c.x + half, t: c.y + half, b: c.y - half });
        }
        const relaxSteps = firstFrame ? 180 : 1;
        for (let pass = 0; pass < relaxSteps; pass++) {
        const stepDt = firstFrame ? 1 / 60 : dt;
        for (let i = 0; i < this.bodies.length; i++) {
            const b = this.bodies[i];
            const isHovered = this.hoveredId === b.id && dollyProg < 0.05;
            const base = this.idealLocal(f, b, elapsed, freeCount);
            const ideal = this.rotate(f, base.x, base.y, base.z);

            // The probe is a body in the same space: nearby spheres lift toward the viewer and lean in
            const pdx = ideal.x - probeX;
            const pdy = ideal.y - probeY;
            const near = Math.exp(-(pdx * pdx + pdy * pdy) / (f.probeRadius * f.probeRadius));
            const pull = near * activity;
            ideal.z += 3.2 * pull;
            ideal.x -= pdx * 0.14 * pull;
            ideal.y -= pdy * 0.14 * pull;
            locks.set(b.id, isHovered ? 1 : clamp(pull * 1.1, 0, 1));

            if (firstFrame && pass === 0) {
                b.x = ideal.x;
                b.y = ideal.y;
                b.z = ideal.z;
            }

            const kSpring = isHovered ? 0.6 : 3.2;
            // Ruler spheres hold their offset from the ruler firmly, so a crowded neighbour pushes
            // along the ruler (or moves a free-ring sphere) instead of shoving a label onto the line
            const kAcross = b.kind === 'axis' && !isHovered ? kSpring * 3.5 : kSpring;
            let ax = (ideal.x - b.x) * (f.vertical ? kAcross : kSpring);
            let ay = (ideal.y - b.y) * (f.vertical ? kSpring : kAcross);
            let az = (ideal.z - b.z) * kSpring;

            // Screen-plane separation of whole nodes: each is a box from the sphere's top down to the
            // bottom of its label, as wide as the wider of the two, scaled by its perspective
            const boxB = this.nodeBox(f, b);
            for (const ob of obstacleBoxes) {
                const ox = Math.min(boxB.cx + boxB.halfW, ob.r) - Math.max(boxB.cx - boxB.halfW, ob.l) + f.clearance;
                const oy = Math.min(boxB.top, ob.t) - Math.max(boxB.bottom, ob.b) + f.clearance;
                if (ox > 0 && oy > 0) {
                    if (ox < oy) ax += (boxB.cx < (ob.l + ob.r) / 2 ? -1 : 1) * ox * BOX_PUSH;
                    else ay += ((boxB.top + boxB.bottom) / 2 < (ob.t + ob.b) / 2 ? -1 : 1) * oy * BOX_PUSH;
                }
            }
            for (let j = 0; j < this.bodies.length; j++) {
                if (i === j) continue;
                const o = this.bodies[j];
                const dx = b.x - o.x;
                const dy = b.y - o.y;
                const boxO = this.nodeBox(f, o);
                const sdx = boxB.cx - boxO.cx;
                const ox = boxB.halfW + boxO.halfW + f.clearance - Math.abs(sdx);
                const oy = Math.min(boxB.top, boxO.top) - Math.max(boxB.bottom, boxO.bottom) + f.clearance;
                if (ox > 0 && oy > 0) {
                    // Resolve along the axis of least penetration, like a box collision
                    if (ox < oy) {
                        ax += (sdx !== 0 ? Math.sign(sdx) : i < j ? -1 : 1) * ox * BOX_PUSH;
                    } else {
                        const dc = (boxB.top + boxB.bottom) / 2 - (boxO.top + boxO.bottom) / 2;
                        ay += (dc !== 0 ? Math.sign(dc) : i < j ? -1 : 1) * oy * BOX_PUSH;
                    }
                }
                if (dollyProg > 0.01) {
                    const dz = b.z - o.z;
                    const d3 = Math.hypot(dx, dy, dz);
                    const minSep = 4.0 + dollyProg * 14.0;
                    if (d3 < minSep && d3 > 1e-5) {
                        const rep = ((minSep - d3) / d3) * (6.5 + dollyProg * 14.0);
                        ax += dx * rep;
                        ay += dy * rep;
                        az += dz * rep;
                    }
                }
            }

            const damp = Math.exp(-(isHovered ? 6.0 : 3.4) * stepDt);
            b.vx = (b.vx + ax * stepDt) * damp;
            b.vy = (b.vy + ay * stepDt) * damp;
            b.x += b.vx * stepDt;
            b.y += b.vy * stepDt;
            // Depth tracks the wave tightly (it carries the 3D read); only the dolly repulsion is dynamic
            b.vz = (b.vz + (az - (ideal.z - b.z) * kSpring) * stepDt) * damp;
            b.z += (ideal.z - b.z) * (1 - Math.exp(-8 * stepDt)) + b.vz * stepDt;

            const targetHover = isHovered ? 1.24 : 1.0;
            b.hoverScale += (targetHover - b.hoverScale) * (1 - Math.exp(-6.0 * stepDt));
        }
        }

        this.lastFrame = f;
        this.lastCam = cam;
        this.lastDolly = dollyProg;
        this.lastLocks = locks;

        const padX = clamp(62 / Math.max(320, cam.viewportW), 0.07, 0.18);
        const padTop = clamp(74 / Math.max(480, cam.viewportH), 0.1, 0.16);
        const padBot = clamp(78 / Math.max(480, cam.viewportH), 0.11, 0.17);
        const clampMix = Math.max(0, 1 - dollyProg * 3.0);

        const outputs = this.bodies.map((b) => {
            const isHovered = this.hoveredId === b.id && dollyProg < 0.05;
            const w = this.toWorld(cam, b.x, b.y, b.z);
            let wx = w.x;
            let wy = w.y;
            let wz = w.z;

            // Cinematic 3D zoom-out departure: staggered ease-in slingshot arcs sweep each sphere
            // outwards past the camera lens in X, Y, and Z while fading out (no blur).
            let departT = 0;
            if (dollyProg > 0.001) {
                const u = clamp((dollyProg - b.escapeStagger) / Math.max(0.1, 0.88 - b.escapeStagger), 0, 1);
                departT = u * u * (3 - 2 * u);
                const cinemaAccel = Math.pow(departT, 1.55);
                const arcSwirl = Math.sin(departT * Math.PI) * 5.2 * b.swirlSign;
                const wAngle = elapsed * b.wanderFreq + b.wanderPhase;
                // The camera dollies into the spiral, so every sphere streams outward away from the
                // spiral's position on screen (camera right/up), not from the screen centre
                let rx = b.x - dolly.ndcX * f.halfW;
                let ry = b.y - dolly.ndcY * f.halfH;
                const rl = Math.hypot(rx, ry);
                if (rl > 1e-3) {
                    rx /= rl;
                    ry /= rl;
                } else {
                    rx = b.dispDirX;
                    ry = b.dispDirY;
                }
                const curlR = -ry * arcSwirl + Math.sin(wAngle) * 2.2 * departT;
                const curlU = rx * arcSwirl + Math.cos(wAngle * 1.13) * 2.2 * departT;
                const radialOut = cinemaAccel * b.escapeSpeed;
                const zOut = cinemaAccel * b.escapeZSpeed;
                const outR = rx * radialOut + curlR;
                const outU = ry * radialOut + curlU;
                wx += cam.rightX * outR + cam.upX * outU - cam.fwdX * zOut;
                wy += cam.rightY * outR + cam.upY * outU - cam.fwdY * zOut;
                wz += cam.rightZ * outR + cam.upZ * outU + b.dispDirZ * radialOut - cam.fwdZ * zOut;
            }

            const p = this.projectWorld(cam, wx, wy, wz);
            const clampedX = clamp(p.ndcX, -1 + padX * 2, 1 - padX * 2);
            const clampedY = clamp(p.ndcY, -1 + padBot * 2, 1 - padTop * 2);
            const ndcX = p.ndcX + (clampedX - p.ndcX) * clampMix;
            const ndcY = p.ndcY + (clampedY - p.ndcY) * clampMix;

            const screenX = (ndcX * 0.5 + 0.5) * cam.viewportW;
            const screenY = (0.5 - ndcY * 0.5) * cam.viewportH;
            const perspScale = clamp(24.0 / p.depth, 0.06, 4.2) * b.hoverScale;

            const signalLock = locks.get(b.id) ?? 0;
            const depthNorm = clamp((32 - p.depth) / 12, 0, 1);
            const baseOpacity = clamp(0.74 + 0.26 * depthNorm + signalLock * 0.2, 0.28, 1);
            // Spheres dissolve completely as the Fibonacci spiral zoom takes over
            const u = clamp((dollyProg - 0.04) / 0.4, 0, 1);
            const spiralFade = 1 - u * u * (3 - 2 * u);
            const opacity = spiralFade <= 0 ? 0 : (isHovered ? 1.0 : baseOpacity) * spiralFade;
            const zIndex = isHovered ? 80 : Math.round(10 + (100 - clamp(p.depth, 5, 70)) * 0.8);

            return {
                id: b.id,
                worldX: wx,
                worldY: wy,
                worldZ: wz,
                screenX,
                screenY,
                camDepth: p.depth,
                scale: perspScale,
                opacity,
                blurPx: 0,
                zIndex,
                signalLock,
                spinPhase: b.phase + elapsed * b.spinRate,
            };
        });

        this.lastScreen = new Map(outputs.map((o) => [o.id, { x: o.screenX, y: o.screenY }]));
        return outputs;
    }

    /** Projected ruler, ticks, tethers and pointer read-out for the most recent step. */
    getGuides(): ScaleGuides | null {
        const f = this.lastFrame;
        const cam = this.lastCam;
        if (!f || !cam || this.knots.length === 0 || this.lastDolly > 0.6) return null;

        const axis: ScreenPoint[] = [];
        const SAMPLES = 40;
        for (let i = 0; i <= SAMPLES; i++) {
            const p = this.axisPoint(f, i / SAMPLES);
            axis.push(this.projectLocal(cam, f, p.x, p.y, this.axisDepth(f, i / SAMPLES)));
        }

        const minE = this.knots[0].e;
        const maxE = this.knots[this.knots.length - 1].e;
        const ticks: ScaleTick[] = [];
        const first = Math.ceil(minE / 5) * 5;
        for (let e = first; e <= maxE; e += 5) {
            const t = this.tAt(e);
            const p = this.axisPoint(f, t);
            ticks.push({ ...this.projectLocal(cam, f, p.x, p.y, this.axisDepth(f, t)), exponent: e, major: e % 10 === 0 });
        }

        const tethers: ScaleGuides['tethers'] = [];
        for (const b of this.bodies) {
            if (b.kind !== 'axis') continue;
            const from = this.lastScreen.get(b.id);
            if (!from) continue;
            const p = this.axisPoint(f, b.t);
            tethers.push({
                id: b.id,
                from,
                to: this.projectLocal(cam, f, p.x, p.y, this.axisDepth(f, b.t)),
                lock: this.lastLocks.get(b.id) ?? 0,
            });
        }

        let probe: ScaleGuides['probe'] = null;
        if (this.probeStrength > 0.02) {
            const at = {
                x: (this.probeNdcX * 0.5 + 0.5) * cam.viewportW,
                y: (0.5 - this.probeNdcY * 0.5) * cam.viewportH,
            };
            // Nearest point on the projected ruler polyline (continuous along each segment, so the
            // read-out exponent is not quantised to the sample count)
            let bestT = 0;
            let bestD = Infinity;
            let foot = axis[0];
            for (let i = 0; i < axis.length - 1; i++) {
                const a = axis[i];
                const b = axis[i + 1];
                const abx = b.x - a.x;
                const aby = b.y - a.y;
                const len2 = abx * abx + aby * aby;
                const u = len2 > 1e-9 ? clamp(((at.x - a.x) * abx + (at.y - a.y) * aby) / len2, 0, 1) : 0;
                const px = a.x + abx * u;
                const py = a.y + aby * u;
                const d = (px - at.x) ** 2 + (py - at.y) ** 2;
                if (d < bestD) {
                    bestD = d;
                    bestT = (i + u) / SAMPLES;
                    foot = { x: px, y: py };
                }
            }
            probe = { at, foot, exponent: this.exponentAt(bestT), strength: this.probeStrength };
        }

        let freeLabel: ScreenPoint | null = null;
        if (!f.vertical && this.bodies.some((b) => b.kind === 'free')) {
            freeLabel = this.projectLocal(cam, f, f.ringCx, f.ringCy + f.ringTy + f.halfH * 0.14, 0);
        }

        const nAxis = this.knots.length;
        return {
            vertical: f.vertical,
            axis,
            ticks,
            tethers,
            probe,
            freeLabel,
            minExponent: minE,
            maxExponent: maxE,
            startSide: 1,
            endSide: (nAxis - 1) % 2 === 0 ? 1 : -1,
        };
    }
}
