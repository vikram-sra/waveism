import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import { lorentzGamma, massShellEnergy } from '../../physics/cosmology';
import { FABRIC_MODES } from './fabric.modes';

/** One shared world-units-per-GeV scale for p and E, so the null cone E = pc sits at 45°. */
const EMC2_SCALE = 1.5;
const EMC2_BASE_Y = -5;
const EMC2_RADIUS = 9; // p_max = 6 GeV/c

const EMC2_VERT = /* glsl */ `
    uniform float uMass;
    varying float vE;
    void main() {
        vec3 pos = position;
        float p = length(pos.xz) / ${EMC2_SCALE.toFixed(2)};
        float E = sqrt(p * p + uMass * uMass);
        pos.y = E * ${EMC2_SCALE.toFixed(2)} + ${EMC2_BASE_Y.toFixed(2)};
        vE = E;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
`;

/** Mass shell: iso-energy contours every 1 GeV, analytic fwidth anti-aliasing. */
const EMC2_SHELL_FRAG = /* glsl */ `
    varying float vE;
    void main() {
        float iso = 1.0 - smoothstep(0.0, 1.35, abs(fract(vE - 0.5) - 0.5) / max(fwidth(vE), 1e-4));
        vec3 col = mix(vec3(0.08, 0.12, 0.25), vec3(0.22, 0.85, 0.98), clamp(vE / 8.0, 0.0, 1.0));
        col += vec3(0.4) * iso;
        gl_FragColor = vec4(col, 0.9);
    }
`;

/** Faint m₀ = 0 reference cone E = pc. */
const EMC2_CONE_FRAG = /* glsl */ `
    varying float vE;
    void main() {
        float iso = 1.0 - smoothstep(0.0, 1.35, abs(fract(vE - 0.5) - 0.5) / max(fwidth(vE), 1e-4));
        gl_FragColor = vec4(vec3(0.98, 0.8, 0.08), 0.08 + 0.22 * iso);
    }
`;

export class FabricScene implements SceneModule {
    readonly id = 'fabric';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private group: THREE.Group | null = null;

    private modeId = 'simultaneity';
    private beta = 0.45;
    private scaleA = 2.0;
    private diffusivity = 0.4;
    private restMass = 2.0;
    private readonly emc2Uniforms = { uMass: { value: 2.0 } };
    private timeScale = 1.0;

