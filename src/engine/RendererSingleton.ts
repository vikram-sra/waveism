import * as THREE from 'three';
import { AdaptiveDprController } from './AdaptiveDpr';
import { CameraRig, type CameraRigOptions } from './CameraRig';
import { PointerController } from './PointerController';
import { Starfield3D } from './Starfield3D';
import type { SceneModule } from './types';

/**
 * Single persistent WebGL2 renderer shared across all SPA routes.
 * Enforces ACES Filmic tone mapping, sRGB output, full native DPR at rest,
 * 0% CPU/GPU idle sleep when paused & settled, and clean SceneModule disposal.
 */
export class RendererSingleton {
    readonly renderer: THREE.WebGLRenderer;
    readonly scene: THREE.Scene;
    readonly camera: THREE.PerspectiveCamera;
    readonly cameraRig: CameraRig;
    readonly pointer: PointerController;
    private readonly starfield: Starfield3D;
    private readonly raycaster = new THREE.Raycaster();

    private currentScene: SceneModule | null = null;
    private rafId = 0;
    private lastNow: number | null = null;
    private elapsed = 0;
    private paused: boolean;
    private dirtyFrames = 2;
    private currentDpr = 1;
    // Phones: cap at 2× (a 3× backbuffer costs 2.25× the pixels for detail nobody can see at arm's length)
    private readonly adaptiveDpr = new AdaptiveDprController(1, {
        maxDpr: typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches !== true ? 2 : 2.5,
    });
    private readonly pauseListeners = new Set<(paused: boolean) => void>();

