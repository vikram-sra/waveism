import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { AdaptiveDprController } from '../src/engine/AdaptiveDpr';
import type { SceneModule, SceneMountContext } from '../src/engine/types';
import { WaveManifoldScene } from '../src/scenes/home/WaveManifoldScene';
import {
    createGravityWaveState,
    evalHomeWaveHeight,
    sampleHomeWaveField,
    stepGravityWaveState,
} from '../src/scenes/home/waveFieldMath';
import { SCENE_REGISTRY } from '../src/scenes/registry';
import {
    GOLDEN_GROWTH_B,
    PHI,
    buildFibonacciSpiralPath,
    compute3dSpiralBasis,
    computeSilenceDollyProgress,
    computeSilenceDollyTarget,
    computeSpiralDepthZ,
    projectSpiralPoint3D,
} from '../src/shell/FibonacciCursor';
import { Page1MotionSystem, createDefaultCameraBasis, sphereSizeFor } from '../src/shell/motionSystem';
import { SPHERE_TOTEM_IDS, drawSphereTotem } from '../src/shell/sphereTotems';
import { buildScaleInfo } from '../src/shell/ScaleAtlasHome';
import { MODULE_CATALOG } from '../src/ontology/catalog';
import { SCALE_REFERENCES, nearestScaleReference } from '../src/ontology/scaleReferences';

function createMockContext(scene: THREE.Scene, camera: THREE.PerspectiveCamera): SceneMountContext {
    return {
        scene,
        camera,
        canvas: { clientWidth: 1280, clientHeight: 720 } as unknown as HTMLCanvasElement,
        wake: () => { },
    };
}

function assertGeometryFinite(root: THREE.Object3D, label: string): void {
    root.traverse((obj) => {
        const mesh = obj as THREE.Object3D & { geometry?: THREE.BufferGeometry };
        const pos = mesh.geometry?.getAttribute('position');
        if (!pos) return;
        const arr = pos.array as ArrayLike<number>;
        for (let i = 0; i < arr.length; i++) {
            expect(Number.isFinite(arr[i]), `Non-finite vertex in ${label} at index ${i}`).toBe(true);
        }
    });
}

describe('Phase 5 AdaptiveDprController', () => {
    it('steps down on sustained slow frames, holds at 60fps, recovers when fast, and ignores resume spikes', () => {
        const ctrl = new AdaptiveDprController(2.5);
        expect(ctrl.getCurrentDpr()).toBe(2.5);

        // Hold steady at 60fps (16.6 ms)
        for (let i = 0; i < 60; i++) {
            expect(ctrl.recordFrame(16.6)).toBe(2.5);
        }

        // Ignore huge tab-resume spike (>250ms)
        expect(ctrl.recordFrame(5000)).toBe(2.5);
        expect(ctrl.recordFrame(Number.NaN)).toBe(2.5);

        // Sustained slow frames (~30ms) step DPR down cleanly >= 1.0
        let dpr = 2.5;
        for (let i = 0; i < 80; i++) {
            dpr = ctrl.recordFrame(30);
        }
        expect(dpr).toBeLessThan(2.5);
        expect(dpr).toBeGreaterThanOrEqual(1.0);

        // Sustained fast frames (~10ms) step back up toward nativeDpr — slowly (after a cooldown and
        // ~3 s of fast frames), because each change reallocates the backbuffer and is itself a hitch
        let recovered = dpr;
        for (let i = 0; i < 400; i++) {
            recovered = ctrl.recordFrame(10);
        }
        expect(recovered).toBeGreaterThan(dpr);
        // Never climbs back to the resolution that was measured as too slow
        expect(recovered).toBeLessThan(2.5);
    });

    it('ignores a brief hitch, and recovers after a genuine drop on a vsync-locked 60 Hz screen', () => {
        const ctrl = new AdaptiveDprController(2, { maxDpr: 2 });
        // Shader-compile style hitch, then steady vsync frames: no drop at all
        for (const ms of [150, 150, 150]) ctrl.recordFrame(ms);
        for (let i = 0; i < 2000; i++) ctrl.recordFrame(16.67);
        expect(ctrl.getCurrentDpr()).toBe(2);

        // A genuinely slow stretch drops once; ~10 s steady at vsync later earns a step back up
        for (let i = 0; i < 120; i++) ctrl.recordFrame(32);
        const dropped = ctrl.getCurrentDpr();
        expect(dropped).toBeLessThan(2);
        for (let i = 0; i < 900; i++) ctrl.recordFrame(16.67);
        expect(ctrl.getCurrentDpr()).toBeGreaterThan(dropped);
    });

    it('drops in one decisive step and never oscillates between resolutions', () => {
        const ctrl = new AdaptiveDprController(2);
        const changes: number[] = [];
        let prev = ctrl.getCurrentDpr();
        // A device that renders 2× DPR at ~36 ms and runs fast whenever DPR ≤ 1.5
        for (let i = 0; i < 6000; i++) {
            const d = ctrl.getCurrentDpr();
            const next = ctrl.recordFrame(d > 1.5 ? 36 : 11);
            if (next !== prev) changes.push(next);
            prev = next;
        }
        // One cut straight to a sustainable DPR (≈ 2·√(16.7/36) ≈ 1.36), then at most one step back up
        expect(changes[0]).toBeLessThanOrEqual(1.5);
        expect(changes.length).toBeLessThanOrEqual(2);
        expect(ctrl.getCurrentDpr()).toBeLessThanOrEqual(1.75);
    });
});

