export interface WaveNodePlacement {
    id: string;
    xPct: number;
    yPct: number;
    phaseSec: number;
    floatPx: number;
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

/**
 * Generates an organic, shuffled spatial constellation for items over the 2D wave
 * using stratified jitter + pairwise elliptical repulsion so nothing overlaps
 * or sits under topbar / bottom whisper UI chrome.
 */
export function computeOrganicWaveLayout(
    ids: readonly string[],
    viewportWidth: number,
    viewportHeight: number,
    seed = 1,
): WaveNodePlacement[] {
    if (ids.length === 0) return [];

    const rand = mulberry32(seed || 1);
    const shuffled = [...ids];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        const tmp = shuffled[i];
        shuffled[i] = shuffled[j];
        shuffled[j] = tmp;
    }

    const aspect = Math.max(0.4, viewportWidth / Math.max(1, viewportHeight));
    let cols = 4;
    let rows = 3;
    let minX = 11;
    let maxX = 89;
    let minY = 17;
    let maxY = 82;
    let rx = 16;
    let ry = 14;

    if (aspect < 0.8) {
        cols = 2;
        rows = 6;
        minX = 24;
        maxX = 76;
        minY = 14;
        maxY = 86;
        rx = 34;
        ry = 10;
    } else if (aspect < 1.25) {
        cols = 3;
        rows = 4;
        minX = 15;
        maxX = 85;
        minY = 16;
        maxY = 83;
        rx = 22;
        ry = 13;
    }

    const cellW = (maxX - minX) / Math.max(1, cols - 1 || 1);
    const cellH = (maxY - minY) / Math.max(1, rows - 1 || 1);

    const nodes = shuffled.map((id, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols) % rows;
        const baseX = cols === 1 ? 50 : minX + col * cellW;
        const baseY = rows === 1 ? 50 : minY + row * cellH;
        const jitterX = (rand() - 0.5) * cellW * 0.58;
        const jitterY = (rand() - 0.5) * cellH * 0.58;
        return {
            id,
            xPct: Math.max(minX, Math.min(maxX, baseX + jitterX)),
            yPct: Math.max(minY, Math.min(maxY, baseY + jitterY)),
            phaseSec: rand() * 6,
            floatPx: 3 + rand() * 3,
        };
    });

    // Pairwise soft elliptical repulsion to guarantee clean visual spacing
    for (let iter = 0; iter < 24; iter++) {
        for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
                const a = nodes[i];
                const b = nodes[j];
                const dx = b.xPct - a.xPct;
                const dy = b.yPct - a.yPct;
                const nx = dx / rx;
                const ny = dy / ry;
                const d2 = nx * nx + ny * ny;
                if (d2 < 1.0) {
                    const dist = Math.sqrt(Math.max(1e-4, d2));
                    const push = (1.0 - dist) * 0.35;
                    const ux = d2 < 1e-4 ? Math.cos(i + j) : nx / dist;
                    const uy = d2 < 1e-4 ? Math.sin(i + j) : ny / dist;
                    const shiftX = ux * push * rx;
                    const shiftY = uy * push * ry;

                    a.xPct = Math.max(minX, Math.min(maxX, a.xPct - shiftX));
                    a.yPct = Math.max(minY, Math.min(maxY, a.yPct - shiftY));
                    b.xPct = Math.max(minX, Math.min(maxX, b.xPct + shiftX));
                    b.yPct = Math.max(minY, Math.min(maxY, b.yPct + shiftY));
                }
            }
        }
    }

    return nodes;
}

export interface NodeMorphState {
    tx: number;
    ty: number;
    rotateDeg: number;
    skewXDeg: number;
    scaleX: number;
    scaleY: number;
    radii: [number, number, number, number, number, number, number, number];
    borderRadius: string;
    chromaPx: number;
    energy: number;
}

/**
 * Computes broad, organic form-shifting deltas for a floating wave node
 * driven by nearby pointer coordinates and velocity. Decays smoothly to rest
 * when the pointer is distant or idle.
 */
export function computeNodeMorph(
    nodeX: number,
    nodeY: number,
    pointerX: number,
    pointerY: number,
    vx: number,
    vy: number,
    seedPhase = 0,
    radiusPx = 540,
    proximityScale = 1,
): NodeMorphState {
    const dx = nodeX - pointerX;
    const dy = nodeY - pointerY;
    const d = Math.hypot(dx, dy);
    const invR = 1 / Math.max(60, radiusPx);
    const prox = Math.max(0, Math.min(1, proximityScale)) * Math.exp(-(d * d) * 0.5 * invR * invR);
    const speedMag = Math.hypot(vx, vy);
    const speed = Math.min(1.25, speedMag / 26);
    const energy = Math.min(1.1, prox * (0.62 + speed * 0.68));

    const safeD = Math.max(1e-3, d);
    const nx = dx / safeD;
    const ny = dy / safeD;
    const dirVx = speedMag > 1e-3 ? vx / speedMag : 0;
    const dirVy = speedMag > 1e-3 ? vy / speedMag : 0;

    const rawTx = (nx * 9 + dirVx * 10 * speed) * energy;
    const rawTy = (ny * 7 + dirVy * 9 * speed) * energy;
    const tx = Math.max(-16, Math.min(16, rawTx));
    const ty = Math.max(-16, Math.min(16, rawTy));

    const sway = Math.sin(seedPhase * 1.7 + vx * 0.03 - vy * 0.025);
    const rawSkew = (vx * 0.22 + sway * 4.2) * energy;
    const rawRot = (vx * 0.16 - vy * 0.12 + sway * 3.8) * energy;
    const skewXDeg = Math.max(-6.5, Math.min(6.5, rawSkew));
    const rotateDeg = Math.max(-6, Math.min(6, rawRot));

    const scaleX = 1 + 0.1 * energy;
    const scaleY = 1 - 0.06 * energy;

    const clampNum = (val: number) => Math.max(2, Math.min(34, val));
    const waveA = Math.sin(seedPhase + vx * 0.035) * energy;
    const waveB = Math.cos(seedPhase * 1.3 + vy * 0.035) * energy;

    const radii: [number, number, number, number, number, number, number, number] = [
        clampNum(4 + energy * 18 + waveA * 9),
        clampNum(22 - energy * 13 + waveB * 8),
        clampNum(5 + energy * 18 - waveA * 8),
        clampNum(24 - energy * 15 - waveB * 9),
        clampNum(18 - energy * 11 + waveB * 7),
        clampNum(5 + energy * 16 - waveA * 8),
        clampNum(22 - energy * 13 - waveB * 7),
        clampNum(6 + energy * 17 + waveA * 8),
    ];

    const borderRadius = `${radii[0].toFixed(1)}px ${radii[1].toFixed(1)}px ${radii[2].toFixed(1)}px ${radii[3].toFixed(1)}px / ${radii[4].toFixed(1)}px ${radii[5].toFixed(1)}px ${radii[6].toFixed(1)}px ${radii[7].toFixed(1)}px`;
    const chromaPx = Math.max(0, Math.min(3.2, energy * (0.9 + speed * 1.6)));

    return {
        tx,
        ty,
        rotateDeg,
        skewXDeg,
        scaleX,
        scaleY,
        radii,
        borderRadius,
        chromaPx,
        energy,
    };
}
