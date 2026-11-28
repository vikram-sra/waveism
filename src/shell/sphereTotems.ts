/**
 * Miniature spherical totem renderer porting all 12 signature patterns
 * from Waveism's original homepage (drawSymbol + ambient micro-field + particle aura)
 * into drifting slow-motion cosmic spheres.
 */

export const SPHERE_TOTEM_IDS = [
    'uncertainty',
    'quantum',
    'resonance',
    'wave_theory',
    'chaos',
    'arrow',
    'fabric',
    'blackhole',
    'wormhole',
    'spacetime',
    'expansion',
    'cosmic',
] as const;

/** Rendering detail for one sphere (tier drives the rim style). */
export interface SphereTotemStyle {
    tier?: 'established' | 'open_question' | 'waveism_metaphor';
}

function hexToRgb(hex: string): [number, number, number] {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? h.split('').map((ch) => ch + ch).join('') : h;
    const n = parseInt(full, 16);
    return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 221, 255];
}

const rgba = ([r, g, b]: [number, number, number], a: number) => `rgba(${r},${g},${b},${a.toFixed(3)})`;
const mixWhite = ([r, g, b]: [number, number, number], k: number): [number, number, number] => [
    Math.round(r + (255 - r) * k),
    Math.round(g + (255 - g) * k),
    Math.round(b + (255 - b) * k),
];

/**
 * Draws one home-atlas sphere: a lit glass body tinted by the module accent, the module's
 * animated neon symbol inside it, and a specular glass highlight on top. All lengths scale with
 * `size`, so the same drawing stays crisp when rendered at a higher resolution and scaled down.
 */
