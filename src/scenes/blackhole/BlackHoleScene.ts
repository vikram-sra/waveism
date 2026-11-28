import * as THREE from 'three';
import { DisposableRegistry } from '../../engine/DisposableRegistry';
import type { SceneModule, SceneMountContext } from '../../engine/types';
import type { ModeSpec, TelemetryItem } from '../../ontology/types';
import {
    hawkingTemperatureK,
    kerrErgosphereRadiusM,
    kerrHorizonM,
    kerrProgradeIscoM,
    kerrRadiativeEfficiency,
    schwarzschildRadiusKm,
    shadowDiameterRs,
} from '../../physics/relativity';
import { BLACKHOLE_MODES } from './blackhole.modes';

const MODE_INDEX: Record<string, number> = {
    schwarzschild: 0,
    kerr: 1,
    accretion: 2,
    lensing: 3,
    hawking: 4,
};

/**
 * Flagship GPU-Heavy Scene: Full-screen GLSL null-geodesic relativistic raymarcher
 * with Novikov-Thorne disk beaming, Planckian blackbody palette, and 3D overlays
 * synchronized with pure physics telemetry from src/physics/relativity.ts.
 */
export class BlackHoleScene implements SceneModule {
    readonly id = 'blackhole';
    private readonly registry = new DisposableRegistry();
    private ctx: SceneMountContext | null = null;
    private rootGroup: THREE.Group | null = null;
    private overlayGroup: THREE.Group | null = null;

    private modeId = 'schwarzschild';
    private massSolar = 30;
    private spinA = 0.65;
    private diskDensity = 0.65;
    private lensStrength = 0.8;
    private timeScale = 1.0;

    private readonly camRight = new THREE.Vector3();
    private readonly camUp = new THREE.Vector3();
    private readonly camBack = new THREE.Vector3();
    private readonly camForward = new THREE.Vector3();

    private readonly rayUniforms = {
        uCamPos: { value: new THREE.Vector3() },
        uCamRight: { value: new THREE.Vector3(1, 0, 0) },
        uCamUp: { value: new THREE.Vector3(0, 1, 0) },
        uCamForward: { value: new THREE.Vector3(0, 0, -1) },
        uTanHalfFov: { value: Math.tan(THREE.MathUtils.degToRad(27)) },
        uAspect: { value: 1.6 },
        uTime: { value: 0 },
        uRs: { value: 2.0 },
        uSpin: { value: 0.0 },
        uIsco: { value: 6.0 },
        uDiskDensity: { value: 0.65 },
        uLensPower: { value: 1.0 },
        uMode: { value: 0 },
        uHawkingGlow: { value: 0.0 },
    };

    private ergosphereMesh: THREE.LineSegments | null = null;
    private ergosphereBasePos: Float32Array | null = null;
    private hawkingPoints: THREE.Points | null = null;
    private hawkingPhases: Float32Array | null = null;