describe('Phase 5 All 13 SceneModules Lifecycle & Slider/TimeScale Boundary Fuzzer', () => {
    it('mounts cleanly, survives extreme slider/pointer/NaN inputs across all 47 modes, and disposes with 0 leftover scene nodes', async () => {
        const entries: Array<{ id: string; load: () => Promise<SceneModule> }> = [
            { id: 'home', load: async () => new WaveManifoldScene() },
            ...Object.values(SCENE_REGISTRY).map((e) => ({ id: e.id, load: e.load })),
        ];
        expect(entries.length).toBe(13);

        const raycaster = new THREE.Raycaster();
        const tapNdc = new THREE.Vector2(0, 0);
        const hoverNdc = new THREE.Vector2(0.15, -0.1);

        for (const entry of entries) {
            const threeScene = new THREE.Scene();
            const camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.1, 2000);
            camera.position.set(0, 10, 28);
            camera.lookAt(0, 0, 0);
            camera.updateMatrixWorld();

            const mod = await entry.load();
            mod.mount(createMockContext(threeScene, camera));
            expect(threeScene.children.length, `${entry.id} mounted empty scene`).toBeGreaterThan(0);

            const modes = mod.getModes?.() ?? [];
            const modeIds = modes.length > 0 ? modes.map((m) => m.id) : ['default'];

            for (let mIdx = 0; mIdx < modeIds.length; mIdx++) {
                const modeSpec = modes[mIdx];
                if (modeSpec) mod.setMode?.(modeSpec.id);

                const fuzzParams = modeSpec
                    ? [
                        modeSpec.slider.min,
                        modeSpec.slider.defaultValue,
                        modeSpec.slider.max,
                        Number.NaN,
                        Number.POSITIVE_INFINITY,
                        Number.NEGATIVE_INFINITY,
                    ]
                    : [0, 1, Number.NaN];

                for (const pVal of fuzzParams) {
                    mod.setParam?.(pVal);
                }
                for (const scale of [0.1, 1.0, 3.0, 0, 100]) {
                    mod.setTimeScale?.(scale);
                }

                mod.update(1 / 60, 0.25);
                mod.update(0.05, 0.75);
                mod.update(0, 0.75);
                mod.onPointerTap?.(tapNdc, raycaster);
                mod.onPointerHover?.(hoverNdc, raycaster);
                mod.update(1 / 60, 0.77);

                const telemetry = mod.getTelemetry?.() ?? [];
                for (const item of telemetry) {
                    expect(item.value, `${entry.id}:${modeIds[mIdx]} telemetry NaN`).not.toContain('NaN');
                    expect(item.value, `${entry.id}:${modeIds[mIdx]} telemetry Infinity`).not.toContain('Infinity');
                    expect(item.value, `${entry.id}:${modeIds[mIdx]} telemetry undefined`).not.toContain('undefined');
                }

                assertGeometryFinite(threeScene, `${entry.id}:${modeIds[mIdx]}`);
            }

            mod.reset?.();
            mod.dispose();
            expect(threeScene.children.length, `${entry.id} leaked children after dispose`).toBe(0);
        }
    }, 15_000);
});

