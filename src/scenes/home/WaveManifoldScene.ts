import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import {
    HOME_FIELD_HALF_HEIGHT,
    createGravityWaveState,
    sampleHomeWaveField,
    stepGravityWaveState,
    type GravityWaveState,
    type WaveFieldSample,
} from './waveFieldMath';

/**
 * Deep-Space Spacetime Fabric Overlay:
 * Transparent over the 3D starfield at rest. When the pointer moves, a gravitational
 * anomaly bends the local spacetime metric grid inward and emits slow-motion
 * navigation signal pulses across the fabric of space.
 */
export class WaveManifoldScene implements SceneModule {
    readonly id = 'home';
    private readonly registry = new DisposableRegistry();
    private group: THREE.Group | null = null;
    private ctx: SceneMountContext | null = null;

    private readonly waveState: GravityWaveState = createGravityWaveState();
    private readonly centerVec = new THREE.Vector2(0, 0);
    private readonly velVec = new THREE.Vector2(0, 0);
    private elapsed = 0;

    private targetAccent = new THREE.Color('#00ddff');
    private currentAccent = new THREE.Color('#00ddff');
    private targetFreqScale = 1.0;
    private currentFreqScale = 1.0;

    private readonly uniforms: {
        uAspect: { value: number };
        uCenter: { value: THREE.Vector2 };
        uCenterVel: { value: THREE.Vector2 };
        uPhase: { value: number };
        uMotion: { value: number };
        uFreqScale: { value: number };
        uAccent: { value: THREE.Color };
    };

    constructor() {
        this.uniforms = {
            uAspect: { value: 1.6 },
            uCenter: { value: this.centerVec },
            uCenterVel: { value: this.velVec },
            uPhase: { value: 0 },
            uMotion: { value: 0 },
            uFreqScale: { value: 1.0 },
            uAccent: { value: this.currentAccent },
        };
    }

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        this.uniforms.uAspect.value = Math.max(0.4, ctx.camera.aspect || 1.6);

        const group = new THREE.Group();
        group.name = 'home_space_fabric';

