import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import { friedmannScaleFactor } from '../../physics/cosmology';
import { wavelengthToRgb } from '../../physics/quantum';
import { EXPANSION_MODES } from './expansion.modes';

export class ExpansionScene implements SceneModule {
    readonly id = 'expansion';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private group: THREE.Group | null = null;

    private modeId = 'hubble';
    private h0 = 70;
    private redshiftZ = 1.5;
    private cmbContrast = 4.0;
    private epochGyr = 13.8;
    private timeScale = 1.0;

    private galaxyInst: THREE.InstancedMesh | null = null;
    private galaxyBase: Float32Array | null = null;
    private scaleA = 1.0;
    private waveUniforms = {
        uTime: { value: 0 },
        uStretch: { value: 2.5 },
        uContrast: { value: 4.0 },
        uColor: { value: new THREE.Color(0xf97316) },
    };
    private epochRing: THREE.Mesh | null = null;
    private readonly dummyMat = new THREE.Matrix4();
    private readonly dummyCol = new THREE.Color();

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        this.rebuild();
    }

    getModes(): ModeSpec[] {
        return EXPANSION_MODES;
    }

    getActiveModeId(): string {
        return this.modeId;
    }

    setMode(modeId: string): void {
        if (!EXPANSION_MODES.some((m) => m.id === modeId)) return;
        this.modeId = modeId;
        const spec = EXPANSION_MODES.find((m) => m.id === modeId);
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
        this.scaleA = 1.0;
        const spec = EXPANSION_MODES.find((m) => m.id === this.modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    getTelemetry(): TelemetryItem[] {
        if (this.modeId === 'hubble') {
            return [
                { label: 'H₀', value: `${this.h0} km/s/Mpc` },
                { label: 'a(t)', value: this.scaleA.toFixed(2) },
            ];
        }
        if (this.modeId === 'redshift') {
            return [
                { label: '1 + z', value: (1 + this.redshiftZ).toFixed(2) },
                { label: 'a_emit', value: (1 / (1 + this.redshiftZ)).toFixed(2) },
            ];
        }
        if (this.modeId === 'cmb') {
            return [
                { label: 'T_CMB', value: '2.725 K' },
                { label: 'Gain', value: `${this.cmbContrast.toFixed(1)}×10⁵` },
            ];
        }
        const aNow = friedmannScaleFactor(this.epochGyr);
        return [
            { label: 't', value: `${this.epochGyr.toFixed(1)} Gyr` },
            { label: 'a(t)', value: aNow.toFixed(2) },
        ];
    }

    private applyParam(val: number): void {
        if (this.modeId === 'hubble') this.h0 = Math.max(40, Math.min(110, val));
        else if (this.modeId === 'redshift') {
            this.redshiftZ = Math.max(0, Math.min(4, val));
            this.waveUniforms.uStretch.value = 1 + this.redshiftZ;
            const wl = Math.min(750, 420 * (1 + this.redshiftZ * 0.19));
            const [r, g, b] = wavelengthToRgb(wl);
            this.waveUniforms.uColor.value.setRGB(r, g, b);
        } else if (this.modeId === 'cmb') {
            this.cmbContrast = Math.max(1, Math.min(10, val));
            this.waveUniforms.uContrast.value = this.cmbContrast;
        } else if (this.modeId === 'timeline') {
            this.epochGyr = Math.max(1, Math.min(20, val));
        }
    }

    private clear(): void {
        if (this.group && this.ctx) {
            this.ctx.scene.remove(this.group);
            this.registry.disposeGroup(this.group);
        }
        this.group = null;
        this.galaxyInst = null;
        this.galaxyBase = null;
        this.epochRing = null;
    }

    private rebuild(): void {
        this.clear();
        if (!this.ctx) return;
        const g = new THREE.Group();

        if (this.modeId === 'hubble') {
            this.scaleA = 1.0;
            const count = 300;
            const base = new Float32Array(count * 3);
            for (let i = 0; i < count; i++) {
                const u = ((i * 0.6180339887) % 1) * 2 - 1;
                const th = i * 2.3999632;
                const s = Math.sqrt(Math.max(0, 1 - u * u));
                const r = 1.5 + ((i * 7) % 19) * 0.52;
                base[i * 3] = r * s * Math.cos(th);
                base[i * 3 + 1] = r * u;
                base[i * 3 + 2] = r * s * Math.sin(th);
            }
            this.galaxyBase = base;
            // Single InstancedMesh for all 300 galaxies (300 -> 1 draw call)
            const inst = new THREE.InstancedMesh(
                new THREE.SphereGeometry(0.24, 10, 10),
                new THREE.MeshBasicMaterial({ color: 0xffffff }),
                count,
            );
            this.galaxyInst = inst;
            g.add(inst);
        } else if (this.modeId === 'redshift') {
            // Uniformly thick GPU-displaced EM wave tube (no non-uniform scale distortion)
            const geo = new THREE.PlaneGeometry(28, 1.2, 220, 4);
            const mat = new THREE.ShaderMaterial({
                uniforms: this.waveUniforms,
                transparent: true,
                side: THREE.DoubleSide,
                vertexShader: /* glsl */ `
                    uniform float uTime;
                    uniform float uStretch;
                    varying float vX;
                    void main() {
                        vec3 p = position;
                        float normX = (p.x + 14.0) / 28.0;
                        float localStretch = mix(1.0, uStretch, normX);
                        float dS = uStretch - 1.0;
                        float integralX = abs(dS) < 1e-4
                            ? (p.x + 14.0)
                            : 28.0 * log(localStretch) / dS;
                        float phase = 2.6 * integralX - uTime * 3.5;
                        p.y += sin(phase) * 2.6;
                        vX = normX;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                    }
                `,
                fragmentShader: /* glsl */ `
                    uniform vec3 uColor;
                    varying float vX;
                    void main() {
                        vec3 blue = vec3(0.25, 0.72, 1.0);
                        vec3 col = mix(blue, uColor, vX);
                        gl_FragColor = vec4(col, 0.95);
                    }
                `,
            });
            g.add(new THREE.Mesh(geo, mat));
        } else if (this.modeId === 'cmb') {
            const sphere = new THREE.Mesh(
                new THREE.SphereGeometry(9, 72, 48),
                new THREE.ShaderMaterial({
                    uniforms: this.waveUniforms,
                    vertexShader: `varying vec3 vNorm; void main() { vNorm = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
                    fragmentShader: /* glsl */ `
                        uniform float uContrast;
                        varying vec3 vNorm;
                        void main() {
                            vec3 n = normalize(vNorm);
                            float f1 = sin(n.x * 5.0 + n.y * 3.0) * cos(n.z * 4.0);
                            float f2 = sin(n.x * 11.0 - n.z * 9.0) * sin(n.y * 8.0);
                            float f3 = cos(n.y * 17.0 + n.x * 13.0);
                            float deltaT = (0.5 * f1 + 0.32 * f2 + 0.18 * f3) * (uContrast * 0.28);
                            vec3 cold = vec3(0.12, 0.36, 0.88);
                            vec3 mid = vec3(0.15, 0.78, 0.72);
                            vec3 hot = vec3(0.96, 0.42, 0.14);
                            vec3 col = deltaT < 0.0
                                ? mix(mid, cold, clamp(-deltaT, 0.0, 1.0))
                                : mix(mid, hot, clamp(deltaT, 0.0, 1.0));
                            gl_FragColor = vec4(col, 1.0);
                        }
                    `,
                }),
            );
            g.add(sphere);
        } else if (this.modeId === 'timeline') {
            // Analytical LambdaCDM trumpet LatheGeometry built from friedmannScaleFactor(t)
            const pts: THREE.Vector2[] = [];
            for (let i = 0; i <= 50; i++) {
                const tGyr = 0.2 + (i / 50) * 19.8;
                const a = friedmannScaleFactor(tGyr);
                const x = (i / 50 - 0.5) * 24;
                pts.push(new THREE.Vector2(Math.max(0.15, a * 5.2), x));
            }
            const lathe = new THREE.LatheGeometry(pts, 48);
            lathe.rotateZ(-Math.PI / 2);
            g.add(
                new THREE.Mesh(
                    lathe,
                    new THREE.MeshBasicMaterial({ color: 0x818cf8, wireframe: true, transparent: true, opacity: 0.4 }),
                ),
            );
            const rEpoch = Math.max(0.2, friedmannScaleFactor(this.epochGyr) * 5.2);
            this.epochRing = new THREE.Mesh(
                new THREE.TorusGeometry(rEpoch, 0.14, 12, 64),
                new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
            );
            this.epochRing.rotation.y = Math.PI / 2;
            this.epochRing.position.x = ((this.epochGyr - 0.2) / 19.8 - 0.5) * 24;
            g.add(this.epochRing);
        }

        this.registry.trackGroup(g);
        this.group = g;
        this.ctx.scene.add(g);
    }

    update(realDt: number, elapsed: number): void {
        this.waveUniforms.uTime.value = elapsed * this.timeScale;
        if (this.modeId === 'hubble' && this.galaxyInst && this.galaxyBase) {
            if (realDt > 0) {
                const rate = (this.h0 / 70) * 0.28 * realDt * this.timeScale;
                this.scaleA *= Math.exp(rate);
                if (this.scaleA > 3.8) this.scaleA = 0.65;
            }
            for (let i = 0; i < 300; i++) {
                const x = this.galaxyBase[i * 3] * this.scaleA;
                const y = this.galaxyBase[i * 3 + 1] * this.scaleA;
                const z = this.galaxyBase[i * 3 + 2] * this.scaleA;
                this.dummyMat.makeTranslation(x, y, z);
                this.galaxyInst.setMatrixAt(i, this.dummyMat);
                const distNorm = Math.min(1, Math.hypot(x, y, z) / 28);
                const wl = 430 + distNorm * 280;
                const [r, g, b] = wavelengthToRgb(wl);
                this.dummyCol.setRGB(r, g, b);
                this.galaxyInst.setColorAt(i, this.dummyCol);
            }
            this.galaxyInst.instanceMatrix.needsUpdate = true;
            if (this.galaxyInst.instanceColor) this.galaxyInst.instanceColor.needsUpdate = true;
        } else if (this.modeId === 'timeline' && this.epochRing) {
            const x = ((this.epochGyr - 0.2) / 19.8 - 0.5) * 24;
            this.epochRing.position.x = x;
            const targetR = Math.max(0.2, friedmannScaleFactor(this.epochGyr) * 5.2);
            const baseR = (this.epochRing.geometry as THREE.TorusGeometry).parameters.radius;
            this.epochRing.scale.setScalar(targetR / Math.max(0.1, baseR));
        }
    }

    isSettled(): boolean {
        return this.modeId === 'cmb' || this.modeId === 'timeline';
    }

    dispose(): void {
        this.clear();
        this.ctx = null;
    }
}