    mount(ctx: SceneMountContext): void {
        this.ctx = ctx;
        const root = new THREE.Group();
        root.name = 'blackhole_root';

        // Fullscreen clip-space raymarcher quad
        const quadGeo = new THREE.PlaneGeometry(2, 2);
        const quadMat = new THREE.ShaderMaterial({
            uniforms: this.rayUniforms,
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

                uniform vec3 uCamPos;
                uniform vec3 uCamRight;
                uniform vec3 uCamUp;
                uniform vec3 uCamForward;
                uniform float uTanHalfFov;
                uniform float uAspect;
                uniform float uTime;
                uniform float uRs;
                uniform float uSpin;
                uniform float uIsco;
                uniform float uDiskDensity;
                uniform float uLensPower;
                uniform int uMode;
                uniform float uHawkingGlow;

                float hash31(vec3 p) {
                    p = fract(p * 0.1031);
                    p += dot(p, p.yzx + 33.33);
                    return fract((p.x + p.y) * p.z);
                }

                float noise3(vec3 p) {
                    vec3 i = floor(p);
                    vec3 f = fract(p);
                    f = f * f * (3.0 - 2.0 * f);
                    float n000 = hash31(i);
                    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
                    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
                    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
                    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
                    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
                    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
                    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
                    return mix(
                        mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
                        mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
                        f.z
                    );
                }

                float fbm(vec3 p) {
                    float v = 0.0;
                    float a = 0.5;
                    for (int i = 0; i < 3; i++) {
                        v += a * noise3(p);
                        p = p * 2.07 + vec3(1.7, 9.2, 3.1);
                        a *= 0.5;
                    }
                    return v;
                }

                // Planckian Blackbody approximation mapped smoothly from 1,500K -> 22,000K
                vec3 blackbodyColor(float tempNorm) {
                    float t = clamp(tempNorm, 0.0, 1.4);
                    vec3 cool = vec3(0.95, 0.24, 0.04);
                    vec3 warm = vec3(1.05, 0.68, 0.24);
                    vec3 whiteHot = vec3(1.18, 1.10, 0.98);
                    vec3 blueShift = vec3(0.75, 0.92, 1.35);
                    if (t < 0.45) return mix(cool, warm, t / 0.45);
                    if (t < 0.95) return mix(warm, whiteHot, (t - 0.45) / 0.5);
                    return mix(whiteHot, blueShift, (t - 0.95) / 0.45);
                }

                vec3 skyboxStars(vec3 dir) {
                    vec3 d = normalize(dir);
                    vec3 cell = floor(d * 145.0);
                    float h = hash31(cell);
                    vec3 stars = vec3(0.0);
                    if (h > 0.9915) {
                        float mag = pow((h - 0.9915) / 0.0085, 2.0);
                        float tint = hash31(cell + 17.0);
                        vec3 starCol = mix(vec3(1.0, 0.78, 0.58), vec3(0.76, 0.88, 1.0), tint);
                        stars += starCol * (0.45 + 1.65 * mag);
                    }
                    // Subtle galactic plane band
                    float band = exp(-abs(d.y + 0.18 * sin(d.x * 2.2)) * 6.5);
                    float nebula = fbm(d * 4.5);
                    stars += vec3(0.03, 0.05, 0.11) * band * (0.5 + nebula);
                    return stars;
                }

                void main() {
                    vec3 rayDir = normalize(
                        uCamForward
                        + vNdc.x * uAspect * uTanHalfFov * uCamRight
                        + vNdc.y * uTanHalfFov * uCamUp
                    );

                    vec3 pos = uCamPos;
                    vec3 vel = rayDir;

                    float rHorizon = 0.5 * uRs * (1.0 + sqrt(max(0.002, 1.0 - uSpin * uSpin)));
                    float rIscoWorld = 0.5 * uRs * uIsco;
                    float rOuter = max(rIscoWorld * 3.4, uRs * 6.8);

                    vec3 accum = vec3(0.0);
                    float transmittance = 1.0;
                    bool captured = false;

                    // Conserved angular momentum vector |x x d|
                    vec3 Lvec = cross(pos, vel);
                    float L2 = dot(Lvec, Lvec);

                    const int STEPS = 84;
                    for (int i = 0; i < STEPS; i++) {
                        float r = length(pos);
                        if (r < rHorizon * 1.02) {
                            captured = true;
                            break;
                        }
                        if (r > 62.0 && dot(pos, vel) > 0.0) {
                            break;
                        }

                        float stepSize = clamp(0.085 * r, 0.07, 1.45);
                        if (abs(pos.y) < 1.2 && r < rOuter * 1.15) {
                            stepSize = min(stepSize, max(0.07, 0.35 * abs(pos.y) + 0.06));
                        }

                        // GR null-geodesic effective force: -1.5 * rs * L^2 / r^5 * x
                        float r2 = max(r * r, 0.04);
                        vec3 acc = (-1.5 * uRs * uLensPower * L2 / (r2 * r2 * r)) * pos;

                        vec3 prevPos = pos;
                        vel = normalize(vel + acc * stepSize);
                        pos += vel * stepSize;

                        // Check equatorial accretion disk crossing (y = 0)
                        if (uMode != 0 && uDiskDensity > 0.01 && prevPos.y * pos.y <= 0.0) {
                            float tHit = abs(prevPos.y) / max(1e-5, abs(prevPos.y - pos.y));
                            vec3 hit = mix(prevPos, pos, tHit);
                            float rh = length(hit.xz);

                            if (rh >= rIscoWorld && rh <= rOuter) {
                                float uNorm = (rh - rIscoWorld) / max(0.1, rOuter - rIscoWorld);
                                float angle = atan(hit.z, hit.x);
                                float omega = 2.6 / (pow(max(0.4, rh / (0.5 * uRs)), 1.5) + uSpin * 0.6);
                                float spiral = fbm(vec3(rh * 0.85, angle * 2.2 - uTime * omega * 1.4, rh * 0.35 - uTime * 0.25));
                                float ringBand = 0.55 + 0.45 * sin(rh * 4.5 - uTime * omega * 2.0 + spiral * 4.0);

                                // Novikov-Thorne radial temp falloff + relativistic Doppler beaming
                                float radialProf = pow(clamp(1.0 - uNorm, 0.0, 1.0), 1.35) * smoothstep(rIscoWorld, rIscoWorld + 0.45, rh);
                                vec3 tangent = normalize(vec3(-hit.z, 0.0, hit.x));
                                float beta = clamp(sqrt(0.45 * uRs / max(rh, rHorizon * 1.1)), 0.0, 0.62);
                                float mu = dot(tangent, -vel);
                                float gamma = inversesqrt(max(0.15, 1.0 - beta * beta));
                                float gravRedshift = sqrt(max(0.08, 1.0 - rHorizon / rh));
                                float gFactor = gravRedshift / (gamma * max(0.25, 1.0 - beta * mu));
                                float beam = clamp(pow(gFactor, 3.2), 0.18, 2.8);

                                float density = radialProf * (0.45 + 0.55 * spiral) * ringBand * uDiskDensity;
                                vec3 emitCol = blackbodyColor(0.28 + 0.72 * radialProf * gFactor);
                                accum += transmittance * emitCol * density * beam * 1.35;
                                transmittance *= (1.0 - clamp(density * 0.75, 0.0, 0.88));
                            }
                        }
                    }

                    // Photon-sphere grazing glow
                    float closest = sqrt(L2);
                    float critB = 2.598 * uRs * uLensPower;
                    float photonRing = exp(-abs(closest - critB) * 3.8) * 0.55;
                    vec3 ringColor = mix(vec3(1.0, 0.62, 0.25), vec3(0.65, 0.88, 1.0), uHawkingGlow);

                    vec3 bg = captured ? vec3(0.0) : skyboxStars(vel);
                    vec3 finalCol = accum + transmittance * (bg + ringColor * photonRing);

                    if (uHawkingGlow > 0.01 && captured) {
                        // Subtle horizon thermal glow strictly scaled for Hawking mode
                        finalCol += vec3(0.35, 0.78, 1.0) * uHawkingGlow * 0.18;
                    }

                    gl_FragColor = vec4(finalCol, 1.0);
                }
            `,
        });

        const quad = new THREE.Mesh(quadGeo, quadMat);
        quad.frustumCulled = false;
        quad.renderOrder = -5;
        root.add(quad);

        this.registry.trackGroup(root);
        this.rootGroup = root;
        ctx.scene.add(root);

        this.rebuildModeOverlays();
    }

    getModes(): ModeSpec[] {
        return BLACKHOLE_MODES;
    }

    getActiveModeId(): string {
        return this.modeId;
    }

    setMode(modeId: string): void {
        if (MODE_INDEX[modeId] === undefined) return;
        this.modeId = modeId;
        const spec = BLACKHOLE_MODES.find((m) => m.id === modeId);
        if (spec) {
            this.applyParam(spec.slider.defaultValue);
        }
        this.rebuildModeOverlays();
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
        const spec = BLACKHOLE_MODES.find((m) => m.id === this.modeId);
        if (spec) this.applyParam(spec.slider.defaultValue);
        this.rebuildModeOverlays();
        this.ctx?.wake();
    }

    getTelemetry(): TelemetryItem[] {
        const effectiveSpin = this.modeId === 'kerr' ? this.spinA : 0;
        const rsKm = schwarzschildRadiusKm(this.massSolar);
        const rPlus = kerrHorizonM(effectiveSpin);
        const rIsco = kerrProgradeIscoM(effectiveSpin);
        const etaPct = kerrRadiativeEfficiency(effectiveSpin) * 100;
        const tHawking = hawkingTemperatureK(this.massSolar);

        if (this.modeId === 'hawking') {
            return [
                { label: 'M', value: `${this.massSolar.toFixed(0)} M☉` },
                { label: 'T_H', value: `${tHawking.toExponential(2)} K` },
                { label: 'CMB', value: '2.725 K' },
            ];
        }
        if (this.modeId === 'kerr') {
            return [
                { label: 'a/M', value: effectiveSpin.toFixed(3) },
                { label: 'r₊', value: `${rPlus.toFixed(2)} M` },
                { label: 'r_ISCO', value: `${rIsco.toFixed(2)} M` },
                { label: 'η', value: `${etaPct.toFixed(1)}%` },
            ];
        }
        return [
            { label: 'r_s', value: `${rsKm.toFixed(1)} km` },
            { label: 'Shadow', value: `${shadowDiameterRs().toFixed(2)} r_s` },
            { label: 'r_ISCO', value: `${rIsco.toFixed(2)} M` },
            { label: 'η', value: `${etaPct.toFixed(1)}%` },
        ];
    }

    private applyParam(val: number): void {
        switch (this.modeId) {
            case 'schwarzschild':
                this.massSolar = Math.max(3, Math.min(100, val));
                break;
            case 'kerr':
                this.spinA = Math.max(0, Math.min(0.998, val));
                this.updateErgosphereGeometry();
                break;
            case 'accretion':
                this.diskDensity = Math.max(0.1, Math.min(1.0, val / 100));
                break;
            case 'lensing':
                this.lensStrength = Math.max(0.2, Math.min(1.0, val / 100));
                break;
            case 'hawking':
                this.massSolar = Math.max(1, Math.min(100, val));
                break;
        }
    }

    private clearOverlays(): void {
        if (this.overlayGroup && this.ctx) {
            this.ctx.scene.remove(this.overlayGroup);
            this.registry.disposeGroup(this.overlayGroup);
        }
        this.overlayGroup = null;
        this.ergosphereMesh = null;
        this.ergosphereBasePos = null;
        this.hawkingPoints = null;
        this.hawkingPhases = null;
    }

    private rebuildModeOverlays(): void {
        this.clearOverlays();
        if (!this.ctx) return;

        const group = new THREE.Group();
        group.name = 'blackhole_overlays';

        if (this.modeId === 'schwarzschild') {
            const rs = this.currentRsWorld();
            const photonGeo = new THREE.TorusGeometry(1.5 * rs, 0.035, 16, 128);
            photonGeo.rotateX(Math.PI / 2);
            const photonMat = new THREE.MeshBasicMaterial({
                color: 0xfbbf24,
                transparent: true,
                opacity: 0.45,
                depthWrite: false,
            });
            group.add(new THREE.Mesh(photonGeo, photonMat));
        } else if (this.modeId === 'kerr') {
            const sphereGeo = new THREE.SphereGeometry(1, 32, 20);
            const wireGeo = new THREE.WireframeGeometry(sphereGeo);
            sphereGeo.dispose();
            this.ergosphereBasePos = Float32Array.from(wireGeo.attributes.position.array as Float32Array);

            const wireMat = new THREE.LineBasicMaterial({
                color: 0x38bdf8,
                transparent: true,
                opacity: 0.28,
                depthWrite: false,
            });
            this.ergosphereMesh = new THREE.LineSegments(wireGeo, wireMat);
            group.add(this.ergosphereMesh);
            this.updateErgosphereGeometry();
        } else if (this.modeId === 'accretion') {
            const jetGeo = new THREE.ConeGeometry(0.65, 14, 24, 1, true);
            const jetMat = new THREE.MeshBasicMaterial({
                color: 0x60a5fa,
                transparent: true,
                opacity: 0.16,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
            });
            const topJet = new THREE.Mesh(jetGeo, jetMat);
            topJet.position.y = 7.5;
            topJet.rotation.x = Math.PI;
            const botJet = new THREE.Mesh(jetGeo, jetMat);
            botJet.position.y = -7.5;
            group.add(topJet, botJet);
        } else if (this.modeId === 'hawking') {
            const count = 420;
            const pos = new Float32Array(count * 3);
            const col = new Float32Array(count * 3);
            const phases = new Float32Array(count * 4);
            for (let i = 0; i < count; i++) {
                const theta = Math.random() * Math.PI * 2;
                const phi = Math.acos(2 * Math.random() - 1);
                phases[i * 4] = Math.sin(phi) * Math.cos(theta);
                phases[i * 4 + 1] = Math.cos(phi);
                phases[i * 4 + 2] = Math.sin(phi) * Math.sin(theta);
                phases[i * 4 + 3] = Math.random();
                const isEscaping = i % 2 === 0;
                col[i * 3] = isEscaping ? 0.45 : 0.98;
                col[i * 3 + 1] = isEscaping ? 0.92 : 0.35;
                col[i * 3 + 2] = isEscaping ? 1.0 : 0.45;
            }
            const pGeo = new THREE.BufferGeometry();
            pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            pGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
            const pMat = new THREE.PointsMaterial({
                size: 0.18,
                vertexColors: true,
                transparent: true,
                opacity: 0.85,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            this.hawkingPhases = phases;
            this.hawkingPoints = new THREE.Points(pGeo, pMat);
            group.add(this.hawkingPoints);
        }

        this.registry.trackGroup(group);
        this.overlayGroup = group;
        this.ctx.scene.add(group);
    }

    private currentRsWorld(): number {
        if (this.modeId === 'schwarzschild' || this.modeId === 'hawking') {
            return 1.0 + (this.massSolar / 100) * 2.2;
        }
        return 2.0;
    }

    private updateErgosphereGeometry(): void {
        if (!this.ergosphereMesh || !this.ergosphereBasePos) return;
        const rs = this.currentRsWorld();
        const mWorld = 0.5 * rs;
        const posAttr = this.ergosphereMesh.geometry.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const base = this.ergosphereBasePos;

        for (let i = 0; i < base.length; i += 3) {
            const x = base[i], y = base[i + 1], z = base[i + 2];
            const rErgo = kerrErgosphereRadiusM(this.spinA, y) * mWorld;
            arr[i] = x * rErgo;
            arr[i + 1] = y * rErgo;
            arr[i + 2] = z * rErgo;
        }
        posAttr.needsUpdate = true;
    }

    update(realDt: number, elapsed: number): void {
        if (!this.ctx) return;

        const simTime = elapsed * this.timeScale;
        const cam = this.ctx.camera;
        cam.matrixWorld.extractBasis(this.camRight, this.camUp, this.camBack);
        this.camForward.copy(this.camBack).negate();

        const rs = this.currentRsWorld();
        const effectiveSpin = this.modeId === 'kerr' ? this.spinA : 0;

        this.rayUniforms.uCamPos.value.copy(cam.position);
        this.rayUniforms.uCamRight.value.copy(this.camRight);
        this.rayUniforms.uCamUp.value.copy(this.camUp);
        this.rayUniforms.uCamForward.value.copy(this.camForward);
        this.rayUniforms.uTanHalfFov.value = Math.tan(THREE.MathUtils.degToRad(cam.fov * 0.5));
        this.rayUniforms.uAspect.value = cam.aspect;
        this.rayUniforms.uTime.value = simTime;
        this.rayUniforms.uRs.value = rs;
        this.rayUniforms.uSpin.value = effectiveSpin;
        this.rayUniforms.uIsco.value = kerrProgradeIscoM(effectiveSpin);
        this.rayUniforms.uDiskDensity.value = this.modeId === 'accretion' ? this.diskDensity * 1.25 : 0.72;
        this.rayUniforms.uLensPower.value = this.modeId === 'lensing' ? 0.55 + this.lensStrength * 0.75 : 1.0;
        this.rayUniforms.uMode.value = MODE_INDEX[this.modeId] ?? 0;
        this.rayUniforms.uHawkingGlow.value =
            this.modeId === 'hawking' ? Math.min(1.0, 20 / Math.max(1, this.massSolar)) : 0.0;

        if (this.overlayGroup && this.modeId === 'schwarzschild') {
            const ringScale = rs / 1.66;
            this.overlayGroup.scale.setScalar(ringScale * 0.6);
        }

        if (this.hawkingPoints && this.hawkingPhases && realDt > 0) {
            const posAttr = this.hawkingPoints.geometry.attributes.position as THREE.BufferAttribute;
            const arr = posAttr.array as Float32Array;
            const phases = this.hawkingPhases;
            const count = phases.length / 4;
            const rate = (0.35 + (1 - this.massSolar / 100) * 1.1) * this.timeScale;

            for (let i = 0; i < count; i++) {
                phases[i * 4 + 3] = (phases[i * 4 + 3] + realDt * rate) % 1.0;
                const progress = phases[i * 4 + 3];
                const escaping = i % 2 === 0;
                const r = escaping ? rs * (1.03 + progress * 4.5) : rs * (1.03 - progress * 0.45);
                arr[i * 3] = phases[i * 4] * r;
                arr[i * 3 + 1] = phases[i * 4 + 1] * r;
                arr[i * 3 + 2] = phases[i * 4 + 2] * r;
            }
            posAttr.needsUpdate = true;
        }
    }

    isSettled(): boolean {
        return true;
    }

    dispose(): void {
        this.clearOverlays();
        if (this.rootGroup && this.ctx) {
            this.ctx.scene.remove(this.rootGroup);
            this.registry.disposeGroup(this.rootGroup);
        }
        this.rootGroup = null;
        this.ctx = null;
    }
}