describe('Phase 5 50-Swap VRAM Disposal Stress Gate', () => {
    it('disposes GPU geometries and materials cleanly across 50 consecutive scene swaps', async () => {
        const loaders: Array<() => Promise<SceneModule>> = [
            async () => new WaveManifoldScene(),
            ...Object.values(SCENE_REGISTRY).map((e) => e.load),
        ];

        const geoSpy = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
        const matSpy = vi.spyOn(THREE.Material.prototype, 'dispose');

        try {
            const threeScene = new THREE.Scene();
            const camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.1, 2000);
            camera.position.set(0, 10, 28);
            camera.updateMatrixWorld();

            for (let i = 0; i < 50; i++) {
                const mod = await loaders[i % loaders.length]();
                mod.mount(createMockContext(threeScene, camera));
                mod.update(1 / 60, i * 0.1);
                mod.dispose();
                expect(threeScene.children.length).toBe(0);
            }

            expect(geoSpy.mock.calls.length).toBeGreaterThan(50);
            expect(matSpy.mock.calls.length).toBeGreaterThan(50);
        } finally {
            geoSpy.mockRestore();
            matSpy.mockRestore();
        }
    });
});

describe('Phase 5 CPU Per-Frame Budget Profiling Gate', () => {
    it('keeps per-frame update CPU cost under 8.0 ms across heavy CPU/hybrid scenes', async () => {
        const targets = ['chaos', 'arrow', 'wave_theory', 'quantum', 'uncertainty', 'cosmic'] as const;

        for (const id of targets) {
            const threeScene = new THREE.Scene();
            const camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.1, 2000);
            camera.position.set(0, 12, 34);
            camera.updateMatrixWorld();

            const mod = await SCENE_REGISTRY[id].load();
            mod.mount(createMockContext(threeScene, camera));

            // Warmup JIT
            for (let i = 0; i < 5; i++) {
                mod.update(1 / 60, i / 60);
            }

            const start = performance.now();
            const frames = 60;
            for (let i = 0; i < frames; i++) {
                mod.update(1 / 60, (i + 5) / 60);
            }
            const avgMs = (performance.now() - start) / frames;
            mod.dispose();

            expect(avgMs, `${id} average frame CPU time ${avgMs.toFixed(3)}ms exceeded 8.0ms`).toBeLessThan(8.0);
        }
    });
});

