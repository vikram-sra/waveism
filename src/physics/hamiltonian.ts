/**
 * Pure TypeScript Velocity-Verlet Hamiltonian Ontology DAG (contiguous layers 0..5).
 * Separates conservative mechanical energy conservation from optional Rayleigh damping.
 */

export interface OntologyNodeSpec {
    id: string;
    label: string;
    layer: number; // Contiguous 0..5
    color: string;
    radius: number;
}

export interface OntologyEdgeSpec {
    source: string;
    target: string;
    restLength: number;
    flow: number;
}

export const ONTOLOGY_NODES: OntologyNodeSpec[] = [
    { id: 'SPACETIME', label: 'Spacetime', layer: 0, color: '#f8fafc', radius: 1.3 },
    { id: 'QUANTUM_VACUUM', label: 'Vacuum', layer: 0, color: '#22d3ee', radius: 1.1 },
    { id: 'QUANTUM_FIELD', label: 'QFT', layer: 1, color: '#e879f9', radius: 1.0 },
    { id: 'CLASSICAL_FIELD', label: 'Classical', layer: 1, color: '#4ade80', radius: 0.9 },
    { id: 'CAUSALITY', label: 'Causality', layer: 1, color: '#facc15', radius: 0.95 },
    { id: 'ENTROPY', label: 'Entropy', layer: 2, color: '#fb923c', radius: 0.9 },
    { id: 'TIME_EMERGENCE', label: 'Time Arrow', layer: 2, color: '#f43f5e', radius: 1.05 },
    { id: 'DECOHERENCE', label: 'Decoherence', layer: 2, color: '#c084fc', radius: 0.85 },
    { id: 'NEURAL_DYNAMICS', label: 'Neural', layer: 3, color: '#38bdf8', radius: 0.9 },
    { id: 'CIRCADIAN', label: 'Circadian', layer: 3, color: '#34d399', radius: 0.75 },
    { id: 'BAYESIAN_BRAIN', label: 'Inference', layer: 4, color: '#f472b6', radius: 0.95 },
    { id: 'PERCEPTION', label: 'Perception', layer: 4, color: '#818cf8', radius: 0.95 },
    { id: 'CONSCIOUSNESS', label: 'Consciousness', layer: 4, color: '#d946ef', radius: 0.9 },
    { id: 'SOCIAL_NETWORK', label: 'Social', layer: 5, color: '#fbbf24', radius: 0.85 },
    { id: 'MEMETICS', label: 'Memetics', layer: 5, color: '#fb7185', radius: 0.8 },
];

export const ONTOLOGY_EDGES: OntologyEdgeSpec[] = [
    { source: 'SPACETIME', target: 'QUANTUM_FIELD', restLength: 7.5, flow: 0.2 },
    { source: 'SPACETIME', target: 'CAUSALITY', restLength: 7.0, flow: 0.2 },
    { source: 'QUANTUM_VACUUM', target: 'QUANTUM_FIELD', restLength: 6.5, flow: 0.4 },
    { source: 'QUANTUM_FIELD', target: 'CLASSICAL_FIELD', restLength: 6.0, flow: 0.8 },
    { source: 'CAUSALITY', target: 'CLASSICAL_FIELD', restLength: 6.2, flow: 0.3 },
    { source: 'QUANTUM_FIELD', target: 'DECOHERENCE', restLength: 7.2, flow: 0.9 },
    { source: 'CLASSICAL_FIELD', target: 'ENTROPY', restLength: 6.8, flow: 0.7 },
    { source: 'ENTROPY', target: 'TIME_EMERGENCE', restLength: 5.5, flow: 1.0 },
    { source: 'DECOHERENCE', target: 'TIME_EMERGENCE', restLength: 5.8, flow: 0.8 },
    { source: 'TIME_EMERGENCE', target: 'NEURAL_DYNAMICS', restLength: 7.5, flow: 0.6 },
    { source: 'TIME_EMERGENCE', target: 'CIRCADIAN', restLength: 7.2, flow: 0.5 },
    { source: 'ENTROPY', target: 'NEURAL_DYNAMICS', restLength: 7.8, flow: 0.4 },
    { source: 'NEURAL_DYNAMICS', target: 'BAYESIAN_BRAIN', restLength: 6.4, flow: 1.0 },
    { source: 'NEURAL_DYNAMICS', target: 'CONSCIOUSNESS', restLength: 6.2, flow: 0.9 },
    { source: 'BAYESIAN_BRAIN', target: 'PERCEPTION', restLength: 5.8, flow: 1.0 },
    { source: 'CIRCADIAN', target: 'CONSCIOUSNESS', restLength: 7.0, flow: 0.3 },
    { source: 'PERCEPTION', target: 'SOCIAL_NETWORK', restLength: 7.2, flow: 0.8 },
    { source: 'CONSCIOUSNESS', target: 'SOCIAL_NETWORK', restLength: 7.0, flow: 0.7 },
    { source: 'BAYESIAN_BRAIN', target: 'MEMETICS', restLength: 7.6, flow: 0.9 },
    { source: 'SOCIAL_NETWORK', target: 'MEMETICS', restLength: 5.5, flow: 1.0 },
];

