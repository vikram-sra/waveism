/**
 * Pure TypeScript Thermodynamics & Statistical Mechanics Kernels (zero DOM/Three.js deps).
 */

export class SpecularGasSystem {
    readonly count: number;
    readonly halfBox = 3.0;
    readonly pos: Float64Array;
    readonly vel: Float64Array;

    constructor(count = 3000) {
        this.count = count;
        this.pos = new Float64Array(count * 3);
        this.vel = new Float64Array(count * 3);
        this.reset();
    }

    reset(): void {
        let seed = 133791;
        const rand = () => {
            seed = (seed + 0x6d2b79f5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };

        for (let i = 0; i < this.count; i++) {
            const idx = i * 3;
            this.pos[idx] = (rand() - 0.5) * 0.16;
            this.pos[idx + 1] = (rand() - 0.5) * 0.16;
            this.pos[idx + 2] = (rand() - 0.5) * 0.16;

            const u = rand() * 2 - 1;
            const theta = rand() * Math.PI * 2;
            const s = Math.sqrt(Math.max(0, 1 - u * u));
            const speed = 0.6 + rand() * 0.8;
            this.vel[idx] = speed * s * Math.cos(theta);
            this.vel[idx + 1] = speed * u;
            this.vel[idx + 2] = speed * s * Math.sin(theta);
        }
    }

    reverseVelocities(): void {
        for (let i = 0; i < this.vel.length; i++) {
            this.vel[i] = -this.vel[i];
        }
    }

    step(dt: number): void {
        if (dt <= 0) return;
        const L = this.halfBox;
        const twoL = 2 * L;
        const { pos, vel } = this;

        for (let i = 0; i < pos.length; i++) {
            let p = pos[i] + vel[i] * dt;
            let v = vel[i];
            // Exact specular reflection preserving microscopic reversibility
            while (p > L || p < -L) {
                if (p > L) {
                    p = twoL - p;
                    v = -v;
                } else if (p < -L) {
                    p = -twoL - p;
                    v = -v;
                }
            }
            pos[i] = p;
            vel[i] = v;
        }
    }

    /** Coarse-grained 6x6x6 spatial Shannon entropy S/k_B = -sum p_i ln p_i. */
    gridEntropy(): number {
        const bins = new Int32Array(216);
        const L = this.halfBox;
        const { pos, count } = this;
        for (let i = 0; i < count; i++) {
            const bx = Math.max(0, Math.min(5, Math.floor(((pos[i * 3] + L) / (2 * L)) * 6)));
            const by = Math.max(0, Math.min(5, Math.floor(((pos[i * 3 + 1] + L) / (2 * L)) * 6)));
            const bz = Math.max(0, Math.min(5, Math.floor(((pos[i * 3 + 2] + L) / (2 * L)) * 6)));
            bins[bx * 36 + by * 6 + bz]++;
        }
        let s = 0;
        for (let i = 0; i < 216; i++) {
            if (bins[i] > 0) {
                const p = bins[i] / count;
                s -= p * Math.log(p);
            }
        }
        return s;
    }
}

/**
 * Maxwell's Demon simulation with an explicit finite memory register (16 bits).
 * When the register saturates, the Demon must erase its memory, dissipating
 * Landauer entropy ΔS_erase >= k_B ln 2 per bit.
 */
export class MaxwellDemonSystem {
    readonly count: number;
    readonly halfBox = 2.0;
    readonly memoryCapacity = 16;
    readonly pos: Float64Array;
    readonly vel: Float64Array;
    readonly isHot: Uint8Array;

    bitsStored = 0;
    bitsErased = 0;
    doorOpenTimer = 0;
    erasureFlashTimer = 0;

    constructor(count = 100) {
        this.count = count;
        this.pos = new Float64Array(count * 3);
        this.vel = new Float64Array(count * 3);
        this.isHot = new Uint8Array(count);
        this.reset();
    }

    reset(): void {
        let seed = 982451;
        const rand = () => {
            seed = (seed + 0x6d2b79f5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };

        for (let i = 0; i < this.count; i++) {
            this.isHot[i] = i % 2 === 0 ? 1 : 0;
            this.pos[i * 3] = (rand() - 0.5) * 3.6;
            this.pos[i * 3 + 1] = (rand() - 0.5) * 3.6;
            this.pos[i * 3 + 2] = (rand() - 0.5) * 3.6;

            const u = rand() * 2 - 1;
            const theta = rand() * Math.PI * 2;
            const s = Math.sqrt(Math.max(0, 1 - u * u));
            const speed = this.isHot[i] ? 2.2 : 0.75;
            this.vel[i * 3] = speed * s * Math.cos(theta);
            this.vel[i * 3 + 1] = speed * u;
            this.vel[i * 3 + 2] = speed * s * Math.sin(theta);
        }
        this.bitsStored = 0;
        this.bitsErased = 0;
        this.doorOpenTimer = 0;
        this.erasureFlashTimer = 0;
    }

    step(dt: number, efficiency = 0.8): void {
        if (dt <= 0) return;
        this.doorOpenTimer = Math.max(0, this.doorOpenTimer - dt);
        this.erasureFlashTimer = Math.max(0, this.erasureFlashTimer - dt);

        const L = this.halfBox - 0.06;
        const eff = Math.max(0, Math.min(1, efficiency));

        for (let i = 0; i < this.count; i++) {
            const idx = i * 3;
            const prevX = this.pos[idx];
            const nextX = prevX + this.vel[idx] * dt;
            let nextY = this.pos[idx + 1] + this.vel[idx + 1] * dt;
            let nextZ = this.pos[idx + 2] + this.vel[idx + 2] * dt;

            // Outer walls specular bounce
            if (nextY > L) { nextY = 2 * L - nextY; this.vel[idx + 1] *= -1; }
            else if (nextY < -L) { nextY = -2 * L - nextY; this.vel[idx + 1] *= -1; }

            if (nextZ > L) { nextZ = 2 * L - nextZ; this.vel[idx + 2] *= -1; }
            else if (nextZ < -L) { nextZ = -2 * L - nextZ; this.vel[idx + 2] *= -1; }

            let finalX = nextX;
            if (nextX > L) {
                finalX = 2 * L - nextX;
                this.vel[idx] *= -1;
            } else if (nextX < -L) {
                finalX = -2 * L - nextX;
                this.vel[idx] *= -1;
            } else if ((prevX < 0 && nextX >= 0) || (prevX > 0 && nextX <= 0)) {
                const inGate = Math.abs(nextY) < 0.55 && Math.abs(nextZ) < 0.55;
                // Hot -> right (+x), Cold -> left (-x)
                const wantsPass = this.isHot[i] === 1 ? prevX < 0 : prevX > 0;
                const deterministicGate = ((i + this.bitsStored) % 100) / 100 < eff;

                if (inGate && wantsPass && deterministicGate) {
                    this.doorOpenTimer = 0.14;
                    this.bitsStored++;
                    if (this.bitsStored >= this.memoryCapacity) {
                        this.bitsErased += this.bitsStored;
                        this.bitsStored = 0;
                        this.erasureFlashTimer = 0.35;
                    }
                } else {
                    finalX = -nextX;
                    this.vel[idx] *= -1;
                }
            }

            this.pos[idx] = finalX;
            this.pos[idx + 1] = nextY;
            this.pos[idx + 2] = nextZ;
        }
    }

    /** Total Landauer entropy dissipated (in units of Boltzmann constant k_B). */
    landauerEntropyKb(): number {
        return this.bitsErased * Math.LN2;
    }
}