        const quadGeo = new THREE.PlaneGeometry(2, 2);
        const quadMat = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            vertexShader: /* glsl */ `
                varying vec2 vNdc;
                void main() {
                    vNdc = position.xy;
                    gl_Position = vec4(position.xy, 0.9999, 1.0);
                }
            `,
            fragmentShader: /* glsl */ `
                precision highp float;

                varying vec2 vNdc;

                uniform float uAspect;
                uniform vec2 uCenter;
                uniform vec2 uCenterVel;
                uniform float uPhase;
                uniform float uMotion;
                uniform float uFreqScale;
                uniform vec3 uAccent;

                float gridLine(vec2 coord, float widthPx) {
                    vec2 g = abs(fract(coord - 0.5) - 0.5) / max(fwidth(coord), vec2(1e-4));
                    return 1.0 - smoothstep(0.0, widthPx, min(g.x, g.y));
                }

                void main() {
                    // Pure undisturbed deep space when pointer is still
                    if (uMotion < 0.003) discard;

                    vec2 p = vNdc * vec2(uAspect, 1.0) * 4.5;
                    vec2 rel = p - uCenter;
                    float r = length(rel);

                    // Gravitational metric funnel: warps spacetime coordinate lines inward toward uCenter
                    float wellPull = (1.55 * uMotion) / (r * r + 0.85);
                    vec2 warped = p + rel * wellPull;

                    float majorFabric = gridLine(warped * 0.82, 1.15);
                    float minorFabric = gridLine(warped * 2.46, 0.95) * 0.24;
                    float fabricMask = exp(-r * 0.30) * uMotion;
                    float fabricStrength = (majorFabric * 0.72 + minorFabric) * fabricMask;

                    // Retarded slow-mo gravitational nav-signal wavefronts
                    float lag = tanh(r * 0.18) * 0.85;
                    vec2 retCenter = uCenter - uCenterVel * lag;
                    float dRet = length(p - retCenter);

                    float navWave = pow(sin(dRet * 2.1 * uFreqScale - uPhase * 1.7) * 0.5 + 0.5, 5.0);
                    float navSignal = navWave * exp(-dRet * 0.28) * uMotion;

                    // Subtle polar azimuth ticks around detected gravity epicenter
                    float ang = atan(rel.y, rel.x);
                    float polarSpoke = pow(abs(cos(ang * 6.0 + uPhase * 0.25)), 28.0) * exp(-r * 0.55) * smoothstep(0.18, 0.65, r) * uMotion * 0.42;

                    // Soft gravitational core horizon glow
                    float wellGlow = exp(-r * 1.15) * (0.28 * uMotion);

                    float intensity = fabricStrength * 0.78 + navSignal * 0.65 + polarSpoke + wellGlow;
                    if (intensity < 0.004) discard;

                    vec3 gridCol = mix(vec3(0.08, 0.55, 0.88), uAccent, 0.65);
                    vec3 signalCol = mix(uAccent, vec3(0.82, 0.96, 1.0), 0.45);
                    vec3 color = gridCol * (fabricStrength + polarSpoke)
                               + signalCol * (navSignal * 0.95)
                               + mix(uAccent, vec3(0.55, 0.25, 0.98), 0.35) * wellGlow;

                    float alpha = clamp(intensity * 0.92, 0.0, 0.86);
                    gl_FragColor = vec4(color, alpha);
                }
            `,
        });

        const quad = new THREE.Mesh(quadGeo, quadMat);
        quad.frustumCulled = false;
        group.add(quad);

        this.registry.trackGroup(group);
        this.group = group;
        ctx.scene.add(group);
    }

    getElapsed(): number {
        return this.elapsed;
    }

    getAspect(): number {
        return Math.max(0.4, this.uniforms.uAspect.value || 1.6);
    }

    getGravityState(): Readonly<GravityWaveState> {
        return this.waveState;
    }

    sampleWaveAtNdc(ndcX: number, ndcY: number): WaveFieldSample {
        return sampleHomeWaveField(
            ndcX,
            ndcY,
            this.uniforms.uAspect.value,
            this.currentFreqScale,
            this.waveState,
        );
    }

    setPreviewAccent(hex: string, frequencyScale = 1.0): void {
        this.targetAccent.set(hex);
        this.targetFreqScale = frequencyScale;
        this.ctx?.wake();
    }

    setPointerGravityNdc(ndcX: number, ndcY: number, impulse = 0): void {
        if (!Number.isFinite(ndcX) || !Number.isFinite(ndcY)) return;
        const aspect = Math.max(0.4, this.uniforms.uAspect.value || 1.6);
        this.waveState.targetX = ndcX * aspect * HOME_FIELD_HALF_HEIGHT;
        this.waveState.targetY = ndcY * HOME_FIELD_HALF_HEIGHT;
        if (impulse > 0) {
            this.waveState.pendingImpulse = Math.min(0.9, Math.max(this.waveState.pendingImpulse, impulse));
        }
        this.ctx?.wake();
    }

    onPointerTap(ndc: THREE.Vector2): void {
        this.setPointerGravityNdc(ndc.x, ndc.y, 0.65);
    }

    onPointerHover(ndc: THREE.Vector2): void {
        this.setPointerGravityNdc(ndc.x, ndc.y, 0);
    }

    update(realDt: number, elapsed: number): void {
        this.elapsed = elapsed;
        if (this.ctx) {
            this.uniforms.uAspect.value = Math.max(0.4, this.ctx.camera.aspect || 1.6);
        }

        stepGravityWaveState(this.waveState, realDt);

        this.centerVec.set(this.waveState.centerX, this.waveState.centerY);
        this.velVec.set(this.waveState.velX, this.waveState.velY);
        this.uniforms.uPhase.value = this.waveState.phase;
        this.uniforms.uMotion.value = this.waveState.motionEnergy;

        const lerpAlpha = 1 - Math.exp(-2.2 * Math.max(0.008, realDt));
        this.currentAccent.lerp(this.targetAccent, lerpAlpha);
        this.currentFreqScale += (this.targetFreqScale - this.currentFreqScale) * lerpAlpha;
        this.uniforms.uFreqScale.value = this.currentFreqScale;
    }

    isSettled(): boolean {
        return (
            this.waveState.motionEnergy < 1e-3 &&
            Math.hypot(this.waveState.targetX - this.waveState.centerX, this.waveState.targetY - this.waveState.centerY) < 1e-3 &&
            Math.abs(this.targetFreqScale - this.currentFreqScale) < 1e-3
        );
    }

    dispose(): void {
        if (this.group && this.ctx) {
            this.ctx.scene.remove(this.group);
            this.registry.disposeGroup(this.group);
        }
        this.group = null;
        this.ctx = null;
    }
}
