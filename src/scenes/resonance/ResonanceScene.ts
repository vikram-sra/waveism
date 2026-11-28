import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import { chladniAmplitude, petersMathewsDrDt } from '../../physics/quantum';
import { RESONANCE_MODES } from './resonance.modes';

export class ResonanceScene implements SceneModule {
    readonly id = 'resonance';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private group: THREE.Group | null = null;

    private modeId = 'cymatics';
    private modeM = 4;
    private chirpRate = 0.5;
    private pilotK = 3.0;
    private kuramotoK = 0.6;
    private timeScale = 1.0;

    private uniforms = {
        uTime: { value: 0 },
        uM: { value: 4.0 },
        uK: { value: 3.0 },
        uBinaryR: { value: 6.5 },
        uBinaryAngle: { value: 0.0 },
    };

    private sandPts: THREE.Points | null = null;
    private binaryR = 6.5;
    private binaryAngle = 0;
    private bodyA: THREE.Mesh | null = null;
    private bodyB: THREE.Mesh | null = null;
    private kuramotoInst: THREE.InstancedMesh | null = null;
    private readonly kuramotoPhases = new Float64Array(48);
    private readonly kuramotoOmegas = new Float64Array(48);
    private orderParam = 0;
    private readonly dummyMat = new THREE.Matrix4();

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        for (let i = 0; i < 48; i++) {
            this.kuramotoPhases[i] = (i / 48) * Math.PI * 2;
            this.kuramotoOmegas[i] = 1.6 + ((i % 7) - 3) * 0.35;
        }
        this.rebuild();
    }

    getModes(): ModeSpec[] {
        return RESONANCE_MODES;
    }

    getActiveModeId(): string {
        return this.modeId;
    }

    setMode(modeId: string): void {
        if (!RESONANCE_MODES.some((m) => m.id === modeId)) return;
        this.modeId = modeId;
        const spec = RESONANCE_MODES.find((m) => m.id === modeId);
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
        this.binaryR = 6.5;
        this.binaryAngle = 0;
        const spec = RESONANCE_MODES.find((m) => m.id === this.modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    getTelemetry(): TelemetryItem[] {
        if (this.modeId === 'cymatics') {
            return [
                { label: '(m, n)', value: `(${this.modeM}, ${this.modeM + 1})` },
                { label: 'Grains', value: '5,000' },
            ];
        }
        if (this.modeId === 'gravity') {
            return [
                { label: 'r', value: `${this.binaryR.toFixed(2)} R₀` },
                { label: 'dr/dt', value: `${petersMathewsDrDt(this.binaryR, 85 * this.chirpRate).toFixed(2)}` },
            ];
        }
        if (this.modeId === 'pilot') {
            return [{ label: 'k', value: `${this.pilotK.toFixed(1)} m⁻¹` }];
        }
        return [
            { label: 'Order R', value: this.orderParam.toFixed(2) },
            { label: 'K', value: `${(this.kuramotoK * 100).toFixed(0)}%` },
        ];
    }

    private applyParam(val: number): void {
        if (this.modeId === 'cymatics') {
            this.modeM = Math.max(2, Math.min(7, Math.round(val)));
            this.uniforms.uM.value = this.modeM;
        } else if (this.modeId === 'gravity') {
            this.chirpRate = Math.max(0.1, Math.min(1.0, val / 100));
        } else if (this.modeId === 'pilot') {
            this.pilotK = Math.max(1, Math.min(6, val));
            this.uniforms.uK.value = this.pilotK;
        } else if (this.modeId === 'neural') {
            this.kuramotoK = Math.max(0, Math.min(1, val / 100));
        }
    }

    private clear(): void {
        if (this.group && this.ctx) {
            this.ctx.scene.remove(this.group);
            this.registry.disposeGroup(this.group);
        }
        this.group = null;
        this.sandPts = null;
        this.bodyA = null;
        this.bodyB = null;
        this.kuramotoInst = null;
    }

    private rebuild(): void {
        this.clear();
        if (!this.ctx) return;
        const g = new THREE.Group();

        if (this.modeId === 'cymatics') {
            // Analytical GPU Chladni nodal contours
            const plate = new THREE.Mesh(
                new THREE.PlaneGeometry(24, 24, 1, 1).rotateX(-Math.PI / 2),
                new THREE.ShaderMaterial({
                    uniforms: this.uniforms,
                    transparent: true,
                    side: THREE.DoubleSide,
                    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
                    fragmentShader: /* glsl */ `
                        uniform float uM;
                        varying vec2 vUv;
                        void main() {
                            float m = uM;
                            float n = uM + 1.0;
                            float amp = cos(m * 3.14159 * vUv.x) * cos(n * 3.14159 * vUv.y)
                                      - cos(n * 3.14159 * vUv.x) * cos(m * 3.14159 * vUv.y);
                            float nodal = 1.0 - smoothstep(0.0, 1.6, abs(amp) / max(fwidth(amp), 1e-4));
                            vec3 col = mix(vec3(0.03, 0.06, 0.12), vec3(0.22, 0.82, 0.98), nodal * 0.85 + abs(amp) * 0.15);
                            gl_FragColor = vec4(col, 0.9);
                        }
                    `,
                }),
            );
            plate.position.y = -0.2;
            g.add(plate);

            const count = 5000;
            const pos = new Float32Array(count * 3);
            for (let i = 0; i < count; i++) {
                pos[i * 3] = (Math.random() - 0.5) * 23;
                pos[i * 3 + 1] = 0.05;
                pos[i * 3 + 2] = (Math.random() - 0.5) * 23;
            }
            const pGeo = new THREE.BufferGeometry();
            pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            this.sandPts = new THREE.Points(
                pGeo,
                new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.14, transparent: true, opacity: 0.9 }),
            );
            g.add(this.sandPts);
        } else if (this.modeId === 'gravity') {
            this.binaryR = 6.5;
            const surface = new THREE.Mesh(
                new THREE.PlaneGeometry(32, 32, 110, 110).rotateX(-Math.PI / 2),
                new THREE.ShaderMaterial({
                    uniforms: this.uniforms,
                    transparent: true,
                    side: THREE.DoubleSide,
                    vertexShader: /* glsl */ `
                        uniform float uTime;
                        uniform float uBinaryR;
                        uniform float uBinaryAngle;
                        varying float vStrain;
                        void main() {
                            vec3 p = position;
                            float r = max(1.2, length(p.xz));
                            float theta = atan(p.z, p.x);
                            float omega = 12.0 / pow(max(1.5, uBinaryR), 1.5);
                            float h = 1.6 * sin(2.0 * (theta - uBinaryAngle) - r * omega * 0.45) / sqrt(r);
                            p.y += h * smoothstep(uBinaryR * 0.4, uBinaryR * 0.9, r);
                            vStrain = h;
                            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                        }
                    `,
                    fragmentShader: /* glsl */ `
                        varying float vStrain;
                        void main() {
                            float line = 1.0 - smoothstep(0.0, 1.4, abs(fract(vStrain * 2.0 - 0.5) - 0.5) / max(fwidth(vStrain * 2.0), 1e-4));
                            vec3 col = mix(vec3(0.05, 0.1, 0.2), vec3(0.22, 0.78, 0.98), clamp(0.5 + vStrain * 0.6, 0.0, 1.0));
                            col += vec3(0.35) * line;
                            gl_FragColor = vec4(col, 0.85);
                        }
                    `,
                }),
            );
            g.add(surface);
            const sGeo = new THREE.SphereGeometry(0.8, 20, 20);
            this.bodyA = new THREE.Mesh(sGeo, new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
            this.bodyB = new THREE.Mesh(sGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
            g.add(this.bodyA, this.bodyB);
        } else if (this.modeId === 'pilot') {
            const wave = new THREE.Mesh(
                new THREE.PlaneGeometry(28, 28, 120, 120).rotateX(-Math.PI / 2),
                new THREE.ShaderMaterial({
                    uniforms: this.uniforms,
                    transparent: true,
                    side: THREE.DoubleSide,
                    vertexShader: /* glsl */ `
                        uniform float uTime;
                        uniform float uK;
                        varying float vH;
                        void main() {
                            vec3 p = position;
                            float r = length(p.xz);
                            float h = 1.5 * sin(uK * r - uTime * 3.0) * exp(-0.08 * r);
                            p.y += h;
                            vH = h;
                            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                        }
                    `,
                    fragmentShader: /* glsl */ `
                        varying float vH;
                        void main() {
                            float iso = 1.0 - smoothstep(0.0, 1.4, abs(fract(vH * 1.5 - 0.5) - 0.5) / max(fwidth(vH * 1.5), 1e-4));
                            vec3 col = mix(vec3(0.04, 0.08, 0.16), vec3(0.65, 0.55, 0.98), clamp(0.5 + vH * 0.4, 0.0, 1.0));
                            col += vec3(0.4) * iso;
                            gl_FragColor = vec4(col, 0.88);
                        }
                    `,
                }),
            );
            g.add(wave);
        } else if (this.modeId === 'neural') {
            const inst = new THREE.InstancedMesh(
                new THREE.SphereGeometry(0.45, 16, 16),
                new THREE.MeshBasicMaterial({ color: 0xffffff }),
                48,
            );
            const c = new THREE.Color();
            for (let i = 0; i < 48; i++) {
                c.setHSL(0.54 + (i / 48) * 0.18, 0.85, 0.62);
                inst.setColorAt(i, c);
            }
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
            this.kuramotoInst = inst;
            g.add(inst);
        }

        this.registry.trackGroup(g);
        this.group = g;
        this.ctx.scene.add(g);
    }

    update(realDt: number, elapsed: number): void {
        const dt = realDt * this.timeScale;
        this.uniforms.uTime.value = elapsed * this.timeScale;

        if (this.modeId === 'cymatics' && this.sandPts && dt > 0) {
            const posAttr = this.sandPts.geometry.attributes.position as THREE.BufferAttribute;
            const arr = posAttr.array as Float32Array;
            const m = this.modeM;
            const n = m + 1;
            const eps = 0.01;
            for (let i = 0; i < arr.length; i += 3) {
                const u = arr[i] / 24 + 0.5;
                const v = arr[i + 2] / 24 + 0.5;
                const a = chladniAmplitude(u, v, m, n);
                const ax = chladniAmplitude(u + eps, v, m, n);
                const av = chladniAmplitude(u, v + eps, m, n);
                const gx = (ax * ax - a * a) / eps;
                const gz = (av * av - a * a) / eps;
                arr[i] = Math.max(-11.8, Math.min(11.8, arr[i] - gx * dt * 0.9));
                arr[i + 2] = Math.max(-11.8, Math.min(11.8, arr[i + 2] - gz * dt * 0.9));
            }
            posAttr.needsUpdate = true;
        } else if (this.modeId === 'gravity' && this.bodyA && this.bodyB) {
            if (dt > 0) {
                this.binaryR += petersMathewsDrDt(this.binaryR, 85 * this.chirpRate) * dt * 0.12;
                if (this.binaryR <= 1.35) this.binaryR = 6.5;
                const omega = 12 / Math.pow(this.binaryR, 1.5);
                this.binaryAngle += omega * dt;
            }
            this.uniforms.uBinaryR.value = this.binaryR;
            this.uniforms.uBinaryAngle.value = this.binaryAngle;
            const x = Math.cos(this.binaryAngle) * this.binaryR;
            const z = Math.sin(this.binaryAngle) * this.binaryR;
            this.bodyA.position.set(x, 0.3, z);
            this.bodyB.position.set(-x, 0.3, -z);
        } else if (this.modeId === 'neural' && this.kuramotoInst) {
            const N = 48;
            const kGain = this.kuramotoK * 3.2;
            let sumCos = 0, sumSin = 0;
            for (let i = 0; i < N; i++) {
                sumCos += Math.cos(this.kuramotoPhases[i]);
                sumSin += Math.sin(this.kuramotoPhases[i]);
            }
            this.orderParam = Math.hypot(sumCos, sumSin) / N;
            const meanPsi = Math.atan2(sumSin, sumCos);

            for (let i = 0; i < N; i++) {
                if (dt > 0) {
                    const dTheta = this.kuramotoOmegas[i] + kGain * this.orderParam * Math.sin(meanPsi - this.kuramotoPhases[i]);
                    this.kuramotoPhases[i] += dTheta * dt;
                }
                const ang = (i / N) * Math.PI * 2;
                const r = 9.5 + Math.sin(this.kuramotoPhases[i]) * 2.2;
                this.dummyMat.makeTranslation(Math.cos(ang) * r, Math.cos(this.kuramotoPhases[i]) * 2.0, Math.sin(ang) * r);
                this.kuramotoInst.setMatrixAt(i, this.dummyMat);
            }
            this.kuramotoInst.instanceMatrix.needsUpdate = true;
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
