import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import { lorentzGamma } from '../../physics/cosmology';
import { SPACETIME_MODES } from './spacetime.modes';

export class SpacetimeScene implements SceneModule {
    readonly id = 'spacetime';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private group: THREE.Group | null = null;

    private modeId = 'light-cone';
    private beta = 0.45;
    private coupling = 0.6;
    private timeScale = 1.0;

    private properTau = 0;
    private coordT = 0;
    private causalEdgeCount = 0;
    private travellerDot: THREE.Mesh | null = null;
    private handStationary: THREE.Mesh | null = null;
    private handMoving: THREE.Mesh | null = null;
    private boostT: THREE.Mesh | null = null;
    private boostX: THREE.Mesh | null = null;

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        this.rebuild();
    }

    getModes(): ModeSpec[] {
        return SPACETIME_MODES;
    }

    getActiveModeId(): string {
        return this.modeId;
    }

    setMode(modeId: string): void {
        if (!SPACETIME_MODES.some((m) => m.id === modeId)) return;
        this.modeId = modeId;
        const spec = SPACETIME_MODES.find((m) => m.id === modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    setParam(value: number): void {
        this.applyParam(value);
        if (this.modeId === 'causal-net') {
            this.rebuild();
        }
        this.ctx?.wake();
    }

    setTimeScale(scale: number): void {
        this.timeScale = Math.max(0.1, Math.min(3.0, scale));
    }

    reset(): void {
        this.properTau = 0;
        this.coordT = 0;
        const spec = SPACETIME_MODES.find((m) => m.id === this.modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    getTelemetry(): TelemetryItem[] {
        const g = lorentzGamma(this.beta);
        if (this.modeId === 'dilation') {
            return [
                { label: 'γ', value: g.toFixed(3) },
                { label: 't', value: `${this.coordT.toFixed(1)} s` },
                { label: 'τ', value: `${this.properTau.toFixed(1)} s` },
            ];
        }
        if (this.modeId === 'causal-net') {
            return [
                { label: 'Events', value: '60' },
                { label: 'Causal Links', value: String(this.causalEdgeCount) },
            ];
        }
        return [
            { label: 'β', value: `${this.beta.toFixed(2)} c` },
            { label: 'γ', value: g.toFixed(3) },
        ];
    }

    private applyParam(val: number): void {
        if (this.modeId === 'causal-net') this.coupling = Math.max(0.1, Math.min(1.0, val / 100));
        else this.beta = Math.max(-0.995, Math.min(0.995, val));
    }

    private clear(): void {
        if (this.group && this.ctx) {
            this.ctx.scene.remove(this.group);
            this.registry.disposeGroup(this.group);
        }
        this.group = null;
        this.travellerDot = null;
        this.handStationary = null;
        this.handMoving = null;
        this.boostT = null;
        this.boostX = null;
    }

    private rebuild(): void {
        this.clear();
        if (!this.ctx) return;
        const g = new THREE.Group();

        if (this.modeId === 'light-cone') {
            const coneMat = new THREE.MeshBasicMaterial({
                color: 0x60a5fa,
                wireframe: true,
                transparent: true,
                opacity: 0.25,
            });
            const future = new THREE.Mesh(new THREE.ConeGeometry(8, 8, 32, 1, true), coneMat);
            future.position.y = 4;
            future.rotation.x = Math.PI;
            const past = new THREE.Mesh(new THREE.ConeGeometry(8, 8, 32, 1, true), coneMat);
            past.position.y = -4;
            this.travellerDot = new THREE.Mesh(
                new THREE.SphereGeometry(0.45, 16, 16),
                new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
            );
            g.add(future, past, this.travellerDot);
        } else if (this.modeId === 'dilation') {
            const ringGeo = new THREE.TorusGeometry(3.2, 0.12, 12, 64);
            const clockA = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x94a3b8 }));
            clockA.position.x = -5;
            const clockB = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
            clockB.position.x = 5;

            const handGeo = new THREE.BoxGeometry(0.14, 2.6, 0.1);
            handGeo.translate(0, 1.3, 0);
            this.handStationary = new THREE.Mesh(handGeo, new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
            this.handStationary.position.x = -5;
            this.handMoving = new THREE.Mesh(handGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
            this.handMoving.position.x = 5;
            g.add(clockA, clockB, this.handStationary, this.handMoving);
        } else if (this.modeId === 'lorentz') {
            const nullLines = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(-9, -9, 0), new THREE.Vector3(9, 9, 0),
                new THREE.Vector3(-9, 9, 0), new THREE.Vector3(9, -9, 0),
            ]);
            g.add(new THREE.LineSegments(nullLines, new THREE.LineBasicMaterial({ color: 0xfacc15 })));
            this.boostT = new THREE.Mesh(
                new THREE.CylinderGeometry(0.08, 0.08, 16, 10),
                new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
            );
            this.boostX = new THREE.Mesh(
                new THREE.CylinderGeometry(0.08, 0.08, 16, 10),
                new THREE.MeshBasicMaterial({ color: 0xf472b6 }),
            );
            g.add(this.boostT, this.boostX);
        } else if (this.modeId === 'causal-net') {
            // Consolidated 60 nodes + edges into 1 InstancedMesh + 1 LineSegments (2 draw calls)
            const count = 60;
            const pts: THREE.Vector3[] = [];
            for (let i = 0; i < count; i++) {
                const t = (i / count) * 18 - 9;
                const x = Math.sin(i * 2.39996) * (3 + (i % 4) * 1.4);
                const z = Math.cos(i * 1.71828) * (3 + (i % 3) * 1.4);
                pts.push(new THREE.Vector3(x, t, z));
            }
            const inst = new THREE.InstancedMesh(
                new THREE.SphereGeometry(0.28, 12, 12),
                new THREE.MeshBasicMaterial({ color: 0x60a5fa }),
                count,
            );
            const mat4 = new THREE.Matrix4();
            pts.forEach((p, idx) => {
                mat4.makeTranslation(p.x, p.y, p.z);
                inst.setMatrixAt(idx, mat4);
            });
            inst.instanceMatrix.needsUpdate = true;

            const edgeVerts: number[] = [];
            for (let i = 0; i < count; i++) {
                for (let j = i + 1; j < count; j++) {
                    const dt = pts[j].y - pts[i].y;
                    const dr = Math.hypot(pts[j].x - pts[i].x, pts[j].z - pts[i].z);
                    if (dt > 0.2 && dr <= dt && dt <= 2.5 + 15.5 * this.coupling) {
                        edgeVerts.push(pts[i].x, pts[i].y, pts[i].z, pts[j].x, pts[j].y, pts[j].z);
                    }
                }
            }
            this.causalEdgeCount = edgeVerts.length / 6;
            const eGeo = new THREE.BufferGeometry();
            eGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgeVerts, 3));
            const lines = new THREE.LineSegments(
                eGeo,
                new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 }),
            );
            g.add(inst, lines);
        }

        this.registry.trackGroup(g);
        this.group = g;
        this.ctx.scene.add(g);
    }

    update(realDt: number, elapsed: number): void {
        const dt = realDt * this.timeScale;
        const g = lorentzGamma(this.beta);

        if (this.modeId === 'light-cone' && this.travellerDot) {
            const t = ((elapsed * this.timeScale * 1.5) % 14) - 7;
            this.travellerDot.position.set(this.beta * t, t, 0);
        } else if (this.modeId === 'dilation' && this.handStationary && this.handMoving) {
            this.coordT += dt;
            this.properTau += dt / g;
            this.handStationary.rotation.z = -this.coordT * 1.5;
            this.handMoving.rotation.z = -this.properTau * 1.5;
        } else if (this.modeId === 'lorentz' && this.boostT && this.boostX) {
            const ang = Math.atan(this.beta);
            this.boostT.rotation.z = -ang;
            this.boostX.rotation.z = Math.PI / 2 + ang;
        }
    }

    isSettled(): boolean {
        return this.modeId === 'causal-net' || this.modeId === 'lorentz';
    }

    dispose(): void {
        this.clear();
        this.ctx = null;
    }
}
