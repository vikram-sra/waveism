import * as THREE from 'three';

export const MIN_PITCH_RAD = (-85 * Math.PI) / 180;
export const MAX_PITCH_RAD = (85 * Math.PI) / 180;

export interface CameraRigOptions {
    yaw?: number;
    pitch?: number;
    distance?: number;
    minDistance?: number;
    maxDistance?: number;
    target?: THREE.Vector3;
    autoRotateSpeed?: number;
}

/**
 * Spherical world-space camera rig with clamped pitch and frame-rate-independent
 * exponential damping. Reports settled state so the master loop can sleep at 0%.
 */
export class CameraRig {
    private yaw: number;
    private targetYaw: number;
    private pitch: number;
    private targetPitch: number;
    private distance: number;
    private targetDistance: number;
    private minDistance: number;
    private maxDistance: number;
    private readonly lookAtTarget = new THREE.Vector3();
    private autoRotateSpeed: number;
    private defaultState: Required<Omit<CameraRigOptions, 'target'>> & { target: THREE.Vector3 };

    constructor(opts: CameraRigOptions = {}) {
        const yaw = opts.yaw ?? 0.35;
        const pitch = this.clampPitch(opts.pitch ?? 0.42);
        const distance = opts.distance ?? 24;
        const minDistance = opts.minDistance ?? 4;
        const maxDistance = opts.maxDistance ?? 120;
        const target = (opts.target ?? new THREE.Vector3(0, 0, 0)).clone();
        const autoRotateSpeed = opts.autoRotateSpeed ?? 0;

        this.yaw = this.targetYaw = yaw;
        this.pitch = this.targetPitch = pitch;
        this.distance = this.targetDistance = distance;
        this.minDistance = minDistance;
        this.maxDistance = maxDistance;
        this.lookAtTarget.copy(target);
        this.autoRotateSpeed = autoRotateSpeed;
        this.defaultState = { yaw, pitch, distance, minDistance, maxDistance, target: target.clone(), autoRotateSpeed };
    }

    configure(opts: CameraRigOptions, immediate = false): void {
        const yaw = opts.yaw ?? this.defaultState.yaw;
        const pitch = this.clampPitch(opts.pitch ?? this.defaultState.pitch);
        const distance = opts.distance ?? this.defaultState.distance;
        this.minDistance = opts.minDistance ?? 4;
        this.maxDistance = opts.maxDistance ?? 120;
        this.autoRotateSpeed = opts.autoRotateSpeed ?? 0;
        if (opts.target) this.lookAtTarget.copy(opts.target);

        this.targetYaw = yaw;
        this.targetPitch = pitch;
        this.targetDistance = Math.max(this.minDistance, Math.min(this.maxDistance, distance));

        if (immediate) {
            this.yaw = this.targetYaw;
            this.pitch = this.targetPitch;
            this.distance = this.targetDistance;
        }
        this.defaultState = {
            yaw: this.targetYaw,
            pitch: this.targetPitch,
            distance: this.targetDistance,
            minDistance: this.minDistance,
            maxDistance: this.maxDistance,
            target: this.lookAtTarget.clone(),
            autoRotateSpeed: this.autoRotateSpeed,
        };
    }

    orbitBy(dYaw: number, dPitch: number): void {
        this.targetYaw += dYaw;
        this.targetPitch = this.clampPitch(this.targetPitch + dPitch);
    }

    zoomByFactor(factor: number): void {
        this.targetDistance = Math.max(
            this.minDistance,
            Math.min(this.maxDistance, this.targetDistance * factor),
        );
    }

    reset(): void {
        this.targetYaw = this.defaultState.yaw;
        this.targetPitch = this.defaultState.pitch;
        this.targetDistance = this.defaultState.distance;
        this.lookAtTarget.copy(this.defaultState.target);
    }

    getYaw(): number {
        return this.yaw;
    }

    getPitch(): number {
        return this.pitch;
    }

    getDistance(): number {
        return this.distance;
    }

    update(dt: number, camera: THREE.PerspectiveCamera, allowAutoRotate: boolean): void {
        if (allowAutoRotate && this.autoRotateSpeed !== 0) {
            this.targetYaw += this.autoRotateSpeed * dt;
        }

        const alpha = 1 - Math.exp(-10 * Math.max(0, dt));
        this.yaw += (this.targetYaw - this.yaw) * alpha;
        this.pitch = this.clampPitch(this.pitch + (this.targetPitch - this.pitch) * alpha);
        this.distance += (this.targetDistance - this.distance) * alpha;

        const cosPitch = Math.cos(this.pitch);
        camera.position.set(
            this.lookAtTarget.x + this.distance * cosPitch * Math.sin(this.yaw),
            this.lookAtTarget.y + this.distance * Math.sin(this.pitch),
            this.lookAtTarget.z + this.distance * cosPitch * Math.cos(this.yaw),
        );
        camera.lookAt(this.lookAtTarget);
    }

    isSettled(): boolean {
        return (
            Math.abs(this.targetYaw - this.yaw) < 1e-4 &&
            Math.abs(this.targetPitch - this.pitch) < 1e-4 &&
            Math.abs(this.targetDistance - this.distance) < 1e-3
        );
    }

    private clampPitch(val: number): number {
        return Math.max(MIN_PITCH_RAD, Math.min(MAX_PITCH_RAD, val));
    }
}