    constructor(readonly canvas: HTMLCanvasElement) {
        const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        this.paused = reducedMotion;

        this.renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
        });
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.1;
        this.renderer.setClearColor(0x03060c, 1);

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x03060c);

        this.camera = new THREE.PerspectiveCamera(54, 1, 0.1, 2000);
        this.cameraRig = new CameraRig({ yaw: 0.35, pitch: 0.44, distance: 26 });

        this.starfield = new Starfield3D();
        this.scene.add(this.starfield.points);

        this.pointer = new PointerController(canvas, this.cameraRig, {
            onInteract: () => this.wake(),
            onTap: (ndc) => {
                this.currentScene?.onPointerTap?.(ndc, this.raycaster);
                this.wake();
            },
            onHover: (ndc) => {
                this.currentScene?.onPointerHover?.(ndc, this.raycaster);
                this.wake();
            },
            onTogglePause: () => this.togglePaused(),
        });

        this.resize();
        window.addEventListener('resize', this.onResize);
        document.addEventListener('visibilitychange', this.onVisibilityChange);
        canvas.addEventListener('webglcontextlost', this.onContextLost);
        canvas.addEventListener('webglcontextrestored', this.onContextRestored);

        this.wake();
    }

    mountScene(next: SceneModule, cameraOpts?: CameraRigOptions): void {
        if (this.currentScene) {
            this.currentScene.dispose();
            this.currentScene = null;
        }
        if (cameraOpts) {
            this.cameraRig.configure(cameraOpts, true);
            // Pose the camera now, not on the next frame: UI mounted in the same tick (the home atlas)
            // projects through this camera, and a paused or throttled renderer may not tick soon
            this.cameraRig.update(0, this.camera, false);
            this.camera.updateMatrixWorld();
        }
        this.currentScene = next;
        next.mount({
            scene: this.scene,
            camera: this.camera,
            canvas: this.canvas,
            wake: () => this.wake(),
        });
        this.wake();
    }

    isPaused(): boolean {
        return this.paused;
    }

    setPaused(next: boolean): void {
        this.paused = next;
        this.pauseListeners.forEach((cb) => cb(this.paused));
        this.wake();
    }

    togglePaused(): void {
        this.setPaused(!this.paused);
    }

    subscribePaused(cb: (paused: boolean) => void): () => void {
        this.pauseListeners.add(cb);
        return () => this.pauseListeners.delete(cb);
    }

    wake(): void {
        this.dirtyFrames = Math.max(this.dirtyFrames, 2);
        if (!document.hidden && this.rafId === 0) {
            this.lastNow = null;
            this.rafId = requestAnimationFrame(this.tick);
        }
    }

    private resize(): void {
        const width = Math.max(1, this.canvas.clientWidth || window.innerWidth);
        const height = Math.max(1, this.canvas.clientHeight || window.innerHeight);
        this.lastSize = `${width}x${height}@${window.devicePixelRatio}`;
        this.currentDpr = this.adaptiveDpr.setNativeDpr(window.devicePixelRatio || 1);
        this.renderer.setPixelRatio(this.currentDpr);
        this.renderer.setSize(width, height, false);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.wake();
    }

    /**
     * Phones fire resize as the browser bars slide in and out; each backbuffer reallocation is a
     * hitch, so coalesce bursts and skip no-op resizes.
     */
    private resizeTimer = 0;
    private lastSize = '';
    private readonly onResize = (): void => {
        window.clearTimeout(this.resizeTimer);
        this.resizeTimer = window.setTimeout(() => {
            const key = `${Math.max(1, this.canvas.clientWidth || window.innerWidth)}x${Math.max(1, this.canvas.clientHeight || window.innerHeight)}@${window.devicePixelRatio}`;
            if (key === this.lastSize) return;
            this.lastSize = key;
            this.resize();
        }, 120);
    };

    private readonly onVisibilityChange = (): void => {
        if (document.hidden) {
            if (this.rafId !== 0) {
                cancelAnimationFrame(this.rafId);
                this.rafId = 0;
            }
            this.lastNow = null;
        } else {
            this.wake();
        }
    };

    private readonly onContextLost = (e: Event): void => {
        e.preventDefault();
        if (this.rafId !== 0) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
    };

    private readonly onContextRestored = (): void => {
        this.resize();
        this.wake();
    };

    private readonly tick = (now: number): void => {
        if (document.hidden) {
            this.rafId = 0;
            this.lastNow = null;
            return;
        }

        const frameDeltaMs = this.lastNow === null ? 16.67 : now - this.lastNow;
        const realDt = this.lastNow === null ? 1 / 60 : Math.min(0.05, Math.max(0, frameDeltaMs * 0.001));
        this.lastNow = now;

        if (!this.paused) {
            const nextDpr = this.adaptiveDpr.recordFrame(frameDeltaMs);
            if (Math.abs(nextDpr - this.currentDpr) >= 0.1) {
                this.currentDpr = nextDpr;
                this.renderer.setPixelRatio(nextDpr);
            }
        }

        const simDt = this.paused ? 0 : realDt;
        this.elapsed += simDt;

        this.cameraRig.update(realDt, this.camera, !this.paused);
        this.starfield.update(this.elapsed, this.currentDpr);
        this.currentScene?.update(simDt, this.elapsed);

        this.renderer.render(this.scene, this.camera);

        if (this.dirtyFrames > 0) this.dirtyFrames--;
        const canSleep =
            this.paused &&
            this.dirtyFrames === 0 &&
            this.cameraRig.isSettled() &&
            (this.currentScene?.isSettled() ?? true);

        if (canSleep) {
            this.rafId = 0;
            this.lastNow = null;
            return;
        }

        this.rafId = requestAnimationFrame(this.tick);
    };

    dispose(): void {
        window.clearTimeout(this.resizeTimer);
        if (this.rafId !== 0) cancelAnimationFrame(this.rafId);
        this.currentScene?.dispose();
        this.starfield.dispose();
        this.pointer.dispose();
        this.renderer.dispose();
        window.removeEventListener('resize', this.onResize);
        document.removeEventListener('visibilitychange', this.onVisibilityChange);
        this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
        this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    }
}
