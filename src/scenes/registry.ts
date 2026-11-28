import type { CameraRigOptions } from '../engine/CameraRig';
import type { SceneModule } from '../engine/types';

export interface PortedSceneEntry {
    id: string;
    camera: CameraRigOptions;
    load: () => Promise<SceneModule>;
}

export const SCENE_REGISTRY: Record<string, PortedSceneEntry> = {
    uncertainty: {
        id: 'uncertainty',
        camera: { yaw: 0.42, pitch: 0.34, distance: 32, minDistance: 10, maxDistance: 75, autoRotateSpeed: 0.05 },
        load: async () => {
            const { UncertaintyScene } = await import('./uncertainty/UncertaintyScene');
            return new UncertaintyScene();
        },
    },
    quantum: {
        id: 'quantum',
        camera: { yaw: 0.32, pitch: 0.28, distance: 36, minDistance: 10, maxDistance: 85, autoRotateSpeed: 0.05 },
        load: async () => {
            const { QuantumScene } = await import('./quantum/QuantumScene');
            return new QuantumScene();
        },
    },
    resonance: {
        id: 'resonance',
        camera: { yaw: 0.38, pitch: 0.42, distance: 34, minDistance: 10, maxDistance: 80, autoRotateSpeed: 0.05 },
        load: async () => {
            const { ResonanceScene } = await import('./resonance/ResonanceScene');
            return new ResonanceScene();
        },
    },
    wave_theory: {
        id: 'wave_theory',
        camera: { yaw: 0.28, pitch: 0.24, distance: 38, minDistance: 12, maxDistance: 95, autoRotateSpeed: 0.04 },
        load: async () => {
            const { WaveTheoryScene } = await import('./wave_theory/WaveTheoryScene');
            return new WaveTheoryScene();
        },
    },
    chaos: {
        id: 'chaos',
        camera: { yaw: 0.35, pitch: 0.24, distance: 46, minDistance: 12, maxDistance: 110, autoRotateSpeed: 0.06 },
        load: async () => {
            const { ChaosScene } = await import('./chaos/ChaosScene');
            return new ChaosScene();
        },
    },
    arrow: {
        id: 'arrow',
        camera: { yaw: 0.55, pitch: 0.32, distance: 12.5, minDistance: 5, maxDistance: 36, autoRotateSpeed: 0.05 },
        load: async () => {
            const { ArrowScene } = await import('./arrow/ArrowScene');
            return new ArrowScene();
        },
    },
    fabric: {
        id: 'fabric',
        camera: { yaw: 0.48, pitch: 0.3, distance: 26, minDistance: 8, maxDistance: 65, autoRotateSpeed: 0.04 },
        load: async () => {
            const { FabricScene } = await import('./fabric/FabricScene');
            return new FabricScene();
        },
    },
    blackhole: {
        id: 'blackhole',
        camera: { yaw: 0.25, pitch: 0.26, distance: 26, minDistance: 8, maxDistance: 55, autoRotateSpeed: 0.04 },
        load: async () => {
            const { BlackHoleScene } = await import('./blackhole/BlackHoleScene');
            return new BlackHoleScene();
        },
    },
    wormhole: {
        id: 'wormhole',
        camera: { yaw: 0.36, pitch: 0.32, distance: 32, minDistance: 10, maxDistance: 75, autoRotateSpeed: 0.05 },
        load: async () => {
            const { WormholeScene } = await import('./wormhole/WormholeScene');
            return new WormholeScene();
        },
    },
    spacetime: {
        id: 'spacetime',
        camera: { yaw: 0.44, pitch: 0.3, distance: 24, minDistance: 8, maxDistance: 60, autoRotateSpeed: 0.05 },
        load: async () => {
            const { SpacetimeScene } = await import('./spacetime/SpacetimeScene');
            return new SpacetimeScene();
        },
    },
    expansion: {
        id: 'expansion',
        camera: { yaw: 0.3, pitch: 0.25, distance: 34, minDistance: 10, maxDistance: 85, autoRotateSpeed: 0.04 },
        load: async () => {
            const { ExpansionScene } = await import('./expansion/ExpansionScene');
            return new ExpansionScene();
        },
    },
    cosmic: {
        id: 'cosmic',
        camera: { yaw: 0.4, pitch: 0.28, distance: 30, minDistance: 9, maxDistance: 75, autoRotateSpeed: 0.05 },
        load: async () => {
            const { CosmicScene } = await import('./cosmic/CosmicScene');
            return new CosmicScene();
        },
    },
};
