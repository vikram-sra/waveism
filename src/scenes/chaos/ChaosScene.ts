import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import {
    DoublePendulumSystem,
    LorenzTwinSystem,
    ThreeBodySystem,
    generateLogisticCloud,
} from '../../physics/chaos';
import { CHAOS_MODES } from './chaos.modes';

interface TrailBuffer {
    line: THREE.Line;
    posAttr: THREE.BufferAttribute;
    arr: Float32Array;
    count: number;
    max: number;
}

/**
 * Flagship CPU-Heavy Scene: Pure Float64Array ODE kernels driving
 * zero-allocation WebGL buffers with exact conservation & geometry parity.
 */
export class ChaosScene implements SceneModule {
    readonly id = 'chaos';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private activeGroup: THREE.Group | null = null;

    private modeId = 'lorenz';
    private timeScale = 1.0;

    // Pure Float64Array physics engines
    private readonly lorenz = new LorenzTwinSystem(0.005);
    private readonly threeBody = new ThreeBodySystem(3.5);
    private readonly pendulum = new DoublePendulumSystem(0.5);

    private lorenzTrails: TrailBuffer[] = [];
    private lorenzHeads: THREE.Mesh[] = [];
    private bodyInstanced: THREE.InstancedMesh | null = null;
    private bodyTrails: TrailBuffer[] = [];
    private pendulumTrail: TrailBuffer | null = null;
    private pendulumArm1: THREE.Mesh | null = null;
    private pendulumArm2: THREE.Mesh | null = null;
    private pendulumBob1: THREE.Mesh | null = null;
    private pendulumBob2: THREE.Mesh | null = null;
    private logisticPoints: THREE.Points | null = null;
    private sensitivityLines: THREE.LineSegments | null = null;
    private sensitivityBasePos: Float32Array | null = null;