export function drawSphereTotem(
    c: CanvasRenderingContext2D,
    id: string,
    color: string,
    size: number,
    t: number,
    signalLock = 0,
    style: SphereTotemStyle = {},
): void {
    const half = size * 0.5;
    const u = size / 74; // 1 unit = 1 px of the original 74 px sphere
    const r = half - 1.5 * u;
    const s = size * 0.3;
    const rgb = hexToRgb(color);
    const lock = Math.max(0, Math.min(1, signalLock));

    c.clearRect(0, 0, size, size);
    c.save();
    c.translate(half, half);

    // ── Glass body ────────────────────────────────────────────────────────────
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fillStyle = '#04080f';
    c.fill();

    // Key light from the upper left, tinted by the accent
    const key = c.createRadialGradient(-0.38 * r, -0.42 * r, 0.04 * r, 0, 0, r * 1.05);
    key.addColorStop(0, rgba(mixWhite(rgb, 0.35), 0.42 + lock * 0.12));
    key.addColorStop(0.38, rgba(rgb, 0.16 + lock * 0.06));
    key.addColorStop(1, rgba([2, 5, 12], 0));
    c.fillStyle = key;
    c.fill();

    // Back-light bouncing in from the lower right
    const bounce = c.createRadialGradient(0.5 * r, 0.62 * r, 0, 0.5 * r, 0.62 * r, 0.75 * r);
    bounce.addColorStop(0, rgba(rgb, 0.26 + lock * 0.1));
    bounce.addColorStop(1, rgba(rgb, 0));
    c.fillStyle = bounce;
    c.fill();

    // Limb darkening gives the disc volume
    const limb = c.createRadialGradient(0, 0, 0.55 * r, 0, 0, r);
    limb.addColorStop(0, 'rgba(0,0,0,0)');
    limb.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = limb;
    c.fill();

    // ── Interior: clipped to the glass ─────────────────────────────────────────
    c.save();
    c.beginPath();
    c.arc(0, 0, r - 0.5 * u, 0, Math.PI * 2);
    c.clip();

    // Tumbling meridian & equator rings (depth cue)
    c.strokeStyle = rgba(rgb, 0.16 + lock * 0.14);
    c.lineWidth = 0.7 * u;
    const globeR = r * 0.9;
    const tiltA = t * 0.65;
    const tiltB = t * 0.48 + 1.1;
    c.beginPath();
    c.ellipse(0, 0, globeR, Math.max(1.5 * u, Math.abs(Math.cos(tiltA)) * globeR), tiltA * 0.35, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.ellipse(0, 0, Math.max(1.5 * u, Math.abs(Math.sin(tiltB)) * globeR), globeR, -tiltB * 0.25, 0, Math.PI * 2);
    c.stroke();

    // Orbiting micro-aura particles
    c.fillStyle = rgba(mixWhite(rgb, 0.3), 1);
    for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + t * 0.55;
        const dist = s * (1.12 + Math.sin(t * 1.4 + i) * 0.08);
        c.globalAlpha = 0.28 + lock * 0.25 + Math.sin(t * 2 + i) * 0.08;
        c.beginPath();
        c.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, 1.05 * u, 0, Math.PI * 2);
        c.fill();
    }
    c.globalAlpha = 1;

    // Neon symbol: coloured glow tube, then a bright thin core
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.save();
    c.shadowColor = rgba(rgb, 0.9);
    c.shadowBlur = (6 + lock * 5) * u;
    c.globalAlpha = 0.95;
    renderOriginalSymbol(c, id, color, s, t, 1.6 * u, u);
    c.restore();
    c.save();
    c.globalAlpha = 0.85;
    renderOriginalSymbol(c, id, rgba(mixWhite(rgb, 0.65), 1), s, t, 0.6 * u, u);
    c.restore();

    c.restore(); // end clip

    // ── Glass surface ─────────────────────────────────────────────────────────
    // Fresnel rim: brighter toward the edge
    const fresnel = c.createRadialGradient(0, 0, 0.8 * r, 0, 0, r);
    fresnel.addColorStop(0, rgba(rgb, 0));
    fresnel.addColorStop(1, rgba(mixWhite(rgb, 0.2), 0.32 + lock * 0.25));
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fillStyle = fresnel;
    c.fill();

    // Specular highlight: soft window reflection plus a small hot spot
    c.save();
    c.translate(-0.36 * r, -0.44 * r);
    c.rotate(-0.55);
    const spec = c.createRadialGradient(0, 0, 0, 0, 0, 0.42 * r);
    spec.addColorStop(0, 'rgba(255,255,255,0.42)');
    spec.addColorStop(0.55, 'rgba(255,255,255,0.10)');
    spec.addColorStop(1, 'rgba(255,255,255,0)');
    c.scale(1, 0.52);
    c.beginPath();
    c.arc(0, 0, 0.42 * r, 0, Math.PI * 2);
    c.fillStyle = spec;
    c.fill();
    c.restore();
    const hot = c.createRadialGradient(-0.44 * r, -0.5 * r, 0, -0.44 * r, -0.5 * r, 0.09 * r);
    hot.addColorStop(0, 'rgba(255,255,255,0.9)');
    hot.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = hot;
    c.beginPath();
    c.arc(-0.44 * r, -0.5 * r, 0.09 * r, 0, Math.PI * 2);
    c.fill();

    // Thin lower-edge reflection
    c.beginPath();
    c.arc(0, 0, r * 0.9, Math.PI * 0.18, Math.PI * 0.82);
    c.strokeStyle = 'rgba(255,255,255,0.10)';
    c.lineWidth = 1 * u;
    c.stroke();

    // Rim line: solid for established physics, dashed for open questions
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.strokeStyle = rgba(mixWhite(rgb, 0.15 + lock * 0.3), 0.55 + lock * 0.4);
    c.lineWidth = 1.1 * u;
    if (style.tier === 'open_question') c.setLineDash([4 * u, 3.2 * u]);
    c.stroke();
    c.setLineDash([]);

    c.restore();
}

/** Clifford attractor x' = sin(a·y) + c·cos(a·x), y' = sin(b·x) + d·cos(b·y); |x| ≤ 2, |y| ≤ 1.7. */
function drawCliffordCloud(c: CanvasRenderingContext2D, s: number, strokeWidth: number, u: number): void {
    const ca = -1.4;
    const cb = 1.6;
    const cc = 1.0;
    const cd = 0.7;
    let cx = 0.1;
    let cy = 0.1;
    const k = (s * 0.92) / 2;
    const dot = Math.max(0.45 * u, strokeWidth * 0.5);
    const prevAlpha = c.globalAlpha;
    c.globalAlpha = prevAlpha * 0.75;
    for (let i = 0; i < 1600; i++) {
        const nx = Math.sin(ca * cy) + cc * Math.cos(ca * cx);
        const ny = Math.sin(cb * cx) + cd * Math.cos(cb * cy);
        cx = nx;
        cy = ny;
        if (i < 20) continue; // skip the transient before the orbit settles on the attractor
        c.fillRect(cx * k - dot / 2, cy * k - dot / 2, dot, dot);
    }
    c.globalAlpha = prevAlpha;
}

const chaosCache = new Map<string, { canvas: HTMLCanvasElement; half: number }>();