export class HamiltonianDagSystem {
    readonly count = ONTOLOGY_NODES.length;
    readonly pos = new Float64Array(this.count * 3);
    readonly vel = new Float64Array(this.count * 3);
    readonly force = new Float64Array(this.count * 3);
    readonly acc = new Float64Array(this.count * 3);
    readonly targetZ = new Float64Array(this.count);
    readonly edgeIndices: Array<[number, number, number]> = [];

    private readonly kCoulomb = 110.0;
    private readonly softSq = 9.0;
    private readonly kSpring = 0.45;
    private readonly kWell = 0.08;
    private readonly kLayerZ = 0.25;
    private initialEnergy = 0;

    constructor() {
        const idToIndex = new Map(ONTOLOGY_NODES.map((n, i) => [n.id, i]));
        for (const e of ONTOLOGY_EDGES) {
            const a = idToIndex.get(e.source);
            const b = idToIndex.get(e.target);
            if (a !== undefined && b !== undefined) {
                this.edgeIndices.push([a, b, e.restLength]);
            }
        }
        this.reset();
    }

    reset(): void {
        const byLayer = new Map<number, number[]>();
        ONTOLOGY_NODES.forEach((n, idx) => {
            const arr = byLayer.get(n.layer) ?? [];
            arr.push(idx);
            byLayer.set(n.layer, arr);
        });

        for (const [layer, idxs] of byLayer.entries()) {
            const radius = 3.5 + layer * 2.2;
            const zTarget = (layer - 2.5) * 3.6;
            idxs.forEach((nodeIdx, k) => {
                const angle = (k / idxs.length) * Math.PI * 2 + layer * 0.45;
                this.pos[nodeIdx * 3] = Math.cos(angle) * radius;
                this.pos[nodeIdx * 3 + 1] = Math.sin(angle) * radius * 0.65;
                this.pos[nodeIdx * 3 + 2] = zTarget;
                this.targetZ[nodeIdx] = zTarget;
            });
        }
        this.vel.fill(0);
        this.computeForces(1.0);
        for (let i = 0; i < this.acc.length; i++) this.acc[i] = this.force[i];
        this.initialEnergy = this.totalEnergy(1.0);
    }

