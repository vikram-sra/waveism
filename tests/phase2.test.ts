import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CameraRig, MAX_PITCH_RAD, MIN_PITCH_RAD } from '../src/engine/CameraRig';
import { DisposableRegistry } from '../src/engine/DisposableRegistry';
import { EPISTEMIC_META, MODULE_CATALOG, getEquationMathML } from '../src/ontology/catalog';

describe('DisposableRegistry', () => {
    it('tracks and releases all geometries, materials, and textures across 50 mount/dispose cycles', () => {
        const registry = new DisposableRegistry();

        for (let i = 0; i < 50; i++) {
            const group = new THREE.Group();
            const sharedGeo = new THREE.BoxGeometry(1, 1, 1);
            const sharedTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
            const matA = new THREE.MeshStandardMaterial({ map: sharedTex });
            const matB = new THREE.MeshStandardMaterial({ emissiveMap: sharedTex });

            group.add(new THREE.Mesh(sharedGeo, matA));
            group.add(new THREE.Mesh(sharedGeo, matB));

            registry.trackGroup(group);
            expect(registry.getTrackedCount()).toBe(4);

            registry.disposeGroup(group);
            expect(registry.getTrackedCount()).toBe(0);
        }
    });
});

describe('Canonical Module Catalog & Build-Time MathML', () => {
    it('contains all 12 physics modules with valid epistemic tiers, symbols, and compiled MathML', () => {
        expect(MODULE_CATALOG).toHaveLength(12);

        const homeMath = getEquationMathML('home');
        expect(homeMath).toContain('<math');

        const seenIds = new Set<string>();
        for (const mod of MODULE_CATALOG) {
            expect(seenIds.has(mod.id)).toBe(false);
            seenIds.add(mod.id);
            expect(EPISTEMIC_META[mod.epistemicTier]).toBeDefined();
            expect(mod.symbols.length).toBeGreaterThan(0);

            const mathml = getEquationMathML(mod.id);
            expect(mathml).toContain('<math');
            expect(mathml).toContain('</math>');
        }
    });
});

describe('CameraRig', () => {
    it('clamps pitch strictly within [-85°, +85°] and settles cleanly', () => {
        const rig = new CameraRig({ yaw: 0, pitch: 0, distance: 20 });
        const camera = new THREE.PerspectiveCamera(54, 1.6, 0.1, 1000);

        rig.orbitBy(0, 10);
        rig.update(2.0, camera, false);
        expect(rig.getPitch()).toBeLessThanOrEqual(MAX_PITCH_RAD + 1e-6);

        rig.orbitBy(0, -20);
        rig.update(2.0, camera, false);
        expect(rig.getPitch()).toBeGreaterThanOrEqual(MIN_PITCH_RAD - 1e-6);

        for (let i = 0; i < 120; i++) {
            rig.update(1 / 60, camera, false);
        }
        expect(rig.isSettled()).toBe(true);
    });
});