describe('3D Scale Atlas Home Layout', () => {
    const settle = (w: number, h: number, pointer?: [number, number]) => {
        const sys = new Page1MotionSystem();
        sys.initOrbits(MODULE_CATALOG.map((m) => m.id), 7, buildScaleInfo());
        const cam = createDefaultCameraBasis(w, h);
        const gravity = createGravityWaveState();
        if (pointer) sys.setPointer(pointer[0], pointer[1]);
        let out = sys.step(1 / 60, 0, cam, gravity);
        for (let i = 1; i <= 240; i++) out = sys.step(1 / 60, i / 60, cam, gravity);
        return { sys, out, byId: new Map(out.map((o) => [o.id, o])) };
    };
    const scaleInfo = buildScaleInfo();
    const axisIds = MODULE_CATALOG.filter((m) => !scaleInfo.get(m.id)!.scaleFree)
        .sort((a, b) => a.scaleOrder - b.scaleOrder)
        .map((m) => m.id);
    const freeIds = MODULE_CATALOG.filter((m) => scaleInfo.get(m.id)!.scaleFree).map((m) => m.id);

    it('splits the catalog into 7 scale-bound and 5 scale-free modules', () => {
        expect(axisIds).toHaveLength(7);
        expect(axisIds[0]).toBe('uncertainty');
        expect(axisIds[axisIds.length - 1]).toBe('cosmic');
        expect(freeIds.sort()).toEqual(['arrow', 'chaos', 'fabric', 'resonance', 'wave_theory']);
    });

    it('orders scale-bound spheres along the ruler: left→right on landscape, bottom→top on portrait', () => {
        const wide = settle(1440, 900);
        const xs = axisIds.map((id) => wide.byId.get(id)!.screenX);
        for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]);

        const tall = settle(390, 844);
        const ys = axisIds.map((id) => tall.byId.get(id)!.screenY);
        for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeLessThan(ys[i - 1]);
    });

    it('floats scale-free spheres above the ruler', () => {
        for (const [w, h] of [[1440, 900], [390, 844]]) {
            const { byId } = settle(w, h);
            const freeY = Math.max(...freeIds.map((id) => byId.get(id)!.screenY));
            const axisY = Math.min(...axisIds.map((id) => byId.get(id)!.screenY));
            expect(freeY, `${w}x${h}`).toBeLessThan(axisY + 40);
        }
    });

    it('keeps every sphere on screen with no two sphere discs overlapping on desktop, tablet and phone', () => {
        for (const [w, h] of [[1440, 900], [1024, 768], [820, 1180], [390, 844]]) {
            const { out } = settle(w, h);
            for (const o of out) {
                expect(o.screenX, `${o.id} @${w}x${h}`).toBeGreaterThan(0);
                expect(o.screenX, `${o.id} @${w}x${h}`).toBeLessThan(w);
                expect(o.screenY, `${o.id} @${w}x${h}`).toBeGreaterThan(48);
                expect(o.screenY, `${o.id} @${w}x${h}`).toBeLessThan(h);
                expect(o.opacity).toBeGreaterThan(0.25);
            }
            for (let i = 0; i < out.length; i++) {
                for (let j = i + 1; j < out.length; j++) {
                    // Rendered sphere diameter matches ScaleAtlasHome (74 px, 56 px at ≤640 px wide) × perspective scale
                    const base = w <= 640 ? 56 : 74;
                    const minGap = 0.5 * base * (out[i].scale + out[j].scale);
                    const d = Math.hypot(out[i].screenX - out[j].screenX, out[i].screenY - out[j].screenY);
                    expect(d, `${out[i].id}/${out[j].id} @${w}x${h}`).toBeGreaterThan(minGap);
                }
            }
        }
    });

    it('treats the pointer as a probe: nearby spheres lift toward the viewer and the ruler reads out its scale', () => {
        const rest = settle(1440, 900);
        const target = rest.byId.get('blackhole')!;
        const ndc: [number, number] = [(target.screenX / 1440) * 2 - 1, 1 - (target.screenY / 900) * 2];
        const probed = settle(1440, 900, ndc);
        expect(probed.byId.get('blackhole')!.signalLock).toBeGreaterThan(0.3);
        expect(probed.byId.get('blackhole')!.camDepth).toBeLessThan(target.camDepth);

        const guides = probed.sys.getGuides()!;
        expect(guides.probe).not.toBeNull();
        expect(guides.minExponent).toBe(-35);
        expect(guides.maxExponent).toBe(25);
        const exps = guides.ticks.map((t) => t.exponent);
        expect(exps).toEqual([...exps].sort((a, b) => a - b));

        // Moving the probe toward the cosmic end raises the read-out exponent
        const left = settle(1440, 900, [-0.7, -0.3]).sys.getGuides()!.probe!.exponent;
        const right = settle(1440, 900, [0.7, -0.3]).sys.getGuides()!.probe!.exponent;
        expect(right).toBeGreaterThan(left);
    });
});

