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

export function drawSphereTotem(
    c: CanvasRenderingContext2D,
    id: string,
    color: string,
    size: number,
    t: number,
    signalLock = 0,
): void {
    const half = size * 0.5;
    const s = size * 0.32;

    c.clearRect(0, 0, size, size);
    c.save();
    c.translate(half, half);

    // 0. Subtle 3D tumbling spherical meridian & equator rings (3D volume kinetic depth cue)
    const globeR = half * 0.88;
    c.save();
    c.strokeStyle = color;
    c.lineWidth = 0.75;
    c.globalAlpha = 0.15 + signalLock * 0.14;
    const tiltA = t * 0.65;
    const tiltB = t * 0.48 + 1.1;
    c.beginPath();
    c.ellipse(0, 0, globeR, Math.max(1.5, Math.abs(Math.cos(tiltA)) * globeR), tiltA * 0.35, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.ellipse(0, 0, Math.max(1.5, Math.abs(Math.sin(tiltB)) * globeR), globeR, -tiltB * 0.25, 0, Math.PI * 2);
    c.stroke();
    c.restore();

    // 1. Orbiting micro-aura particles (from original drawTotem)
    c.fillStyle = color;
    for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + t * 0.55;
        const dist = s * (1.02 + Math.sin(t * 1.4 + i) * 0.08);
        c.globalAlpha = 0.22 + signalLock * 0.25 + Math.sin(t * 2 + i) * 0.08;
        c.beginPath();
        c.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, 1.15, 0, Math.PI * 2);
        c.fill();
    }

    // 2. Soft outer halo pass + crisp primary pass of original homepage symbol
    c.lineCap = 'round';
    c.lineJoin = 'round';

    c.save();
    c.globalAlpha = 0.22 + signalLock * 0.2;
    renderOriginalSymbol(c, id, color, s, t, 3.6);
    c.restore();

    c.save();
    c.globalAlpha = 0.92;
    renderOriginalSymbol(c, id, color, s, t, 1.45);
    c.restore();

    c.restore();
}

function renderOriginalSymbol(
    c: CanvasRenderingContext2D,
    id: string,
    color: string,
    s: number,
    t: number,
    strokeWidth: number,
): void {
    c.strokeStyle = color;
    c.fillStyle = color;
    c.lineWidth = strokeWidth;

    switch (id) {
        case 'wave_theory': {
            for (let i = -2; i <= 2; i++) {
                c.beginPath();
                c.setLineDash(i % 2 === 0 ? [] : [3, 3]);
                for (let y = -s; y <= s; y += 3) {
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
            c.setLineDash([2, 3]);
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
            c.beginPath();
            const ca = -1.4 + Math.sin(t * 0.22) * 0.28;
            const cb = 1.6;
            const cc = 1.0;
            const cd = 0.7;
            let cx = 0.1;
            let cy = 0.1;
            for (let i = 0; i < 85; i++) {
                const nx = Math.sin(ca * cy) - Math.cos(cb * cx);
                const ny = Math.sin(cc * cx) - Math.cos(cd * cy);
                cx = nx;
                cy = ny;
                if (i === 0) c.moveTo(cx * s * 0.46, cy * s * 0.46);
                else c.lineTo(cx * s * 0.46, cy * s * 0.46);
            }
            c.stroke();
            c.beginPath();
            c.arc(0, 0, 2.2, 0, Math.PI * 2);
            c.fill();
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
            c.lineWidth = 1;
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
                c.arc(0, -len, 1.4, 0, Math.PI * 2);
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
            c.arc(0, 0, 3.2, 0, Math.PI * 2);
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
            const jx = Math.sin(t * 9.7) * Math.cos(t * 5.3) > 0.75 ? Math.sin(t * 23) * 2.5 : 0;
            const jy = Math.cos(t * 8.1) * Math.sin(t * 6.7) > 0.75 ? Math.cos(t * 19) * 2.5 : 0;
            c.translate(jx, jy);
            c.beginPath();
            c.rect(-s * 0.62, -s * 0.62, s * 1.24, s * 1.24);
            c.stroke();
            c.setLineDash([3, 3]);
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
            c.setLineDash([2, 4]);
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