function chaosCloud(color: string, s: number, strokeWidth: number, u: number): { canvas: HTMLCanvasElement; half: number } | null {
    if (typeof document === 'undefined') return null;
    const key = `${color}|${s.toFixed(2)}|${strokeWidth.toFixed(3)}`;
    const hit = chaosCache.get(key);
    if (hit) return hit;
    const half = s * 1.1;
    const res = 2; // bitmap px per CSS px (covers dpr ≤ 2 at the supersampled size)
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.ceil(half * 2 * res);
    const cc = canvas.getContext('2d');
    if (!cc) return null;
    cc.setTransform(res, 0, 0, res, half * res, half * res);
    cc.fillStyle = color;
    drawCliffordCloud(cc, s, strokeWidth, u);
    if (chaosCache.size > 8) chaosCache.clear();
    const entry = { canvas, half };
    chaosCache.set(key, entry);
    return entry;
}

function renderOriginalSymbol(
    c: CanvasRenderingContext2D,
    id: string,
    color: string,
    s: number,
    t: number,
    strokeWidth: number,
    u = 1,
): void {
    c.strokeStyle = color;
    c.fillStyle = color;
    c.lineWidth = strokeWidth;

    switch (id) {
        case 'wave_theory': {
            for (let i = -2; i <= 2; i++) {
                c.beginPath();
                c.setLineDash(i % 2 === 0 ? [] : [3 * u, 3 * u]);
                for (let y = -s; y <= s; y += 2 * u) {
                    const x = i * (s * 0.26) + Math.sin(y * 0.18 - t * 2.6) * (s * 0.16);
                    if (y === -s) c.moveTo(x, y);
                    else c.lineTo(x, y);
                }
                c.stroke();
            }
            c.setLineDash([]);
            break;
        }

        case 'fabric': {
            c.save();
            c.rotate(t * 0.35);
            c.beginPath();
            c.rect(-s * 0.4, -s * 0.4, s * 0.8, s * 0.8);
            c.stroke();
            c.rotate(-t * 0.6);
            c.beginPath();
            c.rect(-s * 0.72, -s * 0.72, s * 1.44, s * 1.44);
            c.stroke();
            c.beginPath();
            c.setLineDash([2 * u, 3 * u]);
            c.moveTo(-s * 0.4, -s * 0.4);
            c.lineTo(-s * 0.72, -s * 0.72);
            c.moveTo(s * 0.4, -s * 0.4);
            c.lineTo(s * 0.72, -s * 0.72);
            c.moveTo(s * 0.4, s * 0.4);
            c.lineTo(s * 0.72, s * 0.72);
            c.moveTo(-s * 0.4, s * 0.4);
            c.lineTo(-s * 0.72, s * 0.72);
            c.stroke();
            c.setLineDash([]);
            c.restore();
            break;
        }

        case 'chaos': {
            // Clifford attractor drawn as a point cloud, cached as a bitmap per colour/size and slowly
            // rotated (recomputing ~1,600 points twice per redraw was the costliest sphere draw)
            c.save();
            c.rotate(t * 0.12);
            const cached = chaosCloud(color, s, strokeWidth, u);
            if (cached) {
                c.drawImage(cached.canvas, -cached.half, -cached.half, cached.half * 2, cached.half * 2);
            } else {
                drawCliffordCloud(c, s, strokeWidth, u);
            }
            c.restore();
            break;
        }

        case 'spacetime': {
            c.beginPath();
            c.moveTo(-s * 0.62, -s * 0.82);
            c.lineTo(s * 0.62, -s * 0.82);
            c.lineTo(0, 0);
            c.lineTo(s * 0.62, s * 0.82);
            c.lineTo(-s * 0.62, s * 0.82);
            c.lineTo(0, 0);
            c.closePath();
            c.stroke();

            const sPos = Math.sin(t * 1.4) * (s * 0.72);
            c.save();
            c.strokeStyle = '#ffffff';
            c.lineWidth = Math.max(0.6 * u, strokeWidth * 0.7);
            c.beginPath();
            c.moveTo(-s * 0.42, sPos);
            c.lineTo(s * 0.42, sPos);
            c.stroke();
            c.restore();
            break;
        }

        case 'blackhole': {
            c.save();
            c.fillStyle = '#02040a';
            c.beginPath();
            c.arc(0, 0, s * 0.44, 0, Math.PI * 2);
            c.fill();
            c.stroke();
            for (let i = 0; i < 3; i++) {
                const phase = t * 1.6 + i * 2.09;
                c.beginPath();
                c.ellipse(0, 0, s * (0.98 + Math.sin(phase) * 0.08), s * 0.24, phase, 0, Math.PI * 2);
                c.stroke();
            }
            c.restore();
            break;
        }

        case 'expansion': {
            c.save();
            c.rotate(t * 0.32);
            for (let i = 0; i < 12; i++) {
                c.rotate(Math.PI / 6);
                const len = s * (0.58 + Math.sin(t * 2.2 + i) * 0.2);
                c.beginPath();
                c.moveTo(0, 0);
                c.lineTo(0, -len);
                c.stroke();
                c.beginPath();
                c.arc(0, -len, 1.4 * u, 0, Math.PI * 2);
                c.fill();
            }
            c.restore();
            c.beginPath();
            c.arc(0, 0, s * (0.3 + Math.sin(t * 3.2) * 0.08), 0, Math.PI * 2);
            c.stroke();
            break;
        }

        case 'wormhole': {
            const prevAlpha = c.globalAlpha;
            for (let i = 0; i < 6; i++) {
                c.beginPath();
                c.globalAlpha = prevAlpha * (1 - i / 6.5);
                const rot = t * (i % 2 ? 0.7 : -0.7) * (1 + i * 0.18);
                c.ellipse(0, 0, s * (0.18 + i * 0.15), s * (0.07 + i * 0.06), rot, 0, Math.PI * 2);
                c.stroke();
            }
            c.globalAlpha = prevAlpha;
            break;
        }

        case 'quantum': {
            c.beginPath();
            c.arc(0, 0, 3.2 * u, 0, Math.PI * 2);
            c.fill();
            for (let i = 0; i < 3; i++) {
                c.beginPath();
                c.ellipse(0, 0, s * 0.95, s * 0.32, t * 1.5 + i * (Math.PI / 1.5), 0, Math.PI * 2);
                c.stroke();
            }
            break;
        }

        case 'uncertainty': {
            c.save();
            const jx = Math.sin(t * 9.7) * Math.cos(t * 5.3) > 0.75 ? Math.sin(t * 23) * 2.5 * u : 0;
            const jy = Math.cos(t * 8.1) * Math.sin(t * 6.7) > 0.75 ? Math.cos(t * 19) * 2.5 * u : 0;
            c.translate(jx, jy);
            c.beginPath();
            c.rect(-s * 0.62, -s * 0.62, s * 1.24, s * 1.24);
            c.stroke();
            c.setLineDash([3 * u, 3 * u]);
            c.beginPath();
            c.moveTo(-s * 0.62, -s * 0.62);
            c.lineTo(s * 0.62, s * 0.62);
            c.moveTo(s * 0.62, -s * 0.62);
            c.lineTo(-s * 0.62, s * 0.62);
            c.stroke();
            c.setLineDash([]);
            c.restore();
            break;
        }

        case 'resonance': {
            c.beginPath();
            for (let deg = 0; deg <= 360; deg += 6) {
                const rad = (deg * Math.PI) / 180;
                const r = s * 0.76 + Math.sin(rad * 10 + t * 3.4) * (s * 0.16);
                const x = Math.cos(rad) * r;
                const y = Math.sin(rad) * r;
                if (deg === 0) c.moveTo(x, y);
                else c.lineTo(x, y);
            }
            c.closePath();
            c.stroke();
            c.setLineDash([2 * u, 4 * u]);
            c.beginPath();
            c.arc(0, 0, s * 0.42, 0, Math.PI * 2);
            c.stroke();
            c.setLineDash([]);
            break;
        }

        case 'arrow': {
            c.beginPath();
            for (let i = 0; i < 24; i++) {
                const ang = (i / 24) * Math.PI * 2 + t * 0.35;
                const len = s * (0.62 + 0.32 * Math.abs(Math.sin(i * 12.7 + t * 0.9)));
                c.moveTo(Math.cos(ang) * (len * 0.76), Math.sin(ang) * (len * 0.76));
                c.lineTo(Math.cos(ang) * len, Math.sin(ang) * len);
            }
            c.stroke();
            c.beginPath();
            c.moveTo(-s * 0.48, 0);
            c.lineTo(s * 0.48, 0);
            c.lineTo(s * 0.28, -s * 0.2);
            c.moveTo(s * 0.48, 0);
            c.lineTo(s * 0.28, s * 0.2);
            c.stroke();
            break;
        }

        case 'cosmic':
        default: {
            c.save();
            c.rotate(t * 0.18);
            for (let i = 0; i < 6; i++) {
                c.rotate(Math.PI / 3);
                c.beginPath();
                c.moveTo(0, 0);
                c.bezierCurveTo(s * 0.4, s * 0.32, s * 0.7, -s * 0.32, s * 0.98, 0);
                c.stroke();
            }
            c.beginPath();
            c.arc(0, 0, s * 0.24, 0, Math.PI * 2);
            c.stroke();
            c.restore();
            break;
        }
    }
}
