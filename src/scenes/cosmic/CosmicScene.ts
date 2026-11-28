import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import { COSMIC_MODES } from './cosmic.modes';

export class CosmicScene implements SceneModule {
    readonly id = 'cosmic';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private group: THREE.Group | null = null;

    private modeId = 'web';
    private contrast = 0.7;
    private baoMpc = 147;
    private restMass = 2.0;

    private webPoints: THREE.Points | null = null;
    private webAnchors: Float32Array | null = null;
    private webOffsets: Float32Array | null = null;
    private baoShells: THREE.InstancedMesh | null = null;
    private emc2Uniforms = { uMass: { value: 2.0 } };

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
        if (!COSMIC_MODES.some((m) => m.id === modeId)) return;
        this.modeId = modeId;
        const spec = COSMIC_MODES.find((m) => m.id === modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    setParam(value: number): void {
        this.applyParam(value);
        if (this.modeId === 'web') this.updateWebPositions();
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
                { label: 'Contrast', value: `${(this.contrast * 100).toFixed(0)}%` },
            ];
        }
        if (this.modeId === 'bao') {
            return [{ label: 'r_s', value: `${this.baoMpc.toFixed(0)} Mpc` }];
        }
        return [
            { label: 'm₀', value: `${this.restMass.toFixed(1)} GeV` },
            { label: 'E(p=0)', value: `${this.restMass.toFixed(1)} GeV` },
        ];
    }

    private applyParam(val: number): void {
        if (this.modeId === 'web') this.contrast = Math.max(0, Math.min(1, val / 100));
        else if (this.modeId === 'bao') this.baoMpc = Math.max(50, Math.min(200, val));
        else if (this.modeId === 'emc2') {
            this.restMass = Math.max(0, Math.min(5, val));
            this.emc2Uniforms.uMass.value = this.restMass;
        }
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
        this.baoShells = null;
    }

    private updateWebPositions(): void {
        if (!this.webPoints || !this.webAnchors || !this.webOffsets) return;
        const attr = this.webPoints.geometry.attributes.position as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const spread = 1.0 - this.contrast * 0.86;
        for (let i = 0; i < arr.length; i++) {
            arr[i] = this.webAnchors[i] + this.webOffsets[i] * spread;
        }
        attr.needsUpdate = true;
    }

    private updateBaoScale(): void {
        if (!this.baoShells) return;
        const s = this.baoMpc / 147;
        const mat = new THREE.Matrix4();
        const pos = new THREE.Vector3();
        const quat = new THREE.Quaternion();
        const scale = new THREE.Vector3(s, s, s);
        const centers = [
            [-6, 1, -4], [5, -2, 3], [0, 4, 6], [-4, -4, 4], [7, 3, -5],
        ];
        centers.forEach(([x, y, z], idx) => {
            pos.set(x, y, z);
            mat.compose(pos, quat, scale);
            this.baoShells?.setMatrixAt(idx, mat);
        });
        this.baoShells.instanceMatrix.needsUpdate = true;
    }

    private rebuild(): void {
        this.clear();
        if (!this.ctx) return;
        const g = new THREE.Group();

        if (this.modeId === 'web') {
            // 18 filament nodes + 3,500 galaxies; only updated when slider changes
            const nodes: THREE.Vector3[] = [];
            for (let i = 0; i < 18; i++) {
                const th = i * 2.3999632;
                const u = ((i / 17) * 2 - 1) * 0.85;
                const s = Math.sqrt(Math.max(0, 1 - u * u));
                const r = 6 + (i % 4) * 3.5;
                nodes.push(new THREE.Vector3(r * s * Math.cos(th), r * u, r * s * Math.sin(th)));
            }
            const edgeVerts: number[] = [];
            const edges: Array<[number, number]> = [];
            for (let i = 0; i < nodes.length; i++) {
                for (let j = i + 1; j < nodes.length; j++) {
                    if (nodes[i].distanceTo(nodes[j]) < 15) {
                        edges.push([i, j]);
                        edgeVerts.push(nodes[i].x, nodes[i].y, nodes[i].z, nodes[j].x, nodes[j].y, nodes[j].z);
                    }
                }
            }
            const lineGeo = new THREE.BufferGeometry();
            lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgeVerts, 3));
            g.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.25 })));

            const count = 3500;
            this.webAnchors = new Float32Array(count * 3);
            this.webOffsets = new Float32Array(count * 3);
            const pos = new Float32Array(count * 3);
            const col = new Float32Array(count * 3);
            for (let i = 0; i < count; i++) {
                const [aIdx, bIdx] = edges[i % edges.length];
                const t = (i * 0.6180339) % 1;
                const ax = THREE.MathUtils.lerp(nodes[aIdx].x, nodes[bIdx].x, t);
                const ay = THREE.MathUtils.lerp(nodes[aIdx].y, nodes[bIdx].y, t);
                const az = THREE.MathUtils.lerp(nodes[aIdx].z, nodes[bIdx].z, t);
                this.webAnchors[i * 3] = ax;
                this.webAnchors[i * 3 + 1] = ay;
                this.webAnchors[i * 3 + 2] = az;
                this.webOffsets[i * 3] = (Math.random() - 0.5) * 9;
                this.webOffsets[i * 3 + 1] = (Math.random() - 0.5) * 9;
                this.webOffsets[i * 3 + 2] = (Math.random() - 0.5) * 9;
                col[i * 3] = 0.28 + 0.6 * t;
                col[i * 3 + 1] = 0.78;
                col[i * 3 + 2] = 0.98;
            }
            const pGeo = new THREE.BufferGeometry();
            pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            pGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
            this.webPoints = new THREE.Points(
                pGeo,
                new THREE.PointsMaterial({ size: 0.2, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }),
            );
            this.updateWebPositions();
            g.add(this.webPoints);
        } else if (this.modeId === 'bao') {
            const inst = new THREE.InstancedMesh(
                new THREE.SphereGeometry(5.5, 28, 20),
                new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.28 }),
                5,
            );
            this.baoShells = inst;
            this.updateBaoScale();
            g.add(inst);
        } else {
            // Relativistic dispersion hyperboloid E = sqrt(p^2 + m0^2)
            const sheet = new THREE.Mesh(
                new THREE.PlaneGeometry(24, 24, 96, 96).rotateX(-Math.PI / 2),
                new THREE.ShaderMaterial({
                    uniforms: this.emc2Uniforms,
                    transparent: true,
                    side: THREE.DoubleSide,
                    vertexShader: /* glsl */ `
                        uniform float uMass;
                        varying float vE;
                        varying vec2 vP;
                        void main() {
                            vec3 pos = position;
                            float pMag = length(pos.xz) * 0.5;
                            float E = sqrt(pMag * pMag + uMass * uMass);
                            pos.y = E * 1.4 - 4.0;
                            vE = E;
                            vP = pos.xz * 0.5;
                            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
                        }
                    `,
                    fragmentShader: /* glsl */ `
                        varying float vE;
                        varying vec2 vP;
                        void main() {
                            float iso = 1.0 - smoothstep(0.0, 1.35, abs(fract(vE - 0.5) - 0.5) / max(fwidth(vE), 1e-4));
                            vec3 col = mix(vec3(0.08, 0.12, 0.25), vec3(0.22, 0.85, 0.98), clamp(vE / 7.0, 0.0, 1.0));
                            col += vec3(0.4) * iso;
                            gl_FragColor = vec4(col, 0.9);
                        }
                    `,
                }),
            );
            g.add(sheet);
        }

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
