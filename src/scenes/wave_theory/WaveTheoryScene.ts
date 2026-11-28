import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import { HamiltonianDagSystem, ONTOLOGY_NODES } from '../../physics/hamiltonian';
import { WAVE_THEORY_MODES } from './wave_theory.modes';

/**
 * Migrated off legacy Canvas 2D software projection onto true Three.js WebGL2:
 * InstancedMesh DAG spheres + LineSegments edges + GPU QFT & Bohmian fields.
 */
export class WaveTheoryScene implements SceneModule {
    readonly id = 'wave_theory';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private group: THREE.Group | null = null;

    private modeId = 'topology';
    private gravityStrength = 1.0;
    private qftAmp = 0.55;
    private timeScale = 1.0;

    private readonly dag = new HamiltonianDagSystem();
    private nodeInst: THREE.InstancedMesh | null = null;
    private edgeLines: THREE.LineSegments | null = null;
    private readonly dummyMat = new THREE.Matrix4();
    private readonly dummyScale = new THREE.Vector3();
    private readonly dummyPos = new THREE.Vector3();
    private readonly dummyQuat = new THREE.Quaternion();

    private uniforms = {
        uTime: { value: 0 },
        uAmp: { value: 0.55 },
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
        const spec = WAVE_THEORY_MODES.find((m) => m.id === modeId);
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
        this.dag.reset();
        const spec = WAVE_THEORY_MODES.find((m) => m.id === this.modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    getTelemetry(): TelemetryItem[] {
        if (this.modeId === 'topology') {
            return [
                { label: 'KE', value: this.dag.kineticEnergy().toFixed(2) },
                { label: 'PE', value: this.dag.potentialEnergy(this.gravityStrength).toFixed(1) },
                { label: '|ΔE/E₀|', value: this.dag.relativeEnergyDrift(this.gravityStrength).toExponential(2) },
            ];
        }
        return [{ label: 'Amp', value: `${(this.qftAmp * 100).toFixed(0)}%` }];
    }

    private applyParam(val: number): void {
        if (this.modeId === 'topology') {
            this.gravityStrength = Math.max(0.2, Math.min(2.0, val / 100));
        } else {
            this.qftAmp = Math.max(0.1, Math.min(1.0, val / 100));
            this.uniforms.uAmp.value = this.qftAmp;
        }
    }

    private clear(): void {
        if (this.group && this.ctx) {
            this.ctx.scene.remove(this.group);
            this.registry.disposeGroup(this.group);
        }
        this.group = null;
        this.nodeInst = null;
        this.edgeLines = null;
    }

    private rebuild(): void {
        this.clear();
        if (!this.ctx) return;
        const g = new THREE.Group();

        if (this.modeId === 'topology') {
            this.dag.reset();
            const sphereGeo = new THREE.SphereGeometry(0.65, 20, 20);
            const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
            const inst = new THREE.InstancedMesh(sphereGeo, mat, this.dag.count);
            const c = new THREE.Color();
            ONTOLOGY_NODES.forEach((n, i) => {
                c.set(n.color);
                inst.setColorAt(i, c);
            });
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
            this.nodeInst = inst;
            g.add(inst);

            const edgePos = new Float32Array(this.dag.edgeIndices.length * 6);
            const edgeGeo = new THREE.BufferGeometry();
            edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgePos, 3));
            this.edgeLines = new THREE.LineSegments(
                edgeGeo,
                new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 }),
            );
            g.add(this.edgeLines);
            this.syncDagVisuals();
        } else {
            const plane = new THREE.Mesh(
                new THREE.PlaneGeometry(32, 32, 128, 128).rotateX(-Math.PI / 2),
                new THREE.ShaderMaterial({
                    uniforms: this.uniforms,
                    transparent: true,
                    side: THREE.DoubleSide,
                    vertexShader: /* glsl */ `
                        uniform float uTime;
                        uniform float uAmp;
                        varying float vH;
                        void main() {
                            vec3 p = position;
                            float r1 = length(p.xz - vec2(-3.0, -8.0));
                            float r2 = length(p.xz - vec2(3.0, -8.0));
                            float packet = exp(-0.04 * dot(p.xz, p.xz)) * sin(p.x * 1.4 - uTime * 3.0) * cos(p.z * 1.2 + uTime * 2.1);
                            float slits = sin(r1 * 2.2 - uTime * 3.8) + sin(r2 * 2.2 - uTime * 3.8);
                            float h = mix(packet * 3.5, slits * 0.9, 0.5) * uAmp;
                            p.y += h;
                            vH = h;
                            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                        }
                    `,
                    fragmentShader: /* glsl */ `
                        varying float vH;
                        void main() {
                            float iso = 1.0 - smoothstep(0.0, 1.35, abs(fract(vH * 1.6 - 0.5) - 0.5) / max(fwidth(vH * 1.6), 1e-4));
                            vec3 col = mix(vec3(0.06, 0.04, 0.16), vec3(0.91, 0.47, 0.98), clamp(0.5 + vH * 0.35, 0.0, 1.0));
                            col += vec3(0.35, 0.9, 1.0) * iso * 0.7;
                            gl_FragColor = vec4(col, 0.9);
                        }
                    `,
                }),
            );
            g.add(plane);
        }

        this.registry.trackGroup(g);
        this.group = g;
        this.ctx.scene.add(g);
    }

    private syncDagVisuals(): void {
        if (!this.nodeInst || !this.edgeLines) return;
        for (let i = 0; i < this.dag.count; i++) {
            this.dummyPos.set(this.dag.pos[i * 3], this.dag.pos[i * 3 + 1], this.dag.pos[i * 3 + 2]);
            this.dummyScale.setScalar(ONTOLOGY_NODES[i].radius);
            this.dummyMat.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
            this.nodeInst.setMatrixAt(i, this.dummyMat);
        }
        this.nodeInst.instanceMatrix.needsUpdate = true;

        const attr = this.edgeLines.geometry.attributes.position as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        this.dag.edgeIndices.forEach(([a, b], idx) => {
            arr[idx * 6] = this.dag.pos[a * 3];
            arr[idx * 6 + 1] = this.dag.pos[a * 3 + 1];
            arr[idx * 6 + 2] = this.dag.pos[a * 3 + 2];
            arr[idx * 6 + 3] = this.dag.pos[b * 3];
            arr[idx * 6 + 4] = this.dag.pos[b * 3 + 1];
            arr[idx * 6 + 5] = this.dag.pos[b * 3 + 2];
        });
        attr.needsUpdate = true;
    }

    update(realDt: number, elapsed: number): void {
        this.uniforms.uTime.value = elapsed * this.timeScale;
        if (this.modeId === 'topology' && realDt > 0) {
            this.dag.step(realDt * this.timeScale, this.gravityStrength, 0.15);
            this.syncDagVisuals();
        }
    }

    isSettled(): boolean {
        return false;
    }

    dispose(): void {
        this.clear();
        this.ctx = null;
    }
}
