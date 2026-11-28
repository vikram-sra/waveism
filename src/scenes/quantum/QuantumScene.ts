import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import {
    fraunhoferIntensity,
    sampleHydrogenOrbital,
    wavelengthToRgb,
    wkbTransmission,
} from '../../physics/quantum';
import { QUANTUM_MODES } from './quantum.modes';

export class QuantumScene implements SceneModule {
    readonly id = 'quantum';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private group: THREE.Group | null = null;

    private modeId = 'double-slit';
    private wavelengthNm = 500;
    private orbitalN = 3;
    private barrierNm = 40;
    private phaseDeg = 90;
    private crystalDrive = 0.6;
    private timeScale = 1.0;

    private slitUniforms = {
        uTime: { value: 0 },
        uWaveLen: { value: 3.4 },
        uColor: { value: new THREE.Color(0x22d3ee) },
    };
    private crystalInstanced: THREE.InstancedMesh | null = null;
    private tunnelPts: THREE.Points | null = null;
    private tunnelPhases: Float32Array | null = null;
    private superGroup: THREE.Group | null = null;
    private readonly dummyMat = new THREE.Matrix4();

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        this.rebuild();
    }

    getModes(): ModeSpec[] {
        return QUANTUM_MODES;
    }

    getActiveModeId(): string {
        return this.modeId;
    }

    setMode(modeId: string): void {
        if (!QUANTUM_MODES.some((m) => m.id === modeId)) return;
        this.modeId = modeId;
        const spec = QUANTUM_MODES.find((m) => m.id === modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    setParam(value: number): void {
        this.applyParam(value);
        if (this.modeId === 'orbitals' || this.modeId === 'tunneling') {
            this.rebuild();
        }
        this.ctx?.wake();
    }

    setTimeScale(scale: number): void {
        this.timeScale = Math.max(0.1, Math.min(3.0, scale));
    }

    reset(): void {
        const spec = QUANTUM_MODES.find((m) => m.id === this.modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    getTelemetry(): TelemetryItem[] {
        if (this.modeId === 'double-slit') {
            const peak = fraunhoferIntensity(0, 2000, 500, this.wavelengthNm);
            return [
                { label: 'λ', value: `${this.wavelengthNm.toFixed(0)} nm` },
                { label: 'I(0)', value: `${peak.toFixed(2)} I₀` },
            ];
        }
        if (this.modeId === 'orbitals') {
            const l = Math.max(0, this.orbitalN - 1);
            return [
                { label: 'n', value: `${this.orbitalN}` },
                { label: 'l', value: `${l}` },
                { label: 'Nodes', value: `${this.orbitalN - 1}` },
            ];
        }
        if (this.modeId === 'tunneling') {
            const T = wkbTransmission(0.025, this.barrierNm) * 100;
            return [
                { label: 'L', value: `${this.barrierNm.toFixed(0)} nm` },
                { label: 'T_WKB', value: `${T.toFixed(2)}%` },
            ];
        }
        if (this.modeId === 'superposition') {
            return [
                { label: 'φ', value: `${this.phaseDeg.toFixed(0)}°` },
                { label: '|α|²+|β|²', value: '1.00' },
            ];
        }
        return [
            { label: 'Subharmonic', value: '2T' },
            { label: 'Coupling', value: `${(this.crystalDrive * 100).toFixed(0)}%` },
        ];
    }

    private applyParam(val: number): void {
        switch (this.modeId) {
            case 'double-slit': {
                this.wavelengthNm = Math.max(400, Math.min(720, val));
                const [r, g, b] = wavelengthToRgb(this.wavelengthNm);
                this.slitUniforms.uColor.value.setRGB(r, g, b);
                this.slitUniforms.uWaveLen.value = 1.8 + ((this.wavelengthNm - 400) / 320) * 2.8;
                break;
            }
            case 'orbitals':
                this.orbitalN = Math.max(1, Math.min(4, Math.round(val)));
                break;
            case 'tunneling':
                this.barrierNm = Math.max(10, Math.min(100, val));
                break;
            case 'superposition':
                this.phaseDeg = Math.max(0, Math.min(360, val));
                break;
            case 'crystal':
                this.crystalDrive = Math.max(0.1, Math.min(1.0, val / 100));
                break;
        }
    }

    private clear(): void {
        if (this.group && this.ctx) {
            this.ctx.scene.remove(this.group);
            this.registry.disposeGroup(this.group);
        }
        this.group = null;
        this.crystalInstanced = null;
        this.tunnelPts = null;
        this.tunnelPhases = null;
        this.superGroup = null;
    }

    private rebuild(): void {
        this.clear();
        if (!this.ctx) return;
        const g = new THREE.Group();

        if (this.modeId === 'double-slit') {
            const planeGeo = new THREE.PlaneGeometry(34, 28, 128, 110);
            planeGeo.rotateX(-Math.PI / 2);
            const mat = new THREE.ShaderMaterial({
                uniforms: this.slitUniforms,
                transparent: true,
                side: THREE.DoubleSide,
                vertexShader: /* glsl */ `
                    uniform float uTime;
                    uniform float uWaveLen;
                    varying float vAmp;
                    varying vec2 vXz;
                    void main() {
                        vec3 p = position;
                        float d1 = length(p.xz - vec2(-3.2, -10.0));
                        float d2 = length(p.xz - vec2(3.2, -10.0));
                        float k = 6.28318 / uWaveLen;
                        float w1 = sin(k * d1 - uTime * 4.5) / sqrt(1.0 + d1 * 0.25);
                        float w2 = sin(k * d2 - uTime * 4.5) / sqrt(1.0 + d2 * 0.25);
                        float mask = smoothstep(-10.2, -9.2, p.z);
                        float h = (w1 + w2) * 1.45 * mask;
                        p.y += h;
                        vAmp = abs(w1 + w2) * mask;
                        vXz = p.xz;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                    }
                `,
                fragmentShader: /* glsl */ `
                    uniform vec3 uColor;
                    varying float vAmp;
                    varying vec2 vXz;
                    void main() {
                        float contour = 1.0 - smoothstep(0.0, 1.3, abs(fract(vAmp * 2.0 - 0.5) - 0.5) / max(fwidth(vAmp * 2.0), 1e-4));
                        vec3 col = mix(uColor * 0.2, uColor * 1.25, clamp(vAmp * 0.55, 0.0, 1.0));
                        col += vec3(0.35) * contour;
                        gl_FragColor = vec4(col, clamp(0.28 + vAmp * 0.45, 0.15, 0.95));
                    }
                `,
            });
            g.add(new THREE.Mesh(planeGeo, mat));

            // Slit barrier wall
            const wallMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
            const left = new THREE.Mesh(new THREE.BoxGeometry(11, 2.5, 0.6), wallMat);
            left.position.set(-9.5, 0.5, -10);
            const mid = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.5, 0.6), wallMat);
            mid.position.set(0, 0.5, -10);
            const right = new THREE.Mesh(new THREE.BoxGeometry(11, 2.5, 0.6), wallMat);
            right.position.set(9.5, 0.5, -10);
            g.add(left, mid, right);
        } else if (this.modeId === 'orbitals') {
            const l = Math.max(0, this.orbitalN - 1);
            const { positions, colors } = sampleHydrogenOrbital(this.orbitalN, l, 0, 7500);
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            const mat = new THREE.PointsMaterial({
                size: 0.28,
                vertexColors: true,
                transparent: true,
                opacity: 0.85,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            g.add(new THREE.Points(geo, mat));
        } else if (this.modeId === 'tunneling') {
            const widthWorld = 0.8 + (this.barrierNm / 100) * 6.5;
            const barrier = new THREE.Mesh(
                new THREE.BoxGeometry(widthWorld, 10, 10),
                new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.28, depthWrite: false }),
            );
            g.add(barrier);

            const count = 900;
            const pos = new Float32Array(count * 3);
            const col = new Float32Array(count * 3);
            const phases = new Float32Array(count * 3);
            const trans = wkbTransmission(0.025, this.barrierNm);
            for (let i = 0; i < count; i++) {
                phases[i * 3] = Math.random();
                phases[i * 3 + 1] = (Math.random() - 0.5) * 8;
                phases[i * 3 + 2] = (Math.random() - 0.5) * 8;
                const willTunnel = (i % 100) / 100 < trans;
                col[i * 3] = willTunnel ? 0.14 : 0.96;
                col[i * 3 + 1] = willTunnel ? 0.85 : 0.35;
                col[i * 3 + 2] = willTunnel ? 0.98 : 0.48;
            }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
            this.tunnelPhases = phases;
            this.tunnelPts = new THREE.Points(
                geo,
                new THREE.PointsMaterial({ size: 0.26, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }),
            );
            g.add(this.tunnelPts);
        } else if (this.modeId === 'superposition') {
            const sg = new THREE.Group();
            const ringGeo = new THREE.TorusGeometry(9, 0.08, 12, 96);
            sg.add(new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5 })));
            const ring2 = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.5 }));
            ring2.rotation.y = Math.PI / 2;
            sg.add(ring2);
            const vec = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 9, 12), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
            vec.position.y = 4.5;
            const pivot = new THREE.Group();
            pivot.name = 'bloch_pivot';
            pivot.add(vec);
            sg.add(pivot);
            this.superGroup = sg;
            g.add(sg);
        } else if (this.modeId === 'crystal') {
            // Single InstancedMesh for 36 Floquet lattice sites (36 -> 1 draw call)
            const geo = new THREE.IcosahedronGeometry(0.9, 0);
            const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true });
            const inst = new THREE.InstancedMesh(geo, mat, 36);
            const c = new THREE.Color();
            for (let i = 0; i < 36; i++) {
                c.setHSL((i % 6) / 12 + 0.5, 0.85, 0.62);
                inst.setColorAt(i, c);
            }
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
            this.crystalInstanced = inst;
            g.add(inst);
        }

        this.registry.trackGroup(g);
        this.group = g;
        this.ctx.scene.add(g);
    }

    update(realDt: number, elapsed: number): void {
        const t = elapsed * this.timeScale;
        this.slitUniforms.uTime.value = t;

        if (this.modeId === 'tunneling' && this.tunnelPts && this.tunnelPhases) {
            const posAttr = this.tunnelPts.geometry.attributes.position as THREE.BufferAttribute;
            const arr = posAttr.array as Float32Array;
            const phases = this.tunnelPhases;
            const trans = wkbTransmission(0.025, this.barrierNm);
            const halfW = 0.4 + (this.barrierNm / 100) * 3.25;

            for (let i = 0; i < phases.length / 3; i++) {
                phases[i * 3] = (phases[i * 3] + realDt * 0.45 * this.timeScale) % 1.0;
                const u = phases[i * 3];
                const willTunnel = (i % 100) / 100 < trans;
                let x = -14 + u * 28;
                if (!willTunnel && x > -halfW) {
                    x = -halfW - (x + halfW);
                }
                arr[i * 3] = x;
                arr[i * 3 + 1] = phases[i * 3 + 1];
                arr[i * 3 + 2] = phases[i * 3 + 2];
            }
            posAttr.needsUpdate = true;
        } else if (this.modeId === 'superposition' && this.superGroup) {
            const pivot = this.superGroup.getObjectByName('bloch_pivot');
            if (pivot) {
                const phiRad = THREE.MathUtils.degToRad(this.phaseDeg);
                pivot.rotation.set(Math.PI / 4, phiRad + t * 0.6, 0);
            }
        } else if (this.modeId === 'crystal' && this.crystalInstanced) {
            const rot = new THREE.Euler();
            const quat = new THREE.Quaternion();
            const pos = new THREE.Vector3();
            const scale = new THREE.Vector3(1, 1, 1);
            for (let i = 0; i < 36; i++) {
                const ix = (i % 6) - 2.5;
                const iy = Math.floor(i / 6) - 2.5;
                pos.set(ix * 3.4, iy * 3.4, Math.sin(t * 2.0 + (ix + iy) * this.crystalDrive) * 1.4);
                rot.set(t * 0.5, t * 0.5 * ((i % 2) === 0 ? 1 : -1), 0);
                quat.setFromEuler(rot);
                this.dummyMat.compose(pos, quat, scale);
                this.crystalInstanced.setMatrixAt(i, this.dummyMat);
            }
            this.crystalInstanced.instanceMatrix.needsUpdate = true;
        }
    }

    isSettled(): boolean {
        return this.modeId === 'orbitals';
    }

    dispose(): void {
        this.clear();
        this.ctx = null;
    }
}