    private computeForces(gravityStrength: number): void {
        this.force.fill(0);
        const { count, pos, force, kCoulomb, softSq, kSpring, kWell, kLayerZ, targetZ } = this;

        // Pairwise softened Coulomb repulsion
        for (let i = 0; i < count; i++) {
            for (let j = i + 1; j < count; j++) {
                const dx = pos[i * 3] - pos[j * 3];
                const dy = pos[i * 3 + 1] - pos[j * 3 + 1];
                const dz = pos[i * 3 + 2] - pos[j * 3 + 2];
                const r2 = dx * dx + dy * dy + dz * dz + softSq;
                const invR3 = kCoulomb / (r2 * Math.sqrt(r2));
                force[i * 3] += dx * invR3;
                force[i * 3 + 1] += dy * invR3;
                force[i * 3 + 2] += dz * invR3;
                force[j * 3] -= dx * invR3;
                force[j * 3 + 1] -= dy * invR3;
                force[j * 3 + 2] -= dz * invR3;
            }
        }

        // Hooke springs along DAG edges
        for (const [a, b, rest] of this.edgeIndices) {
            const dx = pos[b * 3] - pos[a * 3];
            const dy = pos[b * 3 + 1] - pos[a * 3 + 1];
            const dz = pos[b * 3 + 2] - pos[a * 3 + 2];
            const dist = Math.max(1e-4, Math.hypot(dx, dy, dz));
            const mag = (kSpring * (dist - rest)) / dist;
            force[a * 3] += dx * mag;
            force[a * 3 + 1] += dy * mag;
            force[a * 3 + 2] += dz * mag;
            force[b * 3] -= dx * mag;
            force[b * 3 + 1] -= dy * mag;
            force[b * 3 + 2] -= dz * mag;
        }

        // Central well & contiguous layer z-harmonic restoring force
        const gw = kWell * gravityStrength;
        for (let i = 0; i < count; i++) {
            force[i * 3] -= gw * pos[i * 3];
            force[i * 3 + 1] -= gw * pos[i * 3 + 1];
            force[i * 3 + 2] -= gw * pos[i * 3 + 2] + kLayerZ * (pos[i * 3 + 2] - targetZ[i]);
        }
    }

    step(dt: number, gravityStrength = 1.0, damping = 0): void {
        if (dt <= 0) return;
        const h = Math.min(0.025, dt);
        const { count, pos, vel, acc, force } = this;

        // Stage 1: Half-step velocity & full-step position (Velocity-Verlet)
        for (let i = 0; i < count * 3; i++) {
            vel[i] += 0.5 * acc[i] * h;
            pos[i] += vel[i] * h;
        }

        // Stage 2: Recompute conservative forces at new positions
        this.computeForces(gravityStrength);
        for (let i = 0; i < count * 3; i++) {
            acc[i] = force[i];
            vel[i] += 0.5 * acc[i] * h;
        }

        // Optional Rayleigh viscous damping applied post-Verlet so undamped mode is strictly symplectic
        if (damping > 0) {
            const decay = Math.exp(-damping * h);
            for (let i = 0; i < vel.length; i++) {
                vel[i] *= decay;
            }
        }
    }

    kineticEnergy(): number {
        let ke = 0;
        for (let i = 0; i < this.vel.length; i++) {
            ke += 0.5 * this.vel[i] * this.vel[i];
        }
        return ke;
    }

    potentialEnergy(gravityStrength = 1.0): number {
        let pe = 0;
        const { count, pos, kCoulomb, softSq, kSpring, kWell, kLayerZ, targetZ } = this;

        for (let i = 0; i < count; i++) {
            for (let j = i + 1; j < count; j++) {
                const dx = pos[i * 3] - pos[j * 3];
                const dy = pos[i * 3 + 1] - pos[j * 3 + 1];
                const dz = pos[i * 3 + 2] - pos[j * 3 + 2];
                pe += kCoulomb / Math.sqrt(dx * dx + dy * dy + dz * dz + softSq);
            }
        }
        for (const [a, b, rest] of this.edgeIndices) {
            const dx = pos[b * 3] - pos[a * 3];
            const dy = pos[b * 3 + 1] - pos[a * 3 + 1];
            const dz = pos[b * 3 + 2] - pos[a * 3 + 2];
            const diff = Math.hypot(dx, dy, dz) - rest;
            pe += 0.5 * kSpring * diff * diff;
        }
        const gw = kWell * gravityStrength;
        for (let i = 0; i < count; i++) {
            const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
            const dzLayer = z - targetZ[i];
            pe += 0.5 * gw * (x * x + y * y + z * z) + 0.5 * kLayerZ * dzLayer * dzLayer;
        }
        return pe;
    }

    totalEnergy(gravityStrength = 1.0): number {
        return this.kineticEnergy() + this.potentialEnergy(gravityStrength);
    }

    relativeEnergyDrift(gravityStrength = 1.0): number {
        const e = this.totalEnergy(gravityStrength);
        return Math.abs(e - this.initialEnergy) / Math.max(1e-9, Math.abs(this.initialEnergy));
    }
}
