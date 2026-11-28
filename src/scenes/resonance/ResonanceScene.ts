import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import { chladniGrainStep, createKuramotoScratch, kuramotoLockingThreshold, kuramotoStep } from '../../physics/quantum';
import {
    etaFromQ,
    inspiralPhase,
    inspiralSeparationM,
    inspiralTimeToCoalescenceM,
} from '../../physics/relativity';
import { RESONANCE_MODES } from './resonance.modes';

const N_OSC = 48;
/** Natural frequencies (rad/s) of the 48 Kuramoto oscillators; ⟨ω⟩ = 1.578 (≈ 0.25 Hz). */
export const RESONANCE_OMEGAS: Float64Array = Float64Array.from({ length: N_OSC }, (_, i) => 1.6 + ((i % 7) - 3) * 0.35);

const GRAINS = 5000;
const PLATE = 24;
/** Grain clamp margin in plate units (matches the old ±11.8 world-unit wall). */
const PLATE_LO = 0.2 / PLATE;

/** Inspiral: world units = GM/c², start at r₀ = 12, restart at r = 6. */
const R0 = 12;
const R_STOP = 6;
/** Scene time: GM/c³ per (scaled) real second. */
const M_PER_SEC = 120;
const TWO_PI = Math.PI * 2;

export class ResonanceScene implements SceneModule {
    readonly id = 'resonance';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private group: THREE.Group | null = null;

    private modeId = 'cymatics';
    private modeM = 4;
    private massRatio = 1;
    private eta = 0.25;
    private pilotK = 3.0;
    private kuramotoK = 2.0;
    private kuramotoKL = 1.5;
    private timeScale = 1.0;

    private uniforms = {
        uTime: { value: 0 },
        uM: { value: 4.0 },
        uK: { value: 3.0 },
        uT: { value: 0 },
        uEta: { value: 0.25 },
        uR0: { value: R0 },
        uPhi0: { value: 0 },
        uRNow: { value: R0 },
    };

