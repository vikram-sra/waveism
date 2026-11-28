import type * as THREE from 'three';
import type { ModeSpec, TelemetryItem } from '../ontology/types';

export interface SceneMountContext {
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    canvas: HTMLCanvasElement;
    wake: () => void;
}

export interface SceneModule {
    readonly id: string;
    mount(ctx: SceneMountContext): void;
    update(realDt: number, elapsed: number): void;
    isSettled(): boolean;
    onPointerTap?(ndc: THREE.Vector2, raycaster: THREE.Raycaster): void;
    onPointerHover?(ndc: THREE.Vector2, raycaster: THREE.Raycaster): void;
    getModes?(): ModeSpec[];
    getActiveModeId?(): string;
    setMode?(modeId: string): void;
    setParam?(value: number): void;
    setTimeScale?(scale: number): void;
    reset?(): void;
    getTelemetry?(): TelemetryItem[];
    dispose(): void;
}