describe('Spiral body in the atlas', () => {
    const make = (w: number, h: number, restPx: number) => {
        const sys = new Page1MotionSystem();
        sys.initOrbits(MODULE_CATALOG.map((m) => m.id), 7, buildScaleInfo());
        sys.setSpiralRestBody(restPx);
        const cam = createDefaultCameraBasis(w, h);
        const gravity = createGravityWaveState();
        let out = sys.step(1 / 60, 0, cam, gravity);
        for (let i = 1; i <= 120; i++) out = sys.step(1 / 60, i / 60, cam, gravity);
        return { sys, cam, gravity, out };
    };

    it('rests inside the viewport at the scale-free ring, and the layout keeps spheres off it', () => {
        for (const [w, h] of [[390, 844], [1440, 900]]) {
            const { sys, out } = make(w, h, 56);
            const rest = sys.getSpiralRest()!;
            expect(rest.x).toBeGreaterThan(0);
            expect(rest.x).toBeLessThan(w);
            expect(rest.y).toBeGreaterThan(48);
            expect(rest.y).toBeLessThan(h);
            for (const o of out) {
                const r = (sphereSizeFor(w, h) / 2) * o.scale;
                expect(Math.hypot(o.screenX - rest.x, o.screenY - rest.y), `${o.id} @${w}x${h}`).toBeGreaterThan(r + 28 * rest.scale * 0.8);
            }
        }
    });

    it('during the idle dolly, spheres stream away from the spiral, wherever it is on screen', () => {
        const { sys, cam, gravity, out } = make(1440, 900, 0);
        // Spiral off to the right of centre
        const dolly = { progress: 0.3, ndcX: 0.5, ndcY: 0 };
        const spiralX = (0.5 * 0.5 + 0.5) * 1440;
        const moved = sys.step(1 / 60, 3, cam, gravity, dolly);
        let outward = 0;
        for (let i = 0; i < out.length; i++) {
            const before = Math.hypot(out[i].screenX - spiralX, out[i].screenY - 450);
            const after = Math.hypot(moved[i].screenX - spiralX, moved[i].screenY - 450);
            if (after > before) outward++;
        }
        expect(outward).toBeGreaterThanOrEqual(10);
    });
});

describe('3D Scale Atlas ruler read-out reach', () => {
    it('reaches every reference within the ruler span on landscape and portrait (continuous probe exponent)', () => {
        const reachable = SCALE_REFERENCES.filter((r) => r.exponent <= 25).map((r) => r.label);
        for (const [w, h] of [[1440, 900], [390, 844]]) {
            const sys = new Page1MotionSystem();
            sys.initOrbits(MODULE_CATALOG.map((m) => m.id), 7, buildScaleInfo());
            const cam = createDefaultCameraBasis(w, h);
            const gravity = createGravityWaveState();
            const seen = new Set<string>();
            let prev: ReturnType<typeof nearestScaleReference> = null;
            let t = 0;
            for (let k = 0; k <= 400; k++) {
                const s = -1 + (2 * k) / 400;
                // Sweep along the ruler: horizontal on landscape, vertical on portrait
                if (w > h) sys.setPointer(s, -0.3);
                else sys.setPointer(0, s);
                for (let i = 0; i < 6; i++) sys.step(1 / 60, (t += 1 / 60), cam, gravity);
                const probe = sys.getGuides()?.probe;
                if (!probe) continue;
                prev = nearestScaleReference(probe.exponent, prev);
                if (prev) seen.add(prev.label);
            }
            const missing = reachable.filter((l) => !seen.has(l));
            expect(missing, `${w}x${h}`).toEqual([]);
        }
    });
});

