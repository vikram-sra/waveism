import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import {
    METRES_PER_MPC,
    PLANCK_RD_MPC,
    ZEL_BOX,
    ZEL_GRID,
    mulberry32,
    soundHorizonDragMpc,
    zeldovichHessians,
    zeldovichJacobianDet,
    zeldovichPositions,
    zeldovichShellCrossingD,
} from '../../physics/cosmology';
import { COSMIC_MODES } from './cosmic.modes';

/** Explicit seed: keeps `?freeze` renders and tests deterministic. */
const SEED = 1970;
/** World-space half side of the periodic cube used by web and zeldovich. */
const HALF = 10;
const WEB_NODES = 24;
const WEB_GALAXIES = 3500;
const ZEL_COUNT = ZEL_GRID * ZEL_GRID * ZEL_GRID;
const BAO_CENTERS: ReadonlyArray<readonly [number, number, number]> = [
    [-6, 1, -4], [5, -2, 3], [0, 4, 6], [-4, -4, 4], [7, 3, -5],
];

const finiteOr = (v: number, fallback: number): number => (Number.isNaN(v) ? fallback : v);
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const wrapCube = (v: number): number => {
    const r = (v + HALF) % (2 * HALF);
    return (r < 0 ? r + 2 * HALF : r) - HALF;
};

export class CosmicScene implements SceneModule {
    readonly id = 'cosmic';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private group: THREE.Group | null = null;

    private modeId = 'web';
    private contrast = 0.7;
    private growth = 1.0; // D / D_sc
    private omegaM = 0.143;

    private webPoints: THREE.Points | null = null;
    private webAnchors: Float32Array | null = null;
    private webOffsets: Float32Array | null = null;

    private zelPoints: THREE.Points | null = null;
    private zelHessians: Float64Array | null = null;
    private zelOut: Float64Array | null = null;
    private zelDsc = 1;