    private nowSlice: THREE.Mesh | null = null;
    private boostT: THREE.Mesh | null = null;
    private boostX: THREE.Mesh | null = null;
    private galaxyInst: THREE.InstancedMesh | null = null;
    private galaxyComoving: Float32Array | null = null;
    private diffPts: THREE.Points | null = null;
    private rmsR = 0;
    private readonly dummyMat = new THREE.Matrix4();

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        this.rebuild();
    }

    getModes(): ModeSpec[] {
        return FABRIC_MODES;
    }

    getActiveModeId(): string {
        return this.modeId;
    }

    setMode(modeId: string): void {
        if (!FABRIC_MODES.some((m) => m.id === modeId)) return;
        this.modeId = modeId;
        const spec = FABRIC_MODES.find((m) => m.id === modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    setParam(value: number): void {
        this.applyParam(value);
        this.ctx?.wake();
    }

    setTimeScale(scale: number): void {
        this.timeScale = Math.max(0.1, Math.min(3.0, scale));
    }

    reset(): void {
        const spec = FABRIC_MODES.find((m) => m.id === this.modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    getTelemetry(): TelemetryItem[] {
        if (this.modeId === 'simultaneity') {
            return [
                { label: 'β', value: `${this.beta.toFixed(2)} c` },
                { label: 'γ', value: lorentzGamma(this.beta).toFixed(3) },
            ];
        }
        if (this.modeId === 'expansion') {
            return [
                { label: 'a(t)', value: `${this.scaleA.toFixed(1)}×` },
                { label: 'Bound R', value: 'Const' },
            ];
        }
        if (this.modeId === 'emc2') {
            return [
                { label: 'm₀', value: `${this.restMass.toFixed(1)} GeV/c²` },
                { label: 'E(p=0)', value: `${massShellEnergy(0, this.restMass).toFixed(1)} GeV` },
            ];
        }
        return [
            { label: '√⟨r²⟩', value: this.rmsR.toFixed(2) },
            { label: 'D', value: `${(this.diffusivity * 100).toFixed(0)}%` },
        ];
    }

    private applyParam(val: number): void {
        if (this.modeId === 'simultaneity') this.beta = Math.max(-0.9, Math.min(0.9, val));
        else if (this.modeId === 'expansion') this.scaleA = Math.max(1.0, Math.min(4.5, val));
        else if (this.modeId === 'diffusion') this.diffusivity = Math.max(0, Math.min(1, val / 100));
        else if (this.modeId === 'emc2') {
            this.restMass = Math.max(0, Math.min(5, Number.isNaN(val) ? 2 : val));
            this.emc2Uniforms.uMass.value = this.restMass;
        }
    }

    private clear(): void {
        if (this.group && this.ctx) {
            this.ctx.scene.remove(this.group);
            this.registry.disposeGroup(this.group);
        }
        this.group = null;
        this.nowSlice = null;
        this.boostT = null;
        this.boostX = null;
        this.galaxyInst = null;
        this.galaxyComoving = null;
        this.diffPts = null;
    }

    private rebuild(): void {
        this.clear();
        if (!this.ctx) return;
        const g = new THREE.Group();

        if (this.modeId === 'simultaneity') {
            // 45 deg light cone lines + Lorentz sheared ct' and x' axes + simultaneity plane
            const coneMat = new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.45 });
            const cGeo = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(-8, -8, 0), new THREE.Vector3(8, 8, 0),
                new THREE.Vector3(-8, 8, 0), new THREE.Vector3(8, -8, 0),
            ]);
            g.add(new THREE.LineSegments(cGeo, coneMat));

            this.boostT = new THREE.Mesh(
                new THREE.CylinderGeometry(0.06, 0.06, 14, 10),
                new THREE.MeshBasicMaterial({ color: 0x34d399 }),
            );
            this.boostX = new THREE.Mesh(
                new THREE.CylinderGeometry(0.06, 0.06, 14, 10),
                new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
            );
            this.nowSlice = new THREE.Mesh(
                new THREE.BoxGeometry(10, 0.08, 6),
                new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.28, depthWrite: false }),
            );
            g.add(this.boostT, this.boostX, this.nowSlice);
        } else if (this.modeId === 'expansion') {
            // Single InstancedMesh for 60 bound galaxies (60 -> 1 draw call)
            const count = 60;
            const comoving = new Float32Array(count * 3);
            for (let i = 0; i < count; i++) {
                const u = ((i * 0.6180339887) % 1) * 2 - 1;
                const th = i * 2.3999632;
                const s = Math.sqrt(Math.max(0, 1 - u * u));
                const r = 1.8 + (i % 5) * 0.65;
                comoving[i * 3] = r * s * Math.cos(th);
                comoving[i * 3 + 1] = r * u;
                comoving[i * 3 + 2] = r * s * Math.sin(th);
            }
            this.galaxyComoving = comoving;
            const inst = new THREE.InstancedMesh(
                new THREE.SphereGeometry(0.32, 12, 12),
                new THREE.MeshBasicMaterial({ color: 0x34d399 }),
                count,
            );
            this.galaxyInst = inst;
            g.add(inst);
        } else if (this.modeId === 'diffusion') {
            const count = 2500;
            const pos = new Float32Array(count * 3);
            for (let i = 0; i < pos.length; i++) pos[i] = (Math.random() - 0.5) * 0.4;
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            this.diffPts = new THREE.Points(
                geo,
                new THREE.PointsMaterial({ color: 0x34d399, size: 0.16, transparent: true, opacity: 0.85, depthWrite: false }),
            );
            g.add(this.diffPts);
            this.rmsR = 0.2;
        } else if (this.modeId === 'emc2') {
            // Mass shell E = √(p² + m₀²) over the (p_x, p_y) momentum plane, plus the m₀ = 0 cone.
            const shell = new THREE.Mesh(
                new THREE.RingGeometry(0, EMC2_RADIUS, 128, 64).rotateX(-Math.PI / 2),
                new THREE.ShaderMaterial({
                    uniforms: this.emc2Uniforms,
                    transparent: true,
                    side: THREE.DoubleSide,
                    vertexShader: EMC2_VERT,
                    fragmentShader: EMC2_SHELL_FRAG,
                }),
            );
            const cone = new THREE.Mesh(
                new THREE.RingGeometry(0, EMC2_RADIUS, 64, 8).rotateX(-Math.PI / 2),
                new THREE.ShaderMaterial({
                    uniforms: { uMass: { value: 0 } },
                    transparent: true,
                    depthWrite: false,
                    side: THREE.DoubleSide,
                    vertexShader: EMC2_VERT,
                    fragmentShader: EMC2_CONE_FRAG,
                }),
            );
            g.add(cone, shell);
        }

        this.registry.trackGroup(g);
        this.group = g;
        this.ctx.scene.add(g);
    }

    update(realDt: number, elapsed: number): void {
        const dt = realDt * this.timeScale;
        if (this.modeId === 'simultaneity' && this.boostT && this.boostX && this.nowSlice) {
            const angle = Math.atan(this.beta);
            this.boostT.rotation.z = -angle;
            this.boostX.rotation.z = Math.PI / 2 + angle;
            this.nowSlice.rotation.z = angle;
            this.nowSlice.position.y = ((elapsed * this.timeScale * 0.6) % 6) - 3;
        } else if (this.modeId === 'expansion' && this.galaxyInst && this.galaxyComoving) {
            for (let i = 0; i < 60; i++) {
                this.dummyMat.makeTranslation(
                    this.galaxyComoving[i * 3] * this.scaleA,
                    this.galaxyComoving[i * 3 + 1] * this.scaleA,
                    this.galaxyComoving[i * 3 + 2] * this.scaleA,
                );
                this.galaxyInst.setMatrixAt(i, this.dummyMat);
            }
            this.galaxyInst.instanceMatrix.needsUpdate = true;
        } else if (this.modeId === 'diffusion' && this.diffPts && dt > 0 && this.diffusivity > 0) {
            const attr = this.diffPts.geometry.attributes.position as THREE.BufferAttribute;
            const arr = attr.array as Float32Array;
            const sigma = Math.sqrt(2 * this.diffusivity * dt) * Math.sqrt(3);
            let sumSq = 0;
            const n = arr.length / 3;
            for (let i = 0; i < n; i++) {
                const ix = i * 3;
                arr[ix] = Math.max(-10, Math.min(10, arr[ix] + (Math.random() - 0.5) * 2 * sigma));
                arr[ix + 1] = Math.max(-10, Math.min(10, arr[ix + 1] + (Math.random() - 0.5) * 2 * sigma));
                arr[ix + 2] = Math.max(-10, Math.min(10, arr[ix + 2] + (Math.random() - 0.5) * 2 * sigma));
                sumSq += arr[ix] * arr[ix] + arr[ix + 1] * arr[ix + 1] + arr[ix + 2] * arr[ix + 2];
            }
            this.rmsR = Math.sqrt(sumSq / n);
            attr.needsUpdate = true;
        }
    }

    isSettled(): boolean {
        return this.modeId === 'expansion' || this.modeId === 'emc2';
    }

    dispose(): void {
        this.clear();
        this.ctx = null;
    }
}
