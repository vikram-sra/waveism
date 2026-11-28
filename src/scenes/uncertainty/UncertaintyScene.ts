import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import { heisenbergDeltaX, wignerCatValue } from '../../physics/quantum';
import { UNCERTAINTY_MODES } from './uncertainty.modes';

export class UncertaintyScene implements SceneModule {
    readonly id = 'uncertainty';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private group: THREE.Group | null = null;

    private modeId = 'heisenberg';
    private deltaP = 1.0;
    private catSep = 2.0;
    private coupling = 0.5;
    private foamFlux = 0.5;
    private timeScale = 1.0;

    private cloudPts: THREE.Points | null = null;
    private wignerUniforms = {
        uTime: { value: 0 },
        uSep: { value: 2.0 },
        uFlux: { value: 0.5 },
    };

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        this.rebuild();
    }

    getModes(): ModeSpec[] {
        return UNCERTAINTY_MODES;
    }

    getActiveModeId(): string {
        return this.modeId;
    }

    setMode(modeId: string): void {
        if (!UNCERTAINTY_MODES.some((m) => m.id === modeId)) return;
        this.modeId = modeId;
        const spec = UNCERTAINTY_MODES.find((m) => m.id === modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    setParam(value: number): void {
        this.applyParam(value);
        if (this.modeId === 'heisenberg' && this.cloudPts) {
            const dx = heisenbergDeltaX(this.deltaP);
            this.cloudPts.scale.set(dx * 2.4, Math.max(0.35, this.deltaP), 1.0);
        }
        this.ctx?.wake();
    }

    setTimeScale(scale: number): void {
        this.timeScale = Math.max(0.1, Math.min(3.0, scale));
    }

    reset(): void {
        const spec = UNCERTAINTY_MODES.find((m) => m.id === this.modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    getTelemetry(): TelemetryItem[] {
        if (this.modeId === 'heisenberg') {
            const dx = heisenbergDeltaX(this.deltaP);
            return [
                { label: 'Δx', value: `${dx.toFixed(2)} a₀` },
                { label: 'Δp', value: `${this.deltaP.toFixed(1)} ℏ/a₀` },
                { label: 'Δx·Δp', value: `${(dx * this.deltaP).toFixed(2)} ℏ` },
            ];
        }
        if (this.modeId === 'wigner') {
            const minFringe = wignerCatValue(0, Math.PI / (2 * this.catSep), this.catSep);
            return [
                { label: 'x₀', value: this.catSep.toFixed(1) },
                { label: 'W_min', value: minFringe.toFixed(3) },
            ];
        }
        if (this.modeId === 'measurement') {
            const purity = 1 - 0.5 * this.coupling;
            return [
                { label: 'γ', value: `${(this.coupling * 100).toFixed(0)}%` },
                { label: 'Tr(ρ²)', value: purity.toFixed(2) },
            ];
        }
        return [{ label: 'ℓ_P', value: '1.616×10⁻³⁵ m' }];
    }

    private applyParam(val: number): void {
        if (this.modeId === 'heisenberg') this.deltaP = Math.max(0.2, Math.min(3.0, val));
        else if (this.modeId === 'wigner') {
            this.catSep = Math.max(0.8, Math.min(3.2, val));
            this.wignerUniforms.uSep.value = this.catSep;
        } else if (this.modeId === 'measurement') {
            this.coupling = Math.max(0, Math.min(1, val / 100));
        } else if (this.modeId === 'foam') {
            this.foamFlux = Math.max(0.1, Math.min(1, val / 100));
            this.wignerUniforms.uFlux.value = this.foamFlux;
        }
    }

    private clear(): void {
        if (this.group && this.ctx) {
            this.ctx.scene.remove(this.group);
            this.registry.disposeGroup(this.group);
        }
        this.group = null;
        this.cloudPts = null;
    }

    private rebuild(): void {
        this.clear();
        if (!this.ctx) return;
        const g = new THREE.Group();

        if (this.modeId === 'heisenberg' || this.modeId === 'measurement') {
            const count = 4500;
            const pos = new Float32Array(count * 3);
            const col = new Float32Array(count * 3);
            for (let i = 0; i < count; i++) {
                const u1 = Math.max(1e-6, Math.random());
                const u2 = Math.random();
                const r = Math.sqrt(-2 * Math.log(u1));
                const th = Math.PI * 2 * u2;
                pos[i * 3] = r * Math.cos(th) * 3.5;
                pos[i * 3 + 1] = r * Math.sin(th) * 3.5;
                pos[i * 3 + 2] = (Math.random() - 0.5) * 2.5;
                col[i * 3] = 0.96;
                col[i * 3 + 1] = 0.45;
                col[i * 3 + 2] = 0.72;
            }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
            const mat = new THREE.PointsMaterial({
                size: 0.24,
                vertexColors: true,
                transparent: true,
                opacity: 0.85,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            this.cloudPts = new THREE.Points(geo, mat);
            if (this.modeId === 'heisenberg') {
                const dx = heisenbergDeltaX(this.deltaP);
                this.cloudPts.scale.set(dx * 2.4, Math.max(0.35, this.deltaP), 1.0);
            }
            g.add(this.cloudPts);
        } else if (this.modeId === 'wigner') {
            // 100% GPU Wigner Cat-State Surface with diverging colormap & fwidth zero-contour
            const geo = new THREE.PlaneGeometry(24, 24, 140, 140);
            geo.rotateX(-Math.PI / 2);
            const mat = new THREE.ShaderMaterial({
                uniforms: this.wignerUniforms,
                transparent: true,
                side: THREE.DoubleSide,
                vertexShader: /* glsl */ `
                    uniform float uSep;
                    varying float vW;
                    varying vec2 vXp;
                    void main() {
                        vec3 p = position;
                        vec2 xp = p.xz * 0.35;
                        float norm = 1.0 / (3.14159265 * (1.0 + exp(-uSep * uSep)));
                        float plus = 0.5 * exp(-(xp.x - uSep)*(xp.x - uSep) - xp.y*xp.y);
                        float minus = 0.5 * exp(-(xp.x + uSep)*(xp.x + uSep) - xp.y*xp.y);
                        float crossTerm = exp(-xp.x*xp.x - xp.y*xp.y) * cos(2.0 * uSep * xp.y);
                        float W = norm * (plus + minus + crossTerm);
                        p.y += W * 24.0;
                        vW = W * 3.2;
                        vXp = xp;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                    }
                `,
                fragmentShader: /* glsl */ `
                    varying float vW;
                    varying vec2 vXp;
                    void main() {
                        float zeroLine = 1.0 - smoothstep(0.0, 1.4, abs(vW) / max(fwidth(vW), 1e-4));
                        float grid = 1.0 - smoothstep(0.0, 1.2, min(
                            abs(fract(vXp.x - 0.5) - 0.5) / max(fwidth(vXp.x), 1e-4),
                            abs(fract(vXp.y - 0.5) - 0.5) / max(fwidth(vXp.y), 1e-4)
                        ));
                        vec3 posCol = vec3(0.98, 0.45, 0.25);
                        vec3 negCol = vec3(0.14, 0.85, 0.98);
                        vec3 col = vW >= 0.0
                            ? mix(vec3(0.06, 0.09, 0.16), posCol, clamp(vW * 1.4, 0.0, 1.0))
                            : mix(vec3(0.06, 0.09, 0.16), negCol, clamp(-vW * 1.6, 0.0, 1.0));
                        col = mix(col, vec3(0.95), zeroLine * 0.65 + grid * 0.18);
                        gl_FragColor = vec4(col, 0.92);
                    }
                `,
            });
            g.add(new THREE.Mesh(geo, mat));
        } else if (this.modeId === 'foam') {
            const geo = new THREE.PlaneGeometry(26, 26, 110, 110);
            geo.rotateX(-Math.PI / 2);
            const mat = new THREE.ShaderMaterial({
                uniforms: this.wignerUniforms,
                transparent: true,
                side: THREE.DoubleSide,
                vertexShader: /* glsl */ `
                    uniform float uTime;
                    uniform float uFlux;
                    varying float vH;
                    varying vec2 vPos;
                    void main() {
                        vec3 p = position;
                        float h = (sin(p.x * 0.7 + uTime * 1.6) * cos(p.z * 0.7 - uTime * 1.2)
                                 + 0.55 * sin(p.x * 1.6 - p.z * 1.3 + uTime * 2.3)) * 2.4 * uFlux;
                        p.y += h;
                        vH = h;
                        vPos = p.xz;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                    }
                `,
                fragmentShader: /* glsl */ `
                    varying float vH;
                    varying vec2 vPos;
                    void main() {
                        float grid = 1.0 - smoothstep(0.0, 1.35, min(
                            abs(fract(vPos.x * 0.5 - 0.5) - 0.5) / max(fwidth(vPos.x * 0.5), 1e-4),
                            abs(fract(vPos.y * 0.5 - 0.5) - 0.5) / max(fwidth(vPos.y * 0.5), 1e-4)
                        ));
                        vec3 col = mix(vec3(0.18, 0.06, 0.28), vec3(0.95, 0.45, 0.85), clamp(0.5 + vH * 0.22, 0.0, 1.0));
                        col = mix(col, vec3(0.96, 0.88, 1.0), grid * 0.55);
                        gl_FragColor = vec4(col, 0.88);
                    }
                `,
            });
            g.add(new THREE.Mesh(geo, mat));
        }

        this.registry.trackGroup(g);
        this.group = g;
        this.ctx.scene.add(g);
    }

    update(_realDt: number, elapsed: number): void {
        const t = elapsed * this.timeScale;
        this.wignerUniforms.uTime.value = t;
        if (this.modeId === 'measurement' && this.cloudPts) {
            const collapse = 1 - this.coupling * 0.82;
            this.cloudPts.scale.setScalar(collapse);
        }
    }

    isSettled(): boolean {
        return this.modeId === 'wigner';
    }

    dispose(): void {
        this.clear();
        this.ctx = null;
    }
}
