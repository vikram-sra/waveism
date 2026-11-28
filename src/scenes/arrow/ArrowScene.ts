import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import { MaxwellDemonSystem, SpecularGasSystem } from '../../physics/thermodynamics';
import { ARROW_MODES } from './arrow.modes';

export class ArrowScene implements SceneModule {
    readonly id = 'arrow';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private group: THREE.Group | null = null;

    private modeId = 'entropy';
    private agitation = 0.5;
    private demonEff = 0.8;
    private sliceFrac = 0.5;
    private timeScale = 1.0;

    private readonly gas = new SpecularGasSystem(3000);
    private readonly demon = new MaxwellDemonSystem(100);
    private reversed = false;

    private gasPts: THREE.Points | null = null;
    private demonInst: THREE.InstancedMesh | null = null;
    private demonDoor: THREE.Mesh | null = null;
    private blockNow: THREE.Mesh | null = null;
    private readonly dummyMat = new THREE.Matrix4();

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        this.rebuild();
    }

    getModes(): ModeSpec[] {
        return ARROW_MODES;
    }

    getActiveModeId(): string {
        return this.modeId;
    }

    setMode(modeId: string): void {
        if (!ARROW_MODES.some((m) => m.id === modeId)) return;
        this.modeId = modeId;
        const spec = ARROW_MODES.find((m) => m.id === modeId);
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
        this.reversed = false;
        this.gas.reset();
        this.demon.reset();
        const spec = ARROW_MODES.find((m) => m.id === this.modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    onPointerTap(): void {
        if (this.modeId === 'entropy') {
            this.gas.reverseVelocities();
            this.reversed = !this.reversed;
            this.ctx?.wake();
        }
    }

    getTelemetry(): TelemetryItem[] {
        if (this.modeId === 'entropy') {
            return [
                { label: 'S/k_B', value: this.gas.gridEntropy().toFixed(2) },
                { label: 'Flow', value: this.reversed ? 'v → −v' : 'Forward' },
            ];
        }
        if (this.modeId === 'demon') {
            return [
                { label: 'Mem', value: `${this.demon.bitsStored}/${this.demon.memoryCapacity} b` },
                { label: 'Erased', value: `${this.demon.bitsErased} b` },
                { label: 'ΔS/k_B', value: this.demon.landauerEntropyKb().toFixed(2) },
            ];
        }
        return [{ label: 'Slice', value: `${(this.sliceFrac * 100).toFixed(0)}%` }];
    }

    private applyParam(val: number): void {
        if (this.modeId === 'entropy') this.agitation = Math.max(0, Math.min(1, val / 100));
        else if (this.modeId === 'demon') this.demonEff = Math.max(0.1, Math.min(1, val / 100));
        else if (this.modeId === 'block') this.sliceFrac = Math.max(0, Math.min(1, val / 100));
    }

    private clear(): void {
        if (this.group && this.ctx) {
            this.ctx.scene.remove(this.group);
            this.registry.disposeGroup(this.group);
        }
        this.group = null;
        this.gasPts = null;
        this.demonInst = null;
        this.demonDoor = null;
        this.blockNow = null;
    }

    private rebuild(): void {
        this.clear();
        if (!this.ctx) return;
        const g = new THREE.Group();

        if (this.modeId === 'entropy') {
            this.reversed = false;
            this.gas.reset();
            const pos = new Float32Array(this.gas.count * 3);
            for (let i = 0; i < pos.length; i++) pos[i] = this.gas.pos[i];
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            this.gasPts = new THREE.Points(
                geo,
                new THREE.PointsMaterial({ color: 0xfb923c, size: 0.14, transparent: true, opacity: 0.85, depthWrite: false }),
            );
            const cage = new THREE.Mesh(
                new THREE.BoxGeometry(6, 6, 6),
                new THREE.MeshBasicMaterial({ color: 0xfb923c, wireframe: true, transparent: true, opacity: 0.16 }),
            );
            g.add(this.gasPts, cage);
        } else if (this.modeId === 'demon') {
            this.demon.reset();
            const cage = new THREE.Mesh(
                new THREE.BoxGeometry(4, 4, 4),
                new THREE.MeshBasicMaterial({ color: 0xfb923c, wireframe: true, transparent: true, opacity: 0.14 }),
            );
            const wall = new THREE.Mesh(
                new THREE.BoxGeometry(0.06, 4, 4),
                new THREE.MeshBasicMaterial({ color: 0xfb923c, wireframe: true, transparent: true, opacity: 0.3 }),
            );
            this.demonDoor = new THREE.Mesh(
                new THREE.BoxGeometry(0.14, 1.1, 1.1),
                new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.85 }),
            );
            // Single InstancedMesh for 100 molecules (100 -> 1 draw call)
            const inst = new THREE.InstancedMesh(
                new THREE.SphereGeometry(0.08, 10, 10),
                new THREE.MeshBasicMaterial({ color: 0xffffff }),
                this.demon.count,
            );
            const hotCol = new THREE.Color(0xf43f5e);
            const coldCol = new THREE.Color(0x38bdf8);
            for (let i = 0; i < this.demon.count; i++) {
                inst.setColorAt(i, this.demon.isHot[i] ? hotCol : coldCol);
            }
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
            this.demonInst = inst;
            g.add(cage, wall, this.demonDoor, inst);
            this.syncDemonVisuals();
        } else if (this.modeId === 'block') {
            const frameGeo = new THREE.BoxGeometry(5, 5, 0.08);
            for (let i = 0; i < 11; i++) {
                const slice = new THREE.Mesh(
                    frameGeo,
                    new THREE.MeshBasicMaterial({ color: 0xf97316, wireframe: true, transparent: true, opacity: 0.16, depthWrite: false }),
                );
                slice.position.z = (i - 5) * 0.6;
                g.add(slice);
            }
            this.blockNow = new THREE.Mesh(
                new THREE.BoxGeometry(5, 5, 0.18),
                new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.38, depthWrite: false }),
            );
            g.add(this.blockNow);
        }

        this.registry.trackGroup(g);
        this.group = g;
        this.ctx.scene.add(g);
    }

    private syncDemonVisuals(): void {
        if (!this.demonInst) return;
        for (let i = 0; i < this.demon.count; i++) {
            this.dummyMat.makeTranslation(this.demon.pos[i * 3], this.demon.pos[i * 3 + 1], this.demon.pos[i * 3 + 2]);
            this.demonInst.setMatrixAt(i, this.dummyMat);
        }
        this.demonInst.instanceMatrix.needsUpdate = true;
        if (this.demonDoor) {
            this.demonDoor.scale.y = this.demon.doorOpenTimer > 0 ? 0.15 : 1.0;
            const mat = this.demonDoor.material as THREE.MeshBasicMaterial;
            mat.color.setHex(this.demon.erasureFlashTimer > 0 ? 0xf43f5e : 0xf8fafc);
        }
    }

    update(realDt: number): void {
        const dt = realDt * this.timeScale;
        if (this.modeId === 'entropy' && this.gasPts && dt > 0) {
            this.gas.step(dt * this.agitation * 2.2);
            const attr = this.gasPts.geometry.attributes.position as THREE.BufferAttribute;
            const arr = attr.array as Float32Array;
            for (let i = 0; i < arr.length; i++) arr[i] = this.gas.pos[i];
            attr.needsUpdate = true;
        } else if (this.modeId === 'demon' && dt > 0) {
            this.demon.step(dt * 1.4, this.demonEff);
            this.syncDemonVisuals();
        } else if (this.modeId === 'block' && this.blockNow) {
            this.blockNow.position.z = (this.sliceFrac - 0.5) * 6.0;
        }
    }

    isSettled(): boolean {
        return this.modeId === 'block';
    }

    dispose(): void {
        this.clear();
        this.ctx = null;
    }
}