    private baoShells: THREE.InstancedMesh | null = null;
    private readonly tmpMat = new THREE.Matrix4();

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        this.rebuild();
    }

    getModes(): ModeSpec[] {
        return COSMIC_MODES;
    }

    getActiveModeId(): string {
        return this.modeId;
    }

    setMode(modeId: string): void {
        const spec = COSMIC_MODES.find((m) => m.id === modeId);
        if (!spec) return;
        this.modeId = modeId;
        this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    setParam(value: number): void {
        this.applyParam(value);
        if (this.modeId === 'web') this.updateWebPositions();
        else if (this.modeId === 'zeldovich') this.updateZeldovich();
        else if (this.modeId === 'bao') this.updateBaoScale();
        this.ctx?.wake();
    }

    setTimeScale(): void {}

    reset(): void {
        const spec = COSMIC_MODES.find((m) => m.id === this.modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    getTelemetry(): TelemetryItem[] {
        if (this.modeId === 'web') {
            return [
                { label: 'Galaxies', value: '3,500' },
                { label: 'Clustering', value: `${(this.contrast * 100).toFixed(0)}%` },
            ];
        }
        if (this.modeId === 'zeldovich') {
            const g = this.growth;
            return [
                { label: 'D/D_sc', value: g.toFixed(2) },
                { label: 'Particles', value: ZEL_COUNT.toLocaleString('en-US') },
                {
                    label: 'Streams',
                    value: g < 1 ? 'single-stream' : g === 1 ? 'first shell crossing' : 'crossed (approx. invalid)',
                },
            ];
        }
        const rd = soundHorizonDragMpc(this.omegaM);
        return [
            { label: 'ω_m', value: this.omegaM.toFixed(3) },
            { label: 'r_d', value: `${rd.toFixed(0)} Mpc ≈ ${((rd * METRES_PER_MPC) / 1e24).toFixed(1)}×10²⁴ m` },
        ];
    }

    private applyParam(val: number): void {
        if (this.modeId === 'web') this.contrast = clamp(finiteOr(val, 70) / 100, 0, 1);
        else if (this.modeId === 'zeldovich') this.growth = clamp(finiteOr(val, 1), 0, 1.5);
        else if (this.modeId === 'bao') this.omegaM = clamp(finiteOr(val, 0.143), 0.1, 0.2);
    }

    private clear(): void {
        if (this.group && this.ctx) {
            this.ctx.scene.remove(this.group);
            this.registry.disposeGroup(this.group);
        }
        this.group = null;
        this.webPoints = null;
        this.webAnchors = null;
        this.webOffsets = null;
        this.zelPoints = null;
        this.zelHessians = null;
        this.zelOut = null;
        this.baoShells = null;
    }

    private updateWebPositions(): void {
        if (!this.webPoints || !this.webAnchors || !this.webOffsets) return;
        const attr = this.webPoints.geometry.attributes.position as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const spread = 1.0 - this.contrast * 0.86;
        for (let i = 0; i < arr.length; i++) {
            arr[i] = wrapCube(this.webAnchors[i] + this.webOffsets[i] * spread);
        }
        attr.needsUpdate = true;
    }

    private updateZeldovich(): void {
        if (!this.zelPoints || !this.zelHessians || !this.zelOut) return;
        const D = this.growth * this.zelDsc;
        const x = zeldovichPositions(D, SEED, this.zelOut);
        const geo = this.zelPoints.geometry;
        const pos = geo.attributes.position.array as Float32Array;
        const col = geo.attributes.color.array as Float32Array;
        const s = (2 * HALF) / ZEL_BOX;
        const lnMax = Math.log(40);
        for (let i = 0; i < ZEL_COUNT; i++) {
            const o = i * 3;
            pos[o] = x[o] * s - HALF;
            pos[o + 1] = x[o + 1] * s - HALF;
            pos[o + 2] = x[o + 2] * s - HALF;
            // ρ/ρ̄ = 1/|det(I − D·H)| (Zel'dovich density; diverges at caustics)
            const rho = 1 / Math.abs(zeldovichJacobianDet(this.zelHessians, D, i * 6));
            const v = clamp(Math.log(Math.max(rho, 1e-3)) / lnMax, 0, 1);
            col[o] = 0.06 + 0.8 * v;
            col[o + 1] = 0.16 + 0.8 * v;
            col[o + 2] = 0.36 + 0.64 * v;
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
    }

    private updateBaoScale(): void {
        if (!this.baoShells) return;
        const s = soundHorizonDragMpc(this.omegaM) / PLANCK_RD_MPC;
        BAO_CENTERS.forEach(([x, y, z], idx) => {
            this.tmpMat.makeScale(s, s, s).setPosition(x, y, z);
            this.baoShells?.setMatrixAt(idx, this.tmpMat);
        });
        this.baoShells.instanceMatrix.needsUpdate = true;
    }

    private cubeOutline(): THREE.LineSegments {
        const box = new THREE.BoxGeometry(2 * HALF, 2 * HALF, 2 * HALF);
        const edges = new THREE.EdgesGeometry(box);
        box.dispose(); // temporary source geometry, never added to the scene
        return new THREE.LineSegments(
            edges,
            new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.12 }),
        );
    }

    private buildWeb(g: THREE.Group): void {
        // Schematic web in a periodic cube (no preferred centre): seeded nodes joined to
        // nearest neighbours by minimum-image separation; galaxies scatter along the edges.
        const rand = mulberry32(SEED);
        const L = 2 * HALF;
        const nodes: number[] = [];
        for (let i = 0; i < WEB_NODES * 3; i++) nodes.push((rand() * 2 - 1) * HALF);
        const minImage = (a: number, b: number, axis: number): number => {
            let d = nodes[b * 3 + axis] - nodes[a * 3 + axis];
            if (d > HALF) d -= L;
            else if (d < -HALF) d += L;
            return d;
        };
        const edges: Array<[number, number]> = [];
        for (let i = 0; i < WEB_NODES; i++) {
            const near: Array<[number, number]> = [];
            for (let j = 0; j < WEB_NODES; j++) {
                if (j === i) continue;
                near.push([Math.hypot(minImage(i, j, 0), minImage(i, j, 1), minImage(i, j, 2)), j]);
            }
            near.sort((p, q) => p[0] - q[0]);
            for (let k = 0; k < 3; k++) {
                const j = near[k][1];
                if (!edges.some(([a, b]) => (a === j && b === i) || (a === i && b === j))) edges.push([i, j]);
            }
        }

        // Line pieces clipped to the cube: from each end along the minimum-image direction.
        const edgeVerts: number[] = [];
        const exitT = (p: number[], d: number[]): number => {
            let t = 1;
            for (let a = 0; a < 3; a++) {
                if (d[a] > 1e-9) t = Math.min(t, (HALF - p[a]) / d[a]);
                else if (d[a] < -1e-9) t = Math.min(t, (-HALF - p[a]) / d[a]);
            }
            return t;
        };
        const dirs: number[][] = [];
        for (const [a, b] of edges) {
            const d = [minImage(a, b, 0), minImage(a, b, 1), minImage(a, b, 2)];
            dirs.push(d);
            const pa = nodes.slice(a * 3, a * 3 + 3);
            const pb = nodes.slice(b * 3, b * 3 + 3);
            const ta = exitT(pa, d);
            edgeVerts.push(...pa, pa[0] + ta * d[0], pa[1] + ta * d[1], pa[2] + ta * d[2]);
            if (ta < 1) {
                const nd = [-d[0], -d[1], -d[2]];
                const tb = exitT(pb, nd);
                edgeVerts.push(...pb, pb[0] + tb * nd[0], pb[1] + tb * nd[1], pb[2] + tb * nd[2]);
            }
        }
        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgeVerts, 3));
        g.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.25 })));

        this.webAnchors = new Float32Array(WEB_GALAXIES * 3);
        this.webOffsets = new Float32Array(WEB_GALAXIES * 3);
        const col = new Float32Array(WEB_GALAXIES * 3);
        for (let i = 0; i < WEB_GALAXIES; i++) {
            const e = i % edges.length;
            const a = edges[e][0];
            const d = dirs[e];
            const t = (i * 0.6180339) % 1;
            for (let c = 0; c < 3; c++) {
                this.webAnchors[i * 3 + c] = wrapCube(nodes[a * 3 + c] + t * d[c]);
                this.webOffsets[i * 3 + c] = (rand() - 0.5) * 9;
            }
            col[i * 3] = 0.28 + 0.6 * t;
            col[i * 3 + 1] = 0.78;
            col[i * 3 + 2] = 0.98;
        }
        const pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WEB_GALAXIES * 3), 3));
        pGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        this.webPoints = new THREE.Points(
            pGeo,
            new THREE.PointsMaterial({ size: 0.2, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }),
        );
        this.updateWebPositions();
        g.add(this.webPoints, this.cubeOutline());
    }

    private buildZeldovich(g: THREE.Group): void {
        this.zelHessians = zeldovichHessians(SEED);
        this.zelDsc = zeldovichShellCrossingD(this.zelHessians);
        this.zelOut = new Float64Array(ZEL_COUNT * 3);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ZEL_COUNT * 3), 3));
        geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ZEL_COUNT * 3), 3));
        this.zelPoints = new THREE.Points(
            geo,
            new THREE.PointsMaterial({
                size: 0.16,
                vertexColors: true,
                transparent: true,
                opacity: 0.9,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
            }),
        );
        this.updateZeldovich();
        g.add(this.zelPoints, this.cubeOutline());
    }

    private buildBao(g: THREE.Group): void {
        const inst = new THREE.InstancedMesh(
            new THREE.SphereGeometry(5.5, 40, 28),
            new THREE.ShaderMaterial({
                uniforms: { uColor: { value: new THREE.Color(0x38bdf8) } },
                transparent: true,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
                vertexShader: /* glsl */ `
                    varying vec3 vN;
                    varying vec3 vV;
                    void main() {
                        vec4 p = vec4(position, 1.0);
                        vec3 n = normal;
                        #ifdef USE_INSTANCING
                        p = instanceMatrix * p;
                        n = mat3(instanceMatrix) * n;
                        #endif
                        vec4 mv = modelViewMatrix * p;
                        vN = normalize(normalMatrix * n);
                        vV = normalize(-mv.xyz);
                        gl_Position = projectionMatrix * mv;
                    }
                `,
                fragmentShader: /* glsl */ `
                    uniform vec3 uColor;
                    varying vec3 vN;
                    varying vec3 vV;
                    void main() {
                        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
                        float rim = pow(f, 3.0);
                        float w = max(fwidth(f), 1e-4);
                        float edge = smoothstep(0.9 - w, 0.9 + w, f);
                        gl_FragColor = vec4(uColor * (0.5 + rim), 0.04 + 0.5 * rim + 0.3 * edge);
                    }
                `,
            }),
            BAO_CENTERS.length,
        );
        this.baoShells = inst;
        this.updateBaoScale();
        g.add(inst);
    }

    private rebuild(): void {
        this.clear();
        if (!this.ctx) return;
        const g = new THREE.Group();
        if (this.modeId === 'web') this.buildWeb(g);
        else if (this.modeId === 'zeldovich') this.buildZeldovich(g);
        else this.buildBao(g);
        this.registry.trackGroup(g);
        this.group = g;
        this.ctx.scene.add(g);
    }

    update(): void {}

    isSettled(): boolean {
        return true;
    }

    dispose(): void {
        this.clear();
        this.ctx = null;
    }
}
