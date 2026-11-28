import * as THREE from 'three';
import type { CameraRig } from './CameraRig';

interface TrackedPointer {
    x: number;
    y: number;
    startX: number;
    startY: number;
    travel: number;
}

export interface PointerControllerCallbacks {
    onInteract: () => void;
    onTap?: (ndc: THREE.Vector2) => void;
    onHover?: (ndc: THREE.Vector2) => void;
    onTogglePause?: () => void;
}

/**
 * Unified PointerEvent state machine handling mouse, touch, trackpad pinch,
 * tap picking (<6px travel), and keyboard navigation without jump artifacts.
 */
export class PointerController {
    private readonly pointers = new Map<number, TrackedPointer>();
    private lastPinchDist = 0;
    private readonly ndc = new THREE.Vector2();
    private readonly cleanupFns: Array<() => void> = [];

    constructor(
        private readonly canvas: HTMLCanvasElement,
        private readonly rig: CameraRig,
        private readonly callbacks: PointerControllerCallbacks,
    ) {
        this.bindEvents();
    }

    private updateNdc(clientX: number, clientY: number): THREE.Vector2 {
        const rect = this.canvas.getBoundingClientRect();
        this.ndc.set(
            ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
            -(((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1),
        );
        return this.ndc;
    }

    private computePinchDist(): number {
        const pts = Array.from(this.pointers.values());
        if (pts.length < 2) return 0;
        return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }

    private bindEvents(): void {
        const onPointerDown = (e: PointerEvent) => {
            if (e.button > 1) return;
            this.canvas.setPointerCapture(e.pointerId);
            this.pointers.set(e.pointerId, {
                x: e.clientX,
                y: e.clientY,
                startX: e.clientX,
                startY: e.clientY,
                travel: 0,
            });
            if (this.pointers.size === 2) {
                this.lastPinchDist = this.computePinchDist();
            }
            this.callbacks.onInteract();
        };

        const onPointerMove = (e: PointerEvent) => {
            const p = this.pointers.get(e.pointerId);
            if (!p) {
                if (this.callbacks.onHover && e.pointerType === 'mouse') {
                    this.callbacks.onHover(this.updateNdc(e.clientX, e.clientY));
                }
                return;
            }

            const dx = e.clientX - p.x;
            const dy = e.clientY - p.y;
            p.travel += Math.hypot(dx, dy);
            p.x = e.clientX;
            p.y = e.clientY;

            if (this.pointers.size === 1) {
                this.rig.orbitBy(-dx * 0.0055, dy * 0.0055);
                if (this.callbacks.onHover) {
                    this.callbacks.onHover(this.updateNdc(e.clientX, e.clientY));
                }
            } else if (this.pointers.size >= 2) {
                const dist = this.computePinchDist();
                if (this.lastPinchDist > 1 && dist > 1) {
                    const ratio = this.lastPinchDist / dist;
                    this.rig.zoomByFactor(ratio);
                }
                this.lastPinchDist = dist;
            }
            this.callbacks.onInteract();
        };

        const onPointerUpOrCancel = (e: PointerEvent) => {
            const p = this.pointers.get(e.pointerId);
            this.pointers.delete(e.pointerId);
            if (this.canvas.hasPointerCapture(e.pointerId)) {
                this.canvas.releasePointerCapture(e.pointerId);
            }

            // Re-anchor remaining single pointer so 2->1 pinch release never jumps
            if (this.pointers.size === 1) {
                const remaining = Array.from(this.pointers.values())[0];
                remaining.startX = remaining.x;
                remaining.startY = remaining.y;
                this.lastPinchDist = 0;
            }

            if (e.type === 'pointerup' && p && p.travel < 6 && this.pointers.size === 0 && this.callbacks.onTap) {
                this.callbacks.onTap(this.updateNdc(e.clientX, e.clientY));
            }
            this.callbacks.onInteract();
        };

        const onWheel = (e: WheelEvent) => {
            // Allow browser zoom if user intentionally holds ctrl outside, or zoom camera smoothly on canvas
            e.preventDefault();
            const factor = Math.exp(e.deltaY * 0.0012);
            this.rig.zoomByFactor(factor);
            this.callbacks.onInteract();
        };

        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
                return;
            }
            switch (e.key) {
                case 'ArrowLeft':
                    this.rig.orbitBy(0.08, 0);
                    this.callbacks.onInteract();
                    break;
                case 'ArrowRight':
                    this.rig.orbitBy(-0.08, 0);
                    this.callbacks.onInteract();
                    break;
                case 'ArrowUp':
                    this.rig.orbitBy(0, -0.06);
                    this.callbacks.onInteract();
                    break;
                case 'ArrowDown':
                    this.rig.orbitBy(0, 0.06);
                    this.callbacks.onInteract();
                    break;
                case '+':
                case '=':
                    this.rig.zoomByFactor(0.88);
                    this.callbacks.onInteract();
                    break;
                case '-':
                case '_':
                    this.rig.zoomByFactor(1.14);
                    this.callbacks.onInteract();
                    break;
                case 'r':
                case 'R':
                    this.rig.reset();
                    this.callbacks.onInteract();
                    break;
                case ' ':
                    if (!target || target === document.body || target === this.canvas) {
                        e.preventDefault();
                        this.callbacks.onTogglePause?.();
                        this.callbacks.onInteract();
                    }
                    break;
            }
        };

        this.canvas.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUpOrCancel);
        window.addEventListener('pointercancel', onPointerUpOrCancel);
        this.canvas.addEventListener('wheel', onWheel, { passive: false });
        window.addEventListener('keydown', onKeyDown);

        this.cleanupFns.push(
            () => this.canvas.removeEventListener('pointerdown', onPointerDown),
            () => window.removeEventListener('pointermove', onPointerMove),
            () => window.removeEventListener('pointerup', onPointerUpOrCancel),
            () => window.removeEventListener('pointercancel', onPointerUpOrCancel),
            () => this.canvas.removeEventListener('wheel', onWheel),
            () => window.removeEventListener('keydown', onKeyDown),
        );
    }

    dispose(): void {
        for (const fn of this.cleanupFns) fn();
        this.cleanupFns.length = 0;
        this.pointers.clear();
    }
}
