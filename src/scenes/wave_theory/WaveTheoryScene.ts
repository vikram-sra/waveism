import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { EpistemicTier, ModeSpec, TelemetryItem } from '../../ontology/types';
import { KG_MODES, KG_MODE_COUNT, KG_MU } from '../../physics/fieldModes';
import { HamiltonianDagSystem, ONTOLOGY_NODES } from '../../physics/hamiltonian';
import {
    PILOT_SAMPLE_EVERY,
    PILOT_STEPS,
    PILOT_TRAJECTORIES,
    PILOT_T_END,
    countCrossings,
    fringeSpacing,
    integrateTrajectories,
    quantileSeeds,
    twoSlitCenters,
    twoSlitDensity,
} from '../../physics/pilotWave';
import { WAVE_THEORY_MODES } from './wave_theory.modes';

const DAMPING = 0.15;
const QFT_HEIGHT = 0.25; // display scale for ⟨φ⟩ (render only)
// Bohmian space-time diagram: x ∈ [−36, 36] → 32 world units, t ∈ [0, T] → z ∈ [−14, 14]
const BX = 36;
const SX = 16 / BX;
const SZ = 28 / PILOT_T_END;
const RHO_HEIGHT = 18;
const REVEAL_RATE = 4; // trajectory reveal, units of t per second
const ROWS = Math.floor(PILOT_STEPS / PILOT_SAMPLE_EVERY) + 1;

/** Line style per edge tier: solid / amber / faint magenta. */
const TIER_STYLE: Array<[EpistemicTier, number, number]> = [
    ['established', 0x38bdf8, 0.8],
    ['open_question', 0xfbbf24, 0.6],
    ['waveism_metaphor', 0xe879f9, 0.22],
];

const CONTOUR_FRAG = /* glsl */ `
    precision highp float;
    varying float vH;
    varying float vC;
    void main() {
        float w = abs(fract(vH * 1.6 - 0.5) - 0.5) / max(fwidth(vH * 1.6), 1e-4);
        float iso = 1.0 - smoothstep(0.0, 1.35, w);
        vec3 col = mix(vec3(0.06, 0.04, 0.16), vec3(0.91, 0.47, 0.98), clamp(vC, 0.0, 1.0));
        col += vec3(0.35, 0.9, 1.0) * iso * 0.6;
        gl_FragColor = vec4(col, 0.9);
    }
`;

/**
 * Concept-graph layout (InstancedMesh + 3 tiered LineSegments), a Klein–Gordon coherent-state
 * surface for QFT, and a de Broglie–Bohm two-slit ρ(x,t) diagram with RK4 trajectories.
 */
export class WaveTheoryScene implements SceneModule {
    readonly id = 'wave_theory';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private group: THREE.Group | null = null;

    private modeId = 'topology';
    private lambda = 1.0;
    private qftAmp = 0.55;
    private slitD = 10;
    private timeScale = 1.0;
    private fieldTime = 0;
    private reveal = 0;
    private crossings = 0;

    private readonly dag = new HamiltonianDagSystem();
    private nodeInst: THREE.InstancedMesh | null = null;
    private edgeLines: Array<{ line: THREE.LineSegments; edges: Array<[number, number]> }> = [];
    private trajLines: THREE.LineSegments | null = null;
    private readonly dummyMat = new THREE.Matrix4();
    private readonly dummyScale = new THREE.Vector3();
    private readonly dummyPos = new THREE.Vector3();
    private readonly dummyQuat = new THREE.Quaternion();

