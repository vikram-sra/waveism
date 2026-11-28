/**
 * Pure TypeScript Float64Array dynamical systems kernels (zero DOM/Three.js deps).
 * Implements RK4 Lorenz & Double Pendulum, 4th-order Yoshida symplectic 3-Body,
 * and direct Float32Array Logistic Map generation.
 */

export class LorenzTwinSystem {
    readonly stateA = new Float64Array(3);
    readonly stateB = new Float64Array(3);
    readonly sigma = 10;
    readonly rho = 28;
    readonly beta = 8 / 3;
    time = 0;

    constructor(delta0 = 1e-4) {
        this.reset(delta0);
    }

    reset(delta0 = 1e-4): void {
        const d = Math.max(1e-8, Number.isFinite(delta0) ? delta0 : 1e-4);
        this.stateA[0] = 0.1;
        this.stateA[1] = 0.1;
        this.stateA[2] = 0.1;
        this.stateB[0] = 0.1 + d;
        this.stateB[1] = 0.1;
        this.stateB[2] = 0.1;
        this.time = 0;
    }

    private rk4One(s: Float64Array, h: number): void {
        const { sigma, rho, beta } = this;
        const x0 = s[0], y0 = s[1], z0 = s[2];

        const k1x = sigma * (y0 - x0);
        const k1y = x0 * (rho - z0) - y0;
        const k1z = x0 * y0 - beta * z0;

        const x1 = x0 + 0.5 * h * k1x, y1 = y0 + 0.5 * h * k1y, z1 = z0 + 0.5 * h * k1z;
        const k2x = sigma * (y1 - x1);
        const k2y = x1 * (rho - z1) - y1;
        const k2z = x1 * y1 - beta * z1;

        const x2 = x0 + 0.5 * h * k2x, y2 = y0 + 0.5 * h * k2y, z2 = z0 + 0.5 * h * k2z;
        const k3x = sigma * (y2 - x2);
        const k3y = x2 * (rho - z2) - y2;
        const k3z = x2 * y2 - beta * z2;

        const x3 = x0 + h * k3x, y3 = y0 + h * k3y, z3 = z0 + h * k3z;
        const k4x = sigma * (y3 - x3);
        const k4y = x3 * (rho - z3) - y3;
        const k4z = x3 * y3 - beta * z3;

        s[0] = x0 + (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
        s[1] = y0 + (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
        s[2] = z0 + (h / 6) * (k1z + 2 * k2z + 2 * k3z + k4z);
    }

    step(dt: number, substeps = 4): void {
        if (dt <= 0) return;
        const h = dt / substeps;
        for (let i = 0; i < substeps; i++) {
            this.rk4One(this.stateA, h);
            this.rk4One(this.stateB, h);
        }
        this.time += dt;
    }

    separation(): number {
        return Math.hypot(
            this.stateB[0] - this.stateA[0],
            this.stateB[1] - this.stateA[1],
            this.stateB[2] - this.stateA[2],
        );
    }
}

// 4th-order Yoshida symplectic constants
const CBRT2 = Math.cbrt(2);
const Y_W1 = 1 / (2 - CBRT2);
const Y_W0 = -CBRT2 / (2 - CBRT2);
const Y_C = [Y_W1 / 2, (Y_W0 + Y_W1) / 2, (Y_W0 + Y_W1) / 2, Y_W1 / 2];
const Y_D = [Y_W1, Y_W0, Y_W1];

/**
 * 3-Body Newtonian System integrated with a 4th-order Yoshida symplectic stepper.
 * Strictly zero-momentum and zero-COM centered across all mass settings.
 */
export class ThreeBodySystem {
    readonly pos = new Float64Array(9);
    readonly vel = new Float64Array(9);
    readonly acc = new Float64Array(9);
    readonly mass = new Float64Array(3);
    readonly G = 100.0;
    readonly epsSq = 0.25;
    private initialEnergy = 0;

    constructor(thirdMass = 3.5) {
        this.reset(thirdMass);
    }

    reset(thirdMass = 3.5): void {
        const m3 = Math.max(0.2, Math.min(12, Number.isFinite(thirdMass) ? thirdMass : 3.5));
        this.mass[0] = 10;
        this.mass[1] = 10;
        this.mass[2] = m3;

        // Raw initial coordinates & velocities
        this.pos.set([
            14, 0, 0,
            -14, 0, 0,
            0, 14, 2.5,
        ]);
        this.vel.set([
            0, 4.1, 0.3,
            0, -4.1, -0.3,
            -3.8, 0, 0.2,
        ]);

        // Subtract center-of-mass position and total momentum strictly
        let totalM = 0;
        let rx = 0, ry = 0, rz = 0;
        let px = 0, py = 0, pz = 0;
        for (let i = 0; i < 3; i++) {
            const m = this.mass[i];
            totalM += m;
            rx += m * this.pos[i * 3];
            ry += m * this.pos[i * 3 + 1];
            rz += m * this.pos[i * 3 + 2];
            px += m * this.vel[i * 3];
            py += m * this.vel[i * 3 + 1];
            pz += m * this.vel[i * 3 + 2];
        }
        const cx = rx / totalM, cy = ry / totalM, cz = rz / totalM;
        const vxCm = px / totalM, vyCm = py / totalM, vzCm = pz / totalM;
        for (let i = 0; i < 3; i++) {
            this.pos[i * 3] -= cx;
            this.pos[i * 3 + 1] -= cy;
            this.pos[i * 3 + 2] -= cz;
            this.vel[i * 3] -= vxCm;
            this.vel[i * 3 + 1] -= vyCm;
            this.vel[i * 3 + 2] -= vzCm;
        }

        this.initialEnergy = this.totalEnergy();
    }

    private computeAcc(): void {
        this.acc.fill(0);
        const { pos, acc, mass, G, epsSq } = this;
        for (let i = 0; i < 3; i++) {
            for (let j = i + 1; j < 3; j++) {
                const dx = pos[j * 3] - pos[i * 3];
                const dy = pos[j * 3 + 1] - pos[i * 3 + 1];
                const dz = pos[j * 3 + 2] - pos[i * 3 + 2];
                const r2 = dx * dx + dy * dy + dz * dz + epsSq;
                const invR3 = G / (r2 * Math.sqrt(r2));
                const mi = mass[i], mj = mass[j];
                acc[i * 3] += mj * invR3 * dx;
                acc[i * 3 + 1] += mj * invR3 * dy;
                acc[i * 3 + 2] += mj * invR3 * dz;
                acc[j * 3] -= mi * invR3 * dx;
                acc[j * 3 + 1] -= mi * invR3 * dy;
                acc[j * 3 + 2] -= mi * invR3 * dz;
            }
        }
    }

    step(dt: number, substeps = 6): void {
        if (dt <= 0) return;
        const h = dt / substeps;
        for (let s = 0; s < substeps; s++) {
            for (let k = 0; k < 3; k++) {
                const ch = Y_C[k] * h;
                for (let idx = 0; idx < 9; idx++) this.pos[idx] += this.vel[idx] * ch;
                this.computeAcc();
                const dh = Y_D[k] * h;
                for (let idx = 0; idx < 9; idx++) this.vel[idx] += this.acc[idx] * dh;
            }
            const c3h = Y_C[3] * h;
            for (let idx = 0; idx < 9; idx++) this.pos[idx] += this.vel[idx] * c3h;
        }
    }

    totalEnergy(): number {
        let ke = 0;
        let pe = 0;
        for (let i = 0; i < 3; i++) {
            const vx = this.vel[i * 3], vy = this.vel[i * 3 + 1], vz = this.vel[i * 3 + 2];
            ke += 0.5 * this.mass[i] * (vx * vx + vy * vy + vz * vz);
            for (let j = i + 1; j < 3; j++) {
                const dx = this.pos[j * 3] - this.pos[i * 3];
                const dy = this.pos[j * 3 + 1] - this.pos[i * 3 + 1];
                const dz = this.pos[j * 3 + 2] - this.pos[i * 3 + 2];
                pe -= (this.G * this.mass[i] * this.mass[j]) / Math.sqrt(dx * dx + dy * dy + dz * dz + this.epsSq);
            }
        }
        return ke + pe;
    }

    relativeEnergyError(): number {
        const e = this.totalEnergy();
        return Math.abs(e - this.initialEnergy) / Math.max(1e-9, Math.abs(this.initialEnergy));
    }

    totalMomentumNorm(): number {
        let px = 0, py = 0, pz = 0;
        for (let i = 0; i < 3; i++) {
            px += this.mass[i] * this.vel[i * 3];
            py += this.mass[i] * this.vel[i * 3 + 1];
            pz += this.mass[i] * this.vel[i * 3 + 2];
        }
        return Math.hypot(px, py, pz);
    }
}

/**
 * Exact Lagrangian Double Pendulum integrated via 4th-order Runge-Kutta.
 * Positive energy datum set at the stable hanging equilibrium (a1 = a2 = 0).
 */
export class DoublePendulumSystem {
    readonly g = 9.8;
    readonly m1 = 1;
    readonly m2 = 1;
    readonly l1 = 10;
    readonly l2 = 10;
    a1 = Math.PI / 2;
    a2 = Math.PI / 2;
    v1 = 0;
    v2 = 0;
    private initialEnergy = 0;

    constructor(offsetRad = 0.5) {
        this.reset(offsetRad);
    }

    reset(offsetRad = 0.5): void {
        const off = Number.isFinite(offsetRad) ? offsetRad : 0.5;
        this.a1 = Math.PI / 2;
        this.a2 = Math.PI / 2 + off;
        this.v1 = 0;
        this.v2 = 0;
        this.initialEnergy = this.totalEnergy();
    }

    private derivs(a1: number, a2: number, v1: number, v2: number): [number, number, number, number] {
        const { g, m1, m2, l1, l2 } = this;
        const delta = a1 - a2;
        const denom = 2 * m1 + m2 - m2 * Math.cos(2 * delta);
        const dv1 =
            (-g * (2 * m1 + m2) * Math.sin(a1) -
                m2 * g * Math.sin(a1 - 2 * a2) -
                2 * Math.sin(delta) * m2 * (v2 * v2 * l2 + v1 * v1 * l1 * Math.cos(delta))) /
            (l1 * denom);
        const dv2 =
            (2 *
                Math.sin(delta) *
                (v1 * v1 * l1 * (m1 + m2) +
                    g * (m1 + m2) * Math.cos(a1) +
                    v2 * v2 * l2 * m2 * Math.cos(delta))) /
            (l2 * denom);
        return [v1, v2, dv1, dv2];
    }

    step(dt: number, substeps = 4): void {
        if (dt <= 0) return;
        const h = dt / substeps;
        for (let s = 0; s < substeps; s++) {
            const [k1a1, k1a2, k1v1, k1v2] = this.derivs(this.a1, this.a2, this.v1, this.v2);
            const [k2a1, k2a2, k2v1, k2v2] = this.derivs(
                this.a1 + 0.5 * h * k1a1,
                this.a2 + 0.5 * h * k1a2,
                this.v1 + 0.5 * h * k1v1,
                this.v2 + 0.5 * h * k1v2,
            );
            const [k3a1, k3a2, k3v1, k3v2] = this.derivs(
                this.a1 + 0.5 * h * k2a1,
                this.a2 + 0.5 * h * k2a2,
                this.v1 + 0.5 * h * k2v1,
                this.v2 + 0.5 * h * k2v2,
            );
            const [k4a1, k4a2, k4v1, k4v2] = this.derivs(
                this.a1 + h * k3a1,
                this.a2 + h * k3a2,
                this.v1 + h * k3v1,
                this.v2 + h * k3v2,
            );

            this.a1 += (h / 6) * (k1a1 + 2 * k2a1 + 2 * k3a1 + k4a1);
            this.a2 += (h / 6) * (k1a2 + 2 * k2a2 + 2 * k3a2 + k4a2);
            this.v1 += (h / 6) * (k1v1 + 2 * k2v1 + 2 * k3v1 + k4v1);
            this.v2 += (h / 6) * (k1v2 + 2 * k2v2 + 2 * k3v2 + k4v2);
        }
    }

    positions(): { x1: number; y1: number; x2: number; y2: number; a1: number; a2: number } {
        const x1 = this.l1 * Math.sin(this.a1);
        const y1 = -this.l1 * Math.cos(this.a1);
        const x2 = x1 + this.l2 * Math.sin(this.a2);
        const y2 = y1 - this.l2 * Math.cos(this.a2);
        return { x1, y1, x2, y2, a1: this.a1, a2: this.a2 };
    }

    totalEnergy(): number {
        const { m1, m2, l1, l2, g, a1, a2, v1, v2 } = this;
        const ke =
            0.5 * m1 * l1 * l1 * v1 * v1 +
            0.5 * m2 * (l1 * l1 * v1 * v1 + l2 * l2 * v2 * v2 + 2 * l1 * l2 * v1 * v2 * Math.cos(a1 - a2));
        const peDatum = (m1 * l1 + m2 * (l1 + l2)) * g;
        const pe = -m1 * g * l1 * Math.cos(a1) - m2 * g * (l1 * Math.cos(a1) + l2 * Math.cos(a2)) + peDatum;
        return ke + pe;
    }

    relativeEnergyError(): number {
        return Math.abs(this.totalEnergy() - this.initialEnergy) / Math.max(1e-9, Math.abs(this.initialEnergy));
    }
}

export function generateLogisticCloud(
    rMin = 2.8,
    rMax = 4.0,
    rStep = 0.002,
): { positions: Float32Array; colors: Float32Array; count: number } {
    const rSteps = Math.floor((rMax - rMin) / rStep) + 1;
    const samplesPerR = 60;
    const total = rSteps * samplesPerR;
    const positions = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);

    let write = 0;
    for (let s = 0; s < rSteps; s++) {
        const r = rMin + s * rStep;
        if (r >= rMax) break;
        let x = 0.5;
        for (let i = 0; i < 150; i++) x = r * x * (1 - x);
        const t = (r - rMin) / (rMax - rMin);
        for (let i = 0; i < samplesPerR; i++) {
            x = r * x * (1 - x);
            const idx = write * 3;
            positions[idx] = (r - 3.35) * 24;
            positions[idx + 1] = (x - 0.5) * 28;
            // Deterministic micro-depth jitter from orbit parity
            positions[idx + 2] = (((write * 2654435761) >>> 0) / 4294967296 - 0.5) * 1.4;

            colors[idx] = 0.45 + 0.55 * t;
            colors[idx + 1] = 0.25 + 0.55 * (1 - Math.abs(t - 0.5) * 2);
            colors[idx + 2] = 0.95 - 0.35 * t;
            write++;
        }
    }

    return {
        positions: positions.subarray(0, write * 3),
        colors: colors.subarray(0, write * 3),
        count: write,
    };
}