describe('Phase 5 Spinning Fibonacci Spiral Pointer', () => {
    it('builds a valid SVG path following phi and dollies in slowly during total silence on Home', () => {
        const quarterGrowth = Math.exp(GOLDEN_GROWTH_B * (Math.PI / 2));
        expect(quarterGrowth).toBeCloseTo(PHI, 12);

        const d = buildFibonacciSpiralPath(22, 22, 0.85, Math.PI * 3.1, 96, 0);
        expect(d.startsWith('M ')).toBe(true);
        const cmds = d.split(' L ');
        expect(cmds).toHaveLength(97);

        for (const seg of cmds) {
            const coords = seg.replace(/^M /, '').trim().split(/\s+/).map(Number);
            expect(coords).toHaveLength(2);
            expect(Number.isFinite(coords[0])).toBe(true);
            expect(Number.isFinite(coords[1])).toBe(true);
            expect(coords[0]).toBeGreaterThan(2);
            expect(coords[0]).toBeLessThan(42);
            expect(coords[1]).toBeGreaterThan(2);
            expect(coords[1]).toBeLessThan(42);
        }

        // Stays 1.0x when moving, when off Home, or when audio is playing
        expect(computeSilenceDollyTarget(0.5, true, true)).toBe(1.0);
        expect(computeSilenceDollyTarget(12.0, false, true)).toBe(1.0);
        expect(computeSilenceDollyTarget(12.0, true, false)).toBe(1.0);

        // Smoothly and monotonically grows in total silence on Home until reaching 1.0 full-screen takeover
        expect(computeSilenceDollyProgress(0.5, true, true)).toBe(0);
        expect(computeSilenceDollyProgress(26.0, true, true)).toBe(1);
        const s3 = computeSilenceDollyTarget(3.0, true, true, 36);
        const s8 = computeSilenceDollyTarget(8.0, true, true, 36);
        const s26 = computeSilenceDollyTarget(26.0, true, true, 36);
        expect(s3).toBeGreaterThan(1.05);
        expect(s8).toBeGreaterThan(s3);
        expect(s26).toBe(36);

        // Flat 2D pointer at progress=0; full orthonormal 3D rotation with endless corner coverage at progress=1
        const flatBasis = compute3dSpiralBasis(0, 10, 0.5);
        expect(flatBasis.tiltRad).toBe(0);
        expect(flatBasis.uz).toBe(0);
        expect(flatBasis.vz).toBe(0);

        const diag = Math.hypot(1440, 900);
        const cornerDist = diag * 0.5;
        const focalPx = diag * 0.95;
        const fullScale = Math.max(46, diag / 28);
        const outerGuaranteedWrapLocal = 0.0008 * Math.exp(GOLDEN_GROWTH_B * (Math.PI * 12.8)) * fullScale;

        // Spiral starts deep inside the screen (large Z depth) and emerges forward toward the viewer
        const zDeep = computeSpiralDepthZ(0, focalPx, fullScale);
        const zMid = computeSpiralDepthZ(0.5, focalPx, fullScale);
        const zNear = computeSpiralDepthZ(1.0, focalPx, fullScale);
        expect(zDeep).toBeGreaterThan(focalPx * 40);
        expect(zMid).toBeLessThan(zDeep * 0.25);
        expect(zNear).toBeLessThan(focalPx);

        for (const tSec of [0, 4.5, 9.2, 15.7]) {
            const b3d = compute3dSpiralBasis(1.0, tSec, tSec * 0.8);
            const uNorm = Math.hypot(b3d.ux, b3d.uy, b3d.uz);
            const vNorm = Math.hypot(b3d.vx, b3d.vy, b3d.vz);
            const dotUV = b3d.ux * b3d.vx + b3d.uy * b3d.vy + b3d.uz * b3d.vz;
            expect(uNorm).toBeCloseTo(1, 6);
            expect(vNorm).toBeCloseTo(1, 6);
            expect(dotUV).toBeCloseTo(0, 6);
            expect(b3d.tiltRad).toBeGreaterThan(0.35);
            expect(Math.hypot(b3d.uz, b3d.vz)).toBeGreaterThan(0.34);

            // Origin starts seamlessly at exact center (720, 450) — zero inner end
            const origin = projectSpiralPoint3D(0, 0, b3d, 720, 450, focalPx, zNear, 0);
            expect(origin.sx).toBeCloseTo(720, 6);
            expect(origin.sy).toBeCloseTo(450, 6);

            // Along every 45° ray on the spiral plane, outer full wrap projects strictly past screen corners — zero outer ends
            for (let k = 0; k < 8; k++) {
                const a = (k / 8) * Math.PI * 2;
                const p = projectSpiralPoint3D(
                    outerGuaranteedWrapLocal * Math.cos(a),
                    outerGuaranteedWrapLocal * Math.sin(a),
                    b3d,
                    720,
                    450,
                    focalPx,
                    zNear,
                    0,
                );
                expect(Math.hypot(p.sx - 720, p.sy - 450)).toBeGreaterThan(cornerDist);
            }
        }
    });
});

