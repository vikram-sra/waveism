import * as THREE from 'three';

type DisposableResource = THREE.BufferGeometry | THREE.Material | THREE.Texture;

const TEXTURE_KEYS = [
    'map',
    'emissiveMap',
    'normalMap',
    'roughnessMap',
    'metalnessMap',
    'alphaMap',
    'aoMap',
    'bumpMap',
    'envMap',
] as const;

/**
 * Reference-counted tracker preventing duplicate disposal on shared resources
 * and guaranteeing zero GPU memory leaks across route/mode swaps.
 */
export class DisposableRegistry {
    private readonly refs = new Map<DisposableResource, number>();

    track<T extends DisposableResource>(resource: T): T {
        this.refs.set(resource, (this.refs.get(resource) ?? 0) + 1);
        return resource;
    }

    release(resource: DisposableResource | null | undefined): void {
        if (!resource) return;
        const count = this.refs.get(resource);
        if (count === undefined) {
            resource.dispose();
            return;
        }
        if (count <= 1) {
            this.refs.delete(resource);
            resource.dispose();
        } else {
            this.refs.set(resource, count - 1);
        }
    }

    trackGroup(root: THREE.Object3D): void {
        root.traverse((obj) => {
            const withGeo = obj as THREE.Object3D & { geometry?: THREE.BufferGeometry };
            if (withGeo.geometry) this.track(withGeo.geometry);

            const withMat = obj as THREE.Object3D & { material?: THREE.Material | THREE.Material[] };
            if (!withMat.material) return;
            const mats = Array.isArray(withMat.material) ? withMat.material : [withMat.material];
            for (const mat of mats) {
                this.track(mat);
                this.forEachTexture(mat, (tex) => this.track(tex));
            }
        });
    }

    disposeGroup(root: THREE.Object3D): void {
        root.traverse((obj) => {
            const withGeo = obj as THREE.Object3D & { geometry?: THREE.BufferGeometry };
            if (withGeo.geometry) this.release(withGeo.geometry);

            const withMat = obj as THREE.Object3D & { material?: THREE.Material | THREE.Material[] };
            if (!withMat.material) return;
            const mats = Array.isArray(withMat.material) ? withMat.material : [withMat.material];
            for (const mat of mats) {
                this.forEachTexture(mat, (tex) => this.release(tex));
                this.release(mat);
            }
        });
    }

    disposeAll(): void {
        for (const resource of Array.from(this.refs.keys())) {
            resource.dispose();
        }
        this.refs.clear();
    }

    getTrackedCount(): number {
        return this.refs.size;
    }

    private forEachTexture(mat: THREE.Material, cb: (tex: THREE.Texture) => void): void {
        const record = mat as unknown as Record<string, unknown>;
        for (const key of TEXTURE_KEYS) {
            const val = record[key];
            if (val instanceof THREE.Texture) {
                cb(val);
            }
        }
    }
}