    private readonly uniforms = {
        uTime: { value: 0 },
        uAmp: { value: 0.55 },
        uD: { value: 10 },
        uK: { value: KG_MODES.map((m) => new THREE.Vector4(m.kx, m.kz, m.omega, m.c)) },
        uTheta: { value: KG_MODES.map((m) => m.theta) },
    };

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        this.rebuild();
    }

    getModes(): ModeSpec[] {
        return WAVE_THEORY_MODES;
    }

    getActiveModeId(): string {
        return this.modeId;
    }

    setMode(modeId: string): void {
        if (!WAVE_THEORY_MODES.some((m) => m.id === modeId)) return;
        this.modeId = modeId;
        this.rebuild();
        this.applyParam(this.spec().slider.defaultValue);
        this.ctx?.wake();
    }

    setParam(value: number): void {
        this.applyParam(value);
        this.ctx?.wake();
    }

    setTimeScale(scale: number): void {
        this.timeScale = Number.isFinite(scale) ? Math.max(0.1, Math.min(3.0, scale)) : 1.0;
        this.ctx?.wake();
    }

    reset(): void {
        this.fieldTime = 0;
        this.uniforms.uTime.value = 0;
        this.rebuild();
        this.applyParam(this.spec().slider.defaultValue);
        this.ctx?.wake();
    }

    getTelemetry(): TelemetryItem[] {
        if (this.modeId === 'topology') {
            return [
                { label: 'E_layout', value: this.dag.totalEnergy(this.lambda).toFixed(1) },
                { label: 'Dissipated', value: `${(this.dag.dissipatedFraction(this.lambda) * 100).toFixed(1)}%` },
            ];
        }
        if (this.modeId === 'qft') {
            return [
                { label: 'Modes', value: String(KG_MODE_COUNT) },
                { label: 'ω_min = μ', value: KG_MU.toFixed(2) },
                { label: '|α|', value: this.qftAmp.toFixed(2) },
            ];
        }
        return [
            { label: 'Δx_fringe(T)', value: fringeSpacing(PILOT_T_END, this.slitD).toFixed(2) },
            { label: 'Crossings', value: String(this.crossings) },
        ];
    }

    private spec(): ModeSpec {
        return WAVE_THEORY_MODES.find((m) => m.id === this.modeId) ?? WAVE_THEORY_MODES[0];
    }

    private applyParam(raw: number): void {
        const { min, max, defaultValue } = this.spec().slider;
        const val = Math.max(min, Math.min(max, Number.isNaN(raw) ? defaultValue : raw));
        if (this.modeId === 'topology') {
            this.lambda = val / 100;
            this.dag.rebaseEnergy(this.lambda);
        } else if (this.modeId === 'qft') {
            this.qftAmp = val / 100;
            this.uniforms.uAmp.value = this.qftAmp;
        } else if (val !== this.slitD) {
            this.slitD = val;
            this.uniforms.uD.value = val;
            this.rebuildTrajectories();
        }
    }

    private clear(): void {
        if (this.group && this.ctx) {
            this.ctx.scene.remove(this.group);
            this.registry.disposeGroup(this.group);
        }
        this.group = null;
        this.nodeInst = null;
        this.edgeLines = [];
        this.trajLines = null;
    }

    private surface(w: number, h: number, sw: number, sh: number, vertexShader: string): THREE.Mesh {
        return new THREE.Mesh(
            new THREE.PlaneGeometry(w, h, sw, sh).rotateX(-Math.PI / 2),
            new THREE.ShaderMaterial({
                uniforms: this.uniforms,
                transparent: true,
                side: THREE.DoubleSide,
                vertexShader,
                fragmentShader: CONTOUR_FRAG,
            }),
        );
    }

    private rebuild(): void {
        this.clear();
        if (!this.ctx) return;
        const g = new THREE.Group();

        if (this.modeId === 'topology') {
            this.dag.reset(this.lambda);
            const inst = new THREE.InstancedMesh(
                new THREE.SphereGeometry(0.65, 20, 20),
                new THREE.MeshBasicMaterial({ color: 0xffffff }),
                this.dag.count,
            );
            const c = new THREE.Color();
            ONTOLOGY_NODES.forEach((n, i) => inst.setColorAt(i, c.set(n.color)));
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
            this.nodeInst = inst;
            g.add(inst);

            for (const [tier, color, opacity] of TIER_STYLE) {
                const edges: Array<[number, number]> = [];
                this.dag.edgeIndices.forEach(([a, b], i) => {
                    if (this.dag.edgeTiers[i] === tier) edges.push([a, b]);
                });
                const geo = new THREE.BufferGeometry();
                geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(edges.length * 6), 3));
                const line = new THREE.LineSegments(
                    geo,
                    new THREE.LineBasicMaterial({ color, transparent: true, opacity }),
                );
                this.edgeLines.push({ line, edges });
                g.add(line);
            }
            this.syncDagVisuals();
        } else if (this.modeId === 'qft') {
            g.add(
                this.surface(
                    32,
                    32,
                    128,
                    128,
                    /* glsl */ `
                    precision highp float;
                    uniform float uTime;
                    uniform float uAmp;
                    uniform vec4 uK[${KG_MODE_COUNT}];
                    uniform float uTheta[${KG_MODE_COUNT}];
                    varying float vH;
                    varying float vC;
                    void main() {
                        vec3 p = position;
                        float phi = 0.0;
                        for (int n = 0; n < ${KG_MODE_COUNT}; n++) {
                            phi += uK[n].w * cos(dot(uK[n].xy, p.xz) - uK[n].z * uTime + uTheta[n]);
                        }
                        phi *= uAmp;
                        p.y += phi * ${QFT_HEIGHT.toFixed(3)};
                        vH = phi;
                        vC = 0.5 + phi * 0.12;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                    }
                `,
                ),
            );
        } else {
            g.add(
                this.surface(
                    32,
                    28,
                    180,
                    120,
                    /* glsl */ `
                    precision highp float;
                    uniform float uD;
                    varying float vH;
                    varying float vC;
                    void main() {
                        vec3 p = position;
                        float x = p.x / ${SX.toFixed(6)};
                        float t = (p.z + 14.0) / ${SZ.toFixed(6)};
                        float tau = 0.5 * t;
                        float s = 1.0 + tau * tau;
                        float c = 0.5 * uD;
                        float rho = exp(-(x + c) * (x + c) / (2.0 * s)) + exp(-(x - c) * (x - c) / (2.0 * s))
                            + 2.0 * exp(-(x * x + c * c) / (2.0 * s)) * cos(tau * x * uD / (2.0 * s));
                        rho /= sqrt(6.2831853 * s) * 2.0 * (1.0 + exp(-uD * uD / 8.0));
                        p.y += rho * ${RHO_HEIGHT.toFixed(1)};
                        vH = rho * ${(RHO_HEIGHT * 3).toFixed(1)};
                        vC = rho * sqrt(s) * 1.6;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                    }
                `,
                ),
            );
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
            this.trajLines = new THREE.LineSegments(
                geo,
                new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.85 }),
            );
            g.add(this.trajLines);
        }

        this.registry.trackGroup(g);
        this.group = g;
        this.ctx.scene.add(g);
        this.rebuildTrajectories();
    }

    /** Re-integrate the 32 RK4 trajectories for the current d and swap in a fresh tracked geometry. */
    private rebuildTrajectories(): void {
        const line = this.trajLines;
        if (!line) return;
        const n = PILOT_TRAJECTORIES;
        const centers = twoSlitCenters(this.slitD);
        const samples = integrateTrajectories(quantileSeeds(n, centers), centers);
        this.crossings = countCrossings(samples, n);

        // Time-major segments, so drawRange reveals every trajectory up to the same t.
        const pos = new Float32Array((ROWS - 1) * n * 6);
        const dtRow = PILOT_T_END / (ROWS - 1);
        let o = 0;
        for (let k = 0; k + 1 < ROWS; k++) {
            for (let i = 0; i < n; i++) {
                for (const r of [k, k + 1]) {
                    const x = samples[r * n + i];
                    const t = r * dtRow;
                    pos[o++] = x * SX;
                    pos[o++] = twoSlitDensity(x, t, this.slitD) * RHO_HEIGHT + 0.06;
                    pos[o++] = t * SZ - 14;
                }
            }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        this.registry.release(line.geometry);
        line.geometry = this.registry.track(geo);
        this.reveal = 0;
        this.syncReveal();
    }

    private syncReveal(): void {
        const rows = Math.min(ROWS - 1, Math.ceil((this.reveal / PILOT_T_END) * (ROWS - 1)));
        this.trajLines?.geometry.setDrawRange(0, rows * PILOT_TRAJECTORIES * 2);
    }

    private syncDagVisuals(): void {
        if (!this.nodeInst) return;
        const p = this.dag.pos;
        for (let i = 0; i < this.dag.count; i++) {
            this.dummyPos.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
            this.dummyScale.setScalar(ONTOLOGY_NODES[i].radius);
            this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
            this.nodeInst.setMatrixAt(i, this.dummyMat);
        }
        this.nodeInst.instanceMatrix.needsUpdate = true;

        for (const { line, edges } of this.edgeLines) {
            const attr = line.geometry.attributes.position as THREE.BufferAttribute;
            const arr = attr.array as Float32Array;
            edges.forEach(([a, b], idx) => {
                for (let k = 0; k < 3; k++) {
                    arr[idx * 6 + k] = p[a * 3 + k];
                    arr[idx * 6 + 3 + k] = p[b * 3 + k];
                }
            });
            attr.needsUpdate = true;
        }
    }

    update(realDt: number, _elapsed: number): void {
        if (!(realDt > 0)) return;
        const dt = realDt * this.timeScale;
        if (this.modeId === 'topology') {
            if (!this.dag.isSettled()) {
                this.dag.step(dt, this.lambda, DAMPING);
                this.syncDagVisuals();
            }
        } else if (this.modeId === 'qft') {
            this.fieldTime += dt;
            this.uniforms.uTime.value = this.fieldTime;
        } else if (this.reveal < PILOT_T_END) {
            this.reveal = Math.min(PILOT_T_END, this.reveal + dt * REVEAL_RATE);
            this.syncReveal();
        }
    }

    isSettled(): boolean {
        if (this.modeId === 'topology') return this.dag.isSettled();
        if (this.modeId === 'bohmian') return this.reveal >= PILOT_T_END;
        return false;
    }

    dispose(): void {
        this.clear();
        this.ctx = null;
    }
}
