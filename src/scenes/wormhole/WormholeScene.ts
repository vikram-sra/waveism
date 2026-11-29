import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import { alcubierreYorkTheta } from '../../physics/cosmology';
import { WORMHOLE_MODES } from './wormhole.modes';

const ALCUBIERRE_R = 4.0;
const ALCUBIERRE_SIGMA = 1.2;

export class WormholeScene implements SceneModule {
    readonly id = 'wormhole';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private group: THREE.Group | null = null;

    private modeId = 'morris-thorne';
    private throatB0 = 3.0;
    private warpVs = 1.2;
    private timeScale = 1.0;

    private uniforms = {
        uTime: { value: 0 },
        uB0: { value: 3.0 },
        uVs: { value: 1.2 },
        uMode: { value: 0 },
    };

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        this.rebuild();
    }

    getModes(): ModeSpec[] {
        return WORMHOLE_MODES;
    }

    getActiveModeId(): string {
        return this.modeId;
    }

    setMode(modeId: string): void {
        if (!WORMHOLE_MODES.some((m) => m.id === modeId)) return;
        this.modeId = modeId;
        const spec = WORMHOLE_MODES.find((m) => m.id === modeId);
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
        const spec = WORMHOLE_MODES.find((m) => m.id === this.modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuild();
        this.ctx?.wake();
    }

    getTelemetry(): TelemetryItem[] {
        if (this.modeId === 'alcubierre') {
            const ahead = alcubierreYorkTheta(ALCUBIERRE_R, 0, 0, 0, this.warpVs, ALCUBIERRE_R, ALCUBIERRE_SIGMA);
            const behind = alcubierreYorkTheta(-ALCUBIERRE_R, 0, 0, 0, this.warpVs, ALCUBIERRE_R, ALCUBIERRE_SIGMA);
            return [
                { label: 'v_s', value: `${this.warpVs.toFixed(1)} c` },
                { label: 'θ_front', value: ahead.toFixed(2) },
                { label: 'θ_aft', value: behind.toFixed(2) },
            ];
        }
        return [
            { label: 'b₀', value: `${this.throatB0.toFixed(2)} r₀` },
            { label: 'NEC', value: 'Violated' },
        ];
    }

    private applyParam(val: number): void {
        if (this.modeId === 'alcubierre') {
            this.warpVs = Math.max(0.2, Math.min(3.0, val));
            this.uniforms.uVs.value = this.warpVs;
        } else {
            this.throatB0 = Math.max(1.5, Math.min(6.0, val));
            this.uniforms.uB0.value = this.throatB0;
        }
        this.uniforms.uMode.value = this.modeId === 'ellis' ? 1 : 0;
    }

    private clear(): void {
        if (this.group && this.ctx) {
            this.ctx.scene.remove(this.group);
            this.registry.disposeGroup(this.group);
        }
        this.group = null;
    }

    private rebuild(): void {
        this.clear();
        if (!this.ctx) return;
        const g = new THREE.Group();

        if (this.modeId === 'morris-thorne' || this.modeId === 'ellis') {
            // GPU vertex-displaced wormhole funnel (zero CPU LatheGeometry rebuilds!)
            const cyl = new THREE.CylinderGeometry(1, 1, 16, 72, 64, true);
            const mat = new THREE.ShaderMaterial({
                uniforms: this.uniforms,
                transparent: true,
                side: THREE.DoubleSide,
                vertexShader: /* glsl */ `
                    uniform float uB0;
                    uniform int uMode;
                    varying vec2 vUv;
                    varying float vR;
                    void main() {
                        vUv = uv;
                        float s = (uv.y - 0.5) * 14.0;
                        float r = (uMode == 1)
                            ? uB0 * cosh(clamp(s / max(0.8, uB0), -2.4, 2.4))
                            : uB0 + (s * s) / (4.0 * max(0.8, uB0));
                        vec3 p = vec3(position.x * r, s, position.z * r);
                        vR = r;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                    }
                `,
                fragmentShader: /* glsl */ `
                    uniform float uTime;
                    uniform float uB0;
                    varying vec2 vUv;
                    varying float vR;
                    void main() {
                        vec2 coord = vec2(vUv.x * 24.0, vUv.y * 18.0 - uTime * 0.4);
                        vec2 grid = abs(fract(coord - 0.5) - 0.5) / max(fwidth(coord), vec2(1e-4));
                        float line = 1.0 - smoothstep(0.0, 1.4, min(grid.x, grid.y));
                        float throatGlow = exp(-abs(vR - uB0) * 0.45);
                        vec3 col = mix(vec3(0.08, 0.06, 0.22), vec3(0.65, 0.55, 0.98), throatGlow * 0.7 + line * 0.8);
                        gl_FragColor = vec4(col, clamp(0.28 + line * 0.65 + throatGlow * 0.2, 0.15, 0.95));
                    }
                `,
            });
            g.add(new THREE.Mesh(cyl, mat));
        } else {
            // Alcubierre York curvature sheet
            const plane = new THREE.PlaneGeometry(30, 30, 128, 128).rotateX(-Math.PI / 2);
            const mat = new THREE.ShaderMaterial({
                uniforms: this.uniforms,
                transparent: true,
                side: THREE.DoubleSide,
                vertexShader: /* glsl */ `
                    uniform float uVs;
                    varying float vTheta;
                    varying vec2 vXz;
                    void main() {
                        vec3 p = position;
                        float R = ${ALCUBIERRE_R.toFixed(1)};
                        float sig = ${ALCUBIERRE_SIGMA.toFixed(1)};
                        float rs = max(0.05, length(p.xz));
                        float tp = tanh(sig * (rs + R));
                        float tm = tanh(sig * (rs - R));
                        float df = sig * ((1.0 - tp*tp) - (1.0 - tm*tm)) / max(1e-4, 2.0 * tanh(sig * R));
                        float theta = uVs * (p.x / rs) * df;
                        p.y += theta * 5.0;
                        vTheta = theta;
                        vXz = p.xz;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                    }
                `,
                fragmentShader: /* glsl */ `
                    varying float vTheta;
                    varying vec2 vXz;
                    void main() {
                        vec2 grid = abs(fract(vXz * 0.5 - 0.5) - 0.5) / max(fwidth(vXz * 0.5), vec2(1e-4));
                        float line = 1.0 - smoothstep(0.0, 1.35, min(grid.x, grid.y));
                        vec3 contractCol = vec3(0.18, 0.78, 0.98);
                        vec3 expandCol = vec3(0.98, 0.32, 0.45);
                        vec3 col = vTheta < 0.0
                            ? mix(vec3(0.05, 0.08, 0.14), contractCol, clamp(-vTheta * 1.3, 0.0, 1.0))
                            : mix(vec3(0.05, 0.08, 0.14), expandCol, clamp(vTheta * 1.3, 0.0, 1.0));
                        col += vec3(0.35) * line;
                        gl_FragColor = vec4(col, 0.9);
                    }
                `,
            });
            const ship = new THREE.Mesh(
                new THREE.SphereGeometry(0.9, 20, 20),
                new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
            );
            g.add(new THREE.Mesh(plane, mat), ship);
        }

        this.registry.trackGroup(g);
        this.group = g;
        this.ctx.scene.add(g);
    }

    update(_realDt: number, elapsed: number): void {
        this.uniforms.uTime.value = elapsed * this.timeScale;
    }

    isSettled(): boolean {
        return this.modeId === 'alcubierre';
    }

    dispose(): void {
        this.clear();
        this.ctx = null;
    }
}