describe('Phase 5 Page 1 Coupled Motion System', () => {
    it('remains undisturbed vacuum at rest, warps space fabric on pointer movement, and renders all 12 sphere totems', () => {
        const state = createGravityWaveState();
        for (let i = 0; i < 60; i++) {
            stepGravityWaveState(state, 1 / 60);
        }
        expect(state.motionEnergy).toBeCloseTo(0, 6);
        expect(evalHomeWaveHeight(0, 0, 1.0, state)).toBe(0);

        // Moving pointer triggers slow-mo gravitational anomaly and metric wave field
        state.targetX = 3.2;
        state.targetY = -1.8;
        for (let i = 0; i < 45; i++) {
            stepGravityWaveState(state, 1 / 60);
        }
        expect(state.centerX).toBeGreaterThan(0.6);
        expect(state.centerX).toBeLessThan(3.2);
        expect(state.motionEnergy).toBeGreaterThan(0.15);

        const sample = sampleHomeWaveField(0.1, 0, 1.6, 1.0, state);
        expect(Number.isFinite(sample.h)).toBe(true);
        expect(Math.abs(evalHomeWaveHeight(state.centerX, state.centerY, 1.0, state))).toBeGreaterThan(0.01);

        const sys = new Page1MotionSystem();
        sys.initOrbits([...SPHERE_TOTEM_IDS], 101);
        const cam = createDefaultCameraBasis(1440, 900);

        const initial = sys.step(1 / 60, 0, cam, state);
        let moved = initial;
        for (let i = 1; i <= 120; i++) {
            moved = sys.step(1 / 60, i * 0.25, cam, state);
        }

        // Spheres genuinely travel through 3D world space (X, Y, Z) with real perspective depth scaling
        let max3dDisplacement = 0;
        let minScale = Infinity;
        let maxScale = -Infinity;
        for (let i = 0; i < moved.length; i++) {
            const disp = Math.hypot(
                moved[i].worldX - initial[i].worldX,
                moved[i].worldY - initial[i].worldY,
                moved[i].worldZ - initial[i].worldZ,
            );
            if (disp > max3dDisplacement) max3dDisplacement = disp;
            if (moved[i].scale < minScale) minScale = moved[i].scale;
            if (moved[i].scale > maxScale) maxScale = moved[i].scale;
            expect(moved[i].screenX).toBeGreaterThan(20);
            expect(moved[i].screenX).toBeLessThan(1420);
            expect(moved[i].screenY).toBeGreaterThan(30);
            expect(moved[i].screenY).toBeLessThan(870);
        }
        expect(max3dDisplacement).toBeGreaterThan(3.0);
        expect(maxScale / minScale).toBeGreaterThan(1.45);

        // Silence emergence: as the single spiral comes forward out of the screen,
        // all 12 planets move outwards in Z (smaller camDepth, larger scale) and fan outwards in 3D
        // before dissolving completely away (opacity -> 0)
        const noDolly = sys.step(1 / 60, 31, cam, state, { progress: 0, ndcX: 0, ndcY: 0 });
        const midDolly = sys.step(1 / 60, 31, cam, state, { progress: 0.55, ndcX: 0, ndcY: 0 });
        const fullDolly = sys.step(1 / 60, 31, cam, state, { progress: 1.0, ndcX: 0, ndcY: 0 });

        let zOutwardCount = 0;
        for (let i = 0; i < noDolly.length; i++) {
            expect(noDolly[i].blurPx).toBe(0);
            expect(midDolly[i].blurPx).toBe(0);
            if (midDolly[i].camDepth < noDolly[i].camDepth - 2 && midDolly[i].scale > noDolly[i].scale) {
                zOutwardCount++;
            }
        }
        expect(zOutwardCount).toBeGreaterThanOrEqual(9);

        // Average pairwise 3D distance increases as spheres move individually away from each other
        const avgPairDist = (arr: typeof noDolly) => {
            let sum = 0;
            let count = 0;
            for (let i = 0; i < arr.length; i++) {
                for (let j = i + 1; j < arr.length; j++) {
                    sum += Math.hypot(
                        arr[i].worldX - arr[j].worldX,
                        arr[i].worldY - arr[j].worldY,
                        arr[i].worldZ - arr[j].worldZ,
                    );
                    count++;
                }
            }
            return sum / Math.max(1, count);
        };
        expect(avgPairDist(midDolly)).toBeGreaterThan(avgPairDist(noDolly) * 1.25);

        // Spiral zoom: all 12 spheres have fully disappeared (opacity === 0, blurPx === 0)
        // and physically zoom past the viewport edges out of the 1440x900 screen
        for (const out of fullDolly) {
            expect(out.opacity).toBe(0);
            expect(out.blurPx).toBe(0);
            const offscreen =
                out.screenX < -120 || out.screenX > 1560 || out.screenY < -120 || out.screenY > 1020;
            expect(offscreen, `${out.id} remained onscreen at (${out.screenX.toFixed(1)}, ${out.screenY.toFixed(1)})`).toBe(
                true,
            );
        }

        sys.setHoveredId('quantum');
        for (let i = 0; i < 60; i++) {
            moved = sys.step(1 / 60, 32 + i / 60, cam, state);
        }
        const hoveredQuantum = moved.find((m) => m.id === 'quantum')!;
        expect(hoveredQuantum.zIndex).toBe(80);
        expect(hoveredQuantum.opacity).toBe(1.0);

        // Verify all 12 miniature original-homepage sphere totems draw cleanly without errors
        let strokeCalls = 0;
        const mockCtx = {
            clearRect: () => { },
            save: () => { },
            restore: () => { },
            translate: () => { },
            rotate: () => { },
            beginPath: () => { },
            closePath: () => { },
            moveTo: () => { },
            lineTo: () => { },
            bezierCurveTo: () => { },
            arc: () => { },
            ellipse: () => { },
            rect: () => { },
            fill: () => { },
            stroke: () => {
                strokeCalls++;
            },
            setLineDash: () => { },
            clip: () => { },
            scale: () => { },
            fillRect: () => { },
            createRadialGradient: () => ({ addColorStop: () => { } }),
            shadowColor: '',
            shadowBlur: 0,
            fillStyle: '',
            strokeStyle: '',
            lineWidth: 1,
            lineCap: 'round',
            lineJoin: 'round',
            globalAlpha: 1,
        } as unknown as CanvasRenderingContext2D;

        expect(SPHERE_TOTEM_IDS).toHaveLength(12);
        for (const id of SPHERE_TOTEM_IDS) {
            drawSphereTotem(mockCtx, id, '#00ddff', 76, 1.5, 0.5);
        }
        expect(strokeCalls).toBeGreaterThanOrEqual(24);
    });
});