    private readonly dummyMatrix = new THREE.Matrix4();

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        this.rebuildMode();
    }

    getModes(): ModeSpec[] {
        return CHAOS_MODES;
    }

    getActiveModeId(): string {
        return this.modeId;
    }

    setMode(modeId: string): void {
        if (!CHAOS_MODES.some((m) => m.id === modeId)) return;
        this.modeId = modeId;
        const spec = CHAOS_MODES.find((m) => m.id === modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuildMode();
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
        const spec = CHAOS_MODES.find((m) => m.id === this.modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuildMode();
        this.ctx?.wake();
    }

    getTelemetry(): TelemetryItem[] {
        if (this.modeId === 'three-body') {
            return [
                { label: '|ΔE/E₀|', value: this.threeBody.relativeEnergyError().toExponential(2) },
                { label: '|P_tot|', value: this.threeBody.totalMomentumNorm().toExponential(1) },
            ];
        }
        if (this.modeId === 'pendulum') {
            return [
                { label: '|ΔE/E₀|', value: this.pendulum.relativeEnergyError().toExponential(2) },
                { label: 'E', value: `${this.pendulum.totalEnergy().toFixed(1)} J` },
            ];
        }
        if (this.modeId === 'lorenz' || this.modeId === 'sensitivity') {
            return [
                { label: '||δZ||', value: this.lorenz.separation().toFixed(3) },
                { label: 't', value: `${this.lorenz.time.toFixed(1)} s` },
            ];
        }
        return [
            { label: 'r∞', value: '3.56995' },
            { label: 'δ', value: '4.66920' },
        ];
    }

    private applyParam(value: number): void {
        if (this.modeId === 'lorenz' || this.modeId === 'sensitivity') {
            this.lorenz.reset(value);
            this.lorenzTrails.forEach((tr) => {
                tr.count = 0;
                tr.line.geometry.setDrawRange(0, 0);
            });
        } else if (this.modeId === 'three-body') {
            this.threeBody.reset(value);
            this.bodyTrails.forEach((tr) => {
                tr.count = 0;
                tr.line.geometry.setDrawRange(0, 0);
            });
        } else if (this.modeId === 'pendulum') {
            this.pendulum.reset(value);
            if (this.pendulumTrail) {
                this.pendulumTrail.count = 0;
                this.pendulumTrail.line.geometry.setDrawRange(0, 0);
            }
        } else if (this.modeId === 'logistic' && this.logisticPoints) {
            (this.logisticPoints.material as THREE.PointsMaterial).size = value;
        }
    }

    private createTrail(maxPts: number, colorHex: number, opacity: number): TrailBuffer {
        const arr = new Float32Array(maxPts * 3);
        const geo = new THREE.BufferGeometry();
        const posAttr = new THREE.BufferAttribute(arr, 3);
        posAttr.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('position', posAttr);
        geo.setDrawRange(0, 0);
        const mat = new THREE.LineBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity,
        });
        const line = new THREE.Line(geo, mat);
        line.frustumCulled = false;
        return { line, posAttr, arr, count: 0, max: maxPts };
    }

    private pushTrailPoint(tb: TrailBuffer, x: number, y: number, z: number): void {
        if (tb.count < tb.max) {
            const idx = tb.count * 3;
            tb.arr[idx] = x;
            tb.arr[idx + 1] = y;
            tb.arr[idx + 2] = z;
            tb.count++;
        } else {
            tb.arr.copyWithin(0, 3);
            const idx = (tb.max - 1) * 3;
            tb.arr[idx] = x;
            tb.arr[idx + 1] = y;
            tb.arr[idx + 2] = z;
        }
        tb.line.geometry.setDrawRange(0, tb.count);
        tb.posAttr.needsUpdate = true;
    }

    private clearGroup(): void {
        if (this.activeGroup && this.ctx) {
            this.ctx.scene.remove(this.activeGroup);
            this.registry.disposeGroup(this.activeGroup);
        }
        this.activeGroup = null;
        this.lorenzTrails = [];
        this.lorenzHeads = [];
        this.bodyInstanced = null;
        this.bodyTrails = [];
        this.pendulumTrail = null;
        this.pendulumArm1 = null;
        this.pendulumArm2 = null;
        this.pendulumBob1 = null;
        this.pendulumBob2 = null;
        this.logisticPoints = null;
        this.sensitivityLines = null;
        this.sensitivityBasePos = null;
    }

    private rebuildMode(): void {
        this.clearGroup();
        if (!this.ctx) return;

        const group = new THREE.Group();
        group.name = `chaos_${this.modeId}`;

        if (this.modeId === 'lorenz') {
            this.lorenz.reset(this.lorenz.stateB[0] - this.lorenz.stateA[0]);
            const colors = [0xc084fc, 0x22d3ee];
            const headGeo = new THREE.SphereGeometry(0.45, 16, 16);
            for (let i = 0; i < 2; i++) {
                const tr = this.createTrail(1200, colors[i], 0.85);
                group.add(tr.line);
                this.lorenzTrails.push(tr);

                const head = new THREE.Mesh(headGeo, new THREE.MeshBasicMaterial({ color: colors[i] }));
                group.add(head);
                this.lorenzHeads.push(head);
            }
        } else if (this.modeId === 'three-body') {
            this.threeBody.reset(this.threeBody.mass[2]);
            const colors = [0xc084fc, 0xf8fafc, 0x22d3ee];
            const sphereGeo = new THREE.SphereGeometry(1.15, 24, 24);
            const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
            const inst = new THREE.InstancedMesh(sphereGeo, mat, 3);
            for (let i = 0; i < 3; i++) {
                inst.setColorAt(i, new THREE.Color(colors[i]));
                const tr = this.createTrail(600, colors[i], 0.72);
                group.add(tr.line);
                this.bodyTrails.push(tr);
            }
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
            group.add(inst);
            this.bodyInstanced = inst;
        } else if (this.modeId === 'pendulum') {
            this.pendulum.reset(this.pendulum.a2 - this.pendulum.a1);
            const armGeo = new THREE.CylinderGeometry(0.18, 0.18, 10, 12);
            const bobGeo = new THREE.SphereGeometry(0.55, 20, 20);
            this.pendulumArm1 = new THREE.Mesh(armGeo, new THREE.MeshBasicMaterial({ color: 0xc084fc }));
            this.pendulumArm2 = new THREE.Mesh(armGeo, new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
            this.pendulumBob1 = new THREE.Mesh(bobGeo, new THREE.MeshBasicMaterial({ color: 0xc084fc }));
            this.pendulumBob2 = new THREE.Mesh(bobGeo, new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
            this.pendulumTrail = this.createTrail(320, 0x22d3ee, 0.8);
            group.add(
                this.pendulumArm1,
                this.pendulumArm2,
                this.pendulumBob1,
                this.pendulumBob2,
                this.pendulumTrail.line,
            );
        } else if (this.modeId === 'logistic') {
            const { positions, colors } = generateLogisticCloud(2.8, 4.0, 0.002);
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            const mat = new THREE.PointsMaterial({
                size: 0.16,
                vertexColors: true,
                transparent: true,
                opacity: 0.8,
                depthWrite: false,
            });
            this.logisticPoints = new THREE.Points(geo, mat);
            group.add(this.logisticPoints);
        } else if (this.modeId === 'sensitivity') {
            this.lorenz.reset(0.002);
            const ico = new THREE.IcosahedronGeometry(12, 3);
            const wire = new THREE.WireframeGeometry(ico);
            ico.dispose();
            this.sensitivityBasePos = Float32Array.from(wire.attributes.position.array as Float32Array);
            const mat = new THREE.LineBasicMaterial({
                color: 0xc084fc,
                transparent: true,
                opacity: 0.65,
            });
            this.sensitivityLines = new THREE.LineSegments(wire, mat);
            group.add(this.sensitivityLines);
        }

        this.registry.trackGroup(group);
        this.activeGroup = group;
        this.ctx.scene.add(group);
        this.syncVisuals(0);
    }

    private syncVisuals(dt: number): void {
        if (this.modeId === 'lorenz') {
            const states = [this.lorenz.stateA, this.lorenz.stateB];
            for (let i = 0; i < 2; i++) {
                const s = states[i];
                const x = s[0] * 0.55;
                const y = s[1] * 0.55;
                const z = (s[2] - 25) * 0.55;
                this.lorenzHeads[i]?.position.set(x, y, z);
                if (dt > 0 || (this.lorenzTrails[i]?.count ?? 0) === 0) {
                    this.pushTrailPoint(this.lorenzTrails[i], x, y, z);
                }
            }
        } else if (this.modeId === 'three-body' && this.bodyInstanced) {
            const pos = this.threeBody.pos;
            for (let i = 0; i < 3; i++) {
                const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
                this.dummyMatrix.makeTranslation(x, y, z);
                this.bodyInstanced.setMatrixAt(i, this.dummyMatrix);
                if (dt > 0 || (this.bodyTrails[i]?.count ?? 0) === 0) {
                    this.pushTrailPoint(this.bodyTrails[i], x, y, z);
                }
            }
            this.bodyInstanced.instanceMatrix.needsUpdate = true;
        } else if (this.modeId === 'pendulum' && this.pendulumArm1 && this.pendulumArm2) {
            const { x1, y1, x2, y2, a1, a2 } = this.pendulum.positions();
            this.pendulumArm1.position.set(x1 * 0.5, y1 * 0.5, 0);
            this.pendulumArm1.rotation.z = a1;
            this.pendulumArm2.position.set(x1 + (x2 - x1) * 0.5, y1 + (y2 - y1) * 0.5, 0);
            this.pendulumArm2.rotation.z = a2;
            this.pendulumBob1?.position.set(x1, y1, 0);
            this.pendulumBob2?.position.set(x2, y2, 0);
            if (this.pendulumTrail && (dt > 0 || this.pendulumTrail.count === 0)) {
                this.pushTrailPoint(this.pendulumTrail, x2, y2, 0);
            }
        } else if (this.modeId === 'sensitivity' && this.sensitivityLines && this.sensitivityBasePos) {
            const sep = Math.min(3.0, this.lorenz.separation() * 0.08);
            const posAttr = this.sensitivityLines.geometry.attributes.position as THREE.BufferAttribute;
            const arr = posAttr.array as Float32Array;
            const base = this.sensitivityBasePos;
            const t = this.lorenz.time;
            for (let i = 0; i < base.length; i += 3) {
                arr[i] = base[i] + Math.sin(t * 2.2 + base[i] * 0.4) * sep;
                arr[i + 1] = base[i + 1] + Math.cos(t * 2.7 + base[i + 1] * 0.4) * sep;
                arr[i + 2] = base[i + 2] + Math.sin(t * 3.1 + base[i + 2] * 0.4) * sep;
            }
            posAttr.needsUpdate = true;
        }
    }

    update(realDt: number, _elapsed: number): void {
        if (realDt <= 0) return;
        const dt = realDt * this.timeScale;

        if (this.modeId === 'lorenz' || this.modeId === 'sensitivity') {
            this.lorenz.step(dt * 0.9, 4);
        } else if (this.modeId === 'three-body') {
            this.threeBody.step(dt * 1.1, 6);
        } else if (this.modeId === 'pendulum') {
            this.pendulum.step(dt * 1.8, 6);
        }
        this.syncVisuals(dt);
    }

    isSettled(): boolean {
        return this.modeId === 'logistic';
    }

    dispose(): void {
        this.clearGroup();
        this.ctx = null;
    }
}