    private sandPts: THREE.Points | null = null;
    private readonly grainUv = new Float64Array(GRAINS * 2);
    /** Inspiral clock (GM/c³ since r₀), current separation and phase offset φ₀. */
    private tM = 0;
    private binaryR = R0;
    private phi0 = 0;
    private bodyA: THREE.Mesh | null = null;
    private bodyB: THREE.Mesh | null = null;
    private kuramotoInst: THREE.InstancedMesh | null = null;
    private readonly kuramotoPhases = new Float64Array(N_OSC);
    private readonly kuramotoScratch = createKuramotoScratch(N_OSC);
    private orderParam = 0;
    private readonly dummyMat = new THREE.Matrix4();

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        this.kuramotoKL = kuramotoLockingThreshold(RESONANCE_OMEGAS);
        this.resetPhases();
        this.rebuild();
    }

    getModes(): ModeSpec[] {
        return RESONANCE_MODES;
    }

    getActiveModeId(): string {
        return this.modeId;
    }

    setMode(modeId: string): void {
        const spec = RESONANCE_MODES.find((m) => m.id === modeId);
        if (!spec) return;
        this.modeId = modeId;
        this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    setParam(value: number): void {
        this.applyParam(value);
        this.ctx?.wake();
    }

    setTimeScale(scale: number): void {
        if (!Number.isFinite(scale)) return;
        this.timeScale = Math.max(0.1, Math.min(3.0, scale));
    }

    reset(): void {
        this.restartInspiral(0);
        this.resetPhases();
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
                { label: 'r', value: `${this.binaryR.toFixed(1)} GM/c²` },
                { label: 'τ', value: `${inspiralTimeToCoalescenceM(this.binaryR, this.eta).toFixed(0)} GM/c³` },
            ];
        }
        if (this.modeId === 'pilot') {
            return [
                { label: 'k', value: `${this.pilotK.toFixed(1)} (display units)` },
                { label: 'λ', value: (TWO_PI / this.pilotK).toFixed(2) },
            ];
        }
        return [
            { label: 'Order R', value: this.orderParam.toFixed(2) },
            { label: 'K', value: `${this.kuramotoK.toFixed(1)} s⁻¹` },
            { label: 'K/K_L', value: (this.kuramotoK / this.kuramotoKL).toFixed(1) },
        ];
    }

    private applyParam(val: number): void {
        if (!Number.isFinite(val)) return;
        if (this.modeId === 'cymatics') {
            this.modeM = Math.max(2, Math.min(7, Math.round(val)));
            this.uniforms.uM.value = this.modeM;
        } else if (this.modeId === 'gravity') {
            this.setMassRatio(Math.max(0.1, Math.min(1, val)));
        } else if (this.modeId === 'pilot') {
            this.pilotK = Math.max(1, Math.min(6, val));
            this.uniforms.uK.value = this.pilotK;
        } else if (this.modeId === 'neural') {
            this.kuramotoK = Math.max(0, Math.min(3.2, val));
        }
    }

    /** Change q while keeping the current separation and orbital phase continuous. */
    private setMassRatio(q: number): void {
        const etaOld = this.eta;
        const etaNew = etaFromQ(q);
        this.massRatio = q;
        if (etaNew === etaOld) {
            this.syncBodyScale();
            return;
        }
        const r = this.binaryR;
        const phiNow = this.phi0 + inspiralPhase(R0, r, etaOld);
        this.eta = etaNew;
        this.tM = Math.max(0, inspiralTimeToCoalescenceM(R0, etaNew) - inspiralTimeToCoalescenceM(r, etaNew));
        this.phi0 = (phiNow - inspiralPhase(R0, r, etaNew)) % TWO_PI;
        this.uniforms.uEta.value = etaNew;
        this.uniforms.uPhi0.value = this.phi0;
        this.syncBodyScale();
    }

    private restartInspiral(phiCarry: number): void {
        this.tM = 0;
        this.binaryR = R0;
        this.phi0 = phiCarry % TWO_PI;
        this.uniforms.uT.value = 0;
        this.uniforms.uRNow.value = R0;
        this.uniforms.uPhi0.value = this.phi0;
    }

    private resetPhases(): void {
        for (let i = 0; i < N_OSC; i++) this.kuramotoPhases[i] = (i / N_OSC) * TWO_PI;
        this.orderParam = 0;
    }

    private syncBodyScale(): void {
        // Lighter body drawn with radius ∝ m^{1/3}
        this.bodyB?.scale.setScalar(Math.cbrt(this.massRatio));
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
            // Analytical GPU Chladni nodal contours (membrane approximation)
            const plate = new THREE.Mesh(
                new THREE.PlaneGeometry(PLATE, PLATE, 1, 1).rotateX(-Math.PI / 2),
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

            // Plate (u, v) ∈ [0, 1]²; PlaneGeometry rotated −90° about x maps v → −z
            const pos = new Float32Array(GRAINS * 3);
            for (let i = 0; i < GRAINS; i++) {
                this.grainUv[2 * i] = PLATE_LO + Math.random() * (1 - 2 * PLATE_LO);
                this.grainUv[2 * i + 1] = PLATE_LO + Math.random() * (1 - 2 * PLATE_LO);
                pos[i * 3 + 1] = 0.05;
            }
            const pGeo = new THREE.BufferGeometry();
            pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            this.sandPts = new THREE.Points(
                pGeo,
                new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.14, transparent: true, opacity: 0.9 }),
            );
            this.writeGrains();
            g.add(this.sandPts);
        } else if (this.modeId === 'gravity') {
            this.restartInspiral(0);
            this.uniforms.uEta.value = this.eta;
            const surface = new THREE.Mesh(
                new THREE.PlaneGeometry(32, 32, 110, 110).rotateX(-Math.PI / 2),
                new THREE.ShaderMaterial({
                    uniforms: this.uniforms,
                    transparent: true,
                    side: THREE.DoubleSide,
                    // Mirrors gwStrainPlus (relativity.ts): outgoing retarded phase, wave speed c/4,
                    // amplitude 2η/(max(R, 4)·r_ret), held at r₀ while t_ret < 0. Height ×110 for display.
                    vertexShader: /* glsl */ `
                        uniform float uT;
                        uniform float uEta;
                        uniform float uR0;
                        uniform float uPhi0;
                        uniform float uRNow;
                        varying float vStrain;
                        void main() {
                            vec3 p = position;
                            float R = length(p.xz);
                            float theta = atan(-p.z, p.x);
                            float tr = uT - R * 4.0;
                            float r = uR0;
                            float phi = tr * pow(uR0, -1.5);
                            if (tr >= 0.0) {
                                r = pow(max(pow(uR0, 4.0) - 51.2 * uEta * tr, 1.0), 0.25);
                                phi = (pow(uR0, 2.5) - pow(r, 2.5)) / (32.0 * uEta);
                            }
                            float h = 220.0 * uEta / (max(R, 4.0) * r) * cos(2.0 * (uPhi0 + phi - theta));
                            h *= smoothstep(uRNow * 0.35, uRNow * 0.8, R);
                            p.y += h;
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
            this.syncBodyScale();
            g.add(this.bodyA, this.bodyB);
            this.placeBodies();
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
                N_OSC,
            );
            const c = new THREE.Color();
            for (let i = 0; i < N_OSC; i++) {
                c.setHSL(0.54 + (i / N_OSC) * 0.18, 0.85, 0.62);
                inst.setColorAt(i, c);
            }
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
            this.kuramotoInst = inst;
            g.add(inst);
            this.placeOscillators();
        }

        this.registry.trackGroup(g);
        this.group = g;
        this.ctx.scene.add(g);
    }

    private writeGrains(): void {
        if (!this.sandPts) return;
        const posAttr = this.sandPts.geometry.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        for (let i = 0; i < GRAINS; i++) {
            arr[i * 3] = (this.grainUv[2 * i] - 0.5) * PLATE;
            arr[i * 3 + 2] = (0.5 - this.grainUv[2 * i + 1]) * PLATE;
        }
        posAttr.needsUpdate = true;
    }

    /** Bodies in the centre-of-mass frame: m₁ at +(q/(1+q)) r n̂, m₂ at −(1/(1+q)) r n̂. */
    private placeBodies(): void {
        if (!this.bodyA || !this.bodyB) return;
        const phi = this.phi0 + inspiralPhase(R0, this.binaryR, this.eta);
        const nx = Math.cos(phi);
        const nz = -Math.sin(phi);
        const q = this.massRatio;
        const a = (this.binaryR * q) / (1 + q);
        const b = this.binaryR / (1 + q);
        this.bodyA.position.set(nx * a, 0.3, nz * a);
        this.bodyB.position.set(-nx * b, 0.3, -nz * b);
    }

    private placeOscillators(): void {
        if (!this.kuramotoInst) return;
        for (let i = 0; i < N_OSC; i++) {
            const th = this.kuramotoPhases[i];
            const ang = (i / N_OSC) * TWO_PI;
            const r = 9.5 + Math.sin(th) * 2.2;
            this.dummyMat.makeTranslation(Math.cos(ang) * r, Math.cos(th) * 2.0, Math.sin(ang) * r);
            this.kuramotoInst.setMatrixAt(i, this.dummyMat);
        }
        this.kuramotoInst.instanceMatrix.needsUpdate = true;
    }

    update(realDt: number, elapsed: number): void {
        const dt = realDt * this.timeScale;
        this.uniforms.uTime.value = elapsed * this.timeScale;
        if (!(dt > 0)) return;

        if (this.modeId === 'cymatics' && this.sandPts) {
            chladniGrainStep(this.grainUv, this.modeM, this.modeM + 1, dt, PLATE_LO);
            this.writeGrains();
        } else if (this.modeId === 'gravity' && this.bodyA) {
            this.tM += dt * M_PER_SEC;
            const r = inspiralSeparationM(R0, this.eta, this.tM);
            if (r <= R_STOP) {
                // Leading order fails near merger: restart the inspiral at r₀
                this.restartInspiral(this.phi0 + inspiralPhase(R0, R_STOP, this.eta));
            } else {
                this.binaryR = r;
            }
            this.uniforms.uT.value = this.tM;
            this.uniforms.uRNow.value = this.binaryR;
            this.placeBodies();
        } else if (this.modeId === 'neural' && this.kuramotoInst) {
            this.orderParam = kuramotoStep(this.kuramotoPhases, RESONANCE_OMEGAS, this.kuramotoK, dt, this.kuramotoScratch);
            this.placeOscillators();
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
