import * as THREE from 'three';
import starsCatalog from '../../assets/stars_data.json';

interface StarRecord {
    name: string;
    x: number;
    y: number;
    z: number;
    mag: number;
    color: string;
}

function mulberry32(seed: number): () => number {
    let t = seed >>> 0;
    return () => {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Single-draw-call 3D skybox starfield combining real Hipparcos catalog stars
 * from assets/stars_data.json with seeded spectral background stars so 3D foreground
 * geometry naturally occludes stars.
 */
export class Starfield3D {
    readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
    private readonly uniforms: {
        uTime: { value: number };
        uPixelRatio: { value: number };
    };

    constructor(backgroundCount = 1200) {
        const realStars = (starsCatalog as StarRecord[]).filter(
            (s) => Math.hypot(s.x, s.y, s.z) > 0.01,
        );
        const total = realStars.length + backgroundCount;

        const positions = new Float32Array(total * 3);
        const colors = new Float32Array(total * 3);
        const sizes = new Float32Array(total);
        const phases = new Float32Array(total);

        const tmpColor = new THREE.Color();
        const radius = 920;

        realStars.forEach((s, i) => {
            const len = Math.hypot(s.x, s.y, s.z);
            positions[i * 3] = (s.x / len) * radius;
            positions[i * 3 + 1] = (s.y / len) * radius;
            positions[i * 3 + 2] = (s.z / len) * radius;

            tmpColor.set(s.color);
            colors[i * 3] = tmpColor.r;
            colors[i * 3 + 1] = tmpColor.g;
            colors[i * 3 + 2] = tmpColor.b;

            const brightness = Math.max(0.55, Math.min(1.6, 1.35 - s.mag * 0.22));
            sizes[i] = 2.6 * brightness;
            phases[i] = i * 1.13;
        });

        const rand = mulberry32(42137);
        const spectralHex = ['#cad7ff', '#f8f7ff', '#fff4ea', '#ffcc66', '#9bbcff'];

        for (let j = 0; j < backgroundCount; j++) {
            const idx = realStars.length + j;
            const u = rand() * 2 - 1;
            const theta = rand() * Math.PI * 2;
            const sinPhi = Math.sqrt(Math.max(0, 1 - u * u));

            positions[idx * 3] = radius * sinPhi * Math.cos(theta);
            positions[idx * 3 + 1] = radius * u;
            positions[idx * 3 + 2] = radius * sinPhi * Math.sin(theta);

            tmpColor.set(spectralHex[Math.floor(rand() * spectralHex.length)]);
            const dim = 0.45 + rand() * 0.5;
            colors[idx * 3] = tmpColor.r * dim;
            colors[idx * 3 + 1] = tmpColor.g * dim;
            colors[idx * 3 + 2] = tmpColor.b * dim;

            sizes[idx] = 0.9 + rand() * 1.6;
            phases[idx] = rand() * Math.PI * 2;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
        geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
        geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

        this.uniforms = {
            uTime: { value: 0 },
            uPixelRatio: { value: 1 },
        };

        const mat = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            vertexShader: /* glsl */ `
                attribute vec3 aColor;
                attribute float aSize;
                attribute float aPhase;
                uniform float uTime;
                uniform float uPixelRatio;
                varying vec3 vColor;
                varying float vAlpha;

                void main() {
                    vColor = aColor;
                    vAlpha = 0.72 + 0.28 * sin(uTime * 1.4 + aPhase);
                    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                    gl_PointSize = aSize * uPixelRatio * (460.0 / max(80.0, -mvPosition.z));
                    gl_Position = projectionMatrix * mvPosition;
                }
            `,
            fragmentShader: /* glsl */ `
                varying vec3 vColor;
                varying float vAlpha;

                void main() {
                    vec2 p = gl_PointCoord - vec2(0.5);
                    float r = length(p) * 2.0;
                    if (r > 1.0) discard;
                    float core = exp(-r * r * 5.2);
                    gl_FragColor = vec4(vColor * (0.9 + core * 0.5), core * vAlpha);
                }
            `,
        });

        this.points = new THREE.Points(geo, mat);
        this.points.name = 'waveism_starfield_3d';
        this.points.renderOrder = -10;
        this.points.frustumCulled = false;
    }

    update(elapsed: number, pixelRatio: number): void {
        this.uniforms.uTime.value = elapsed;
        this.uniforms.uPixelRatio.value = pixelRatio;
    }

    dispose(): void {
        this.points.geometry.dispose();
        this.points.material.dispose();
    }
}
