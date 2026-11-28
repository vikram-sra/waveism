import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const BASE_URL = 'https://waveism.duar.one';

const PORTED_MODULES = new Map([
    [
        'uncertainty',
        {
            title: 'Uncertainty | Waveism',
            description:
                'Interactive 3D Heisenberg wavepackets, negative Wigner phase-space quasi-probabilities, measurement decoherence, and Planck-scale quantum foam.',
        },
    ],
    [
        'quantum',
        {
            title: 'Quantum | Waveism',
            description:
                'Interactive 3D Fraunhofer double-slit interference, real-valued hydrogen orbitals, WKB barrier tunneling, Bloch sphere qubits, and Floquet time crystals.',
        },
    ],
    [
        'resonance',
        {
            title: 'Resonance | Waveism',
            description:
                '3D Chladni nodal eigenstates, Peters–Mathews binary gravitational inspiral waves, de Broglie–Bohm pilot ripples, and Kuramoto coupled neural oscillators.',
        },
    ],
    [
        'wave_theory',
        {
            title: 'Epistemic Topology | Waveism',
            description:
                'Force-directed 3D Hamiltonian causal physics DAG distinguishing textbook QFT and Bohmian mechanics from Waveism interpretive bridges.',
        },
    ],
    [
        'chaos',
        {
            title: 'Chaos | Waveism',
            description:
                'Deterministic chaos simulations with 4th-order Yoshida 3-body orbits, RK4 Lorenz attractors, Lagrangian double pendulum, and the Logistic bifurcation map.',
        },
    ],
    [
        'arrow',
        {
            title: 'Arrow of Time | Waveism',
            description:
                'Micro-reversible specular gas dynamics with Loschmidt velocity reversal, finite-memory Maxwell demon Landauer erasure, and static 4D block worldlines.',
        },
    ],
    [
        'fabric',
        {
            title: 'Fabric | Waveism',
            description:
                'Relativity of simultaneity tilted hyperplanes, comoving FRW metric grid expansion, and stochastic Fickian thermal diffusion.',
        },
    ],
    [
        'blackhole',
        {
            title: 'Black Hole | Waveism',
            description:
                'Interactive 3D relativistic raymarcher exploring Schwarzschild horizons, Kerr frame-dragging, Novikov–Thorne accretion beaming, and Hawking temperature.',
        },
    ],
    [
        'wormhole',
        {
            title: 'Wormhole | Waveism',
            description:
                'Morris–Thorne Flamm paraboloid embedding, Ellis drainhole throat topology, and Alcubierre warp metric expansion–contraction shells.',
        },
    ],
    [
        'spacetime',
        {
            title: 'Spacetime | Waveism',
            description:
                'Minkowski causal light cones, proper-time dilation clocks, Lorentz hyperbolic axes rotation, and directed causal diamond networks.',
        },
    ],
    [
        'expansion',
        {
            title: 'Expansion | Waveism',
            description:
                'Hubble–Lemaître cosmic expansion, cosmological photon redshift stretching, spherical harmonic CMB power spectra, and ΛCDM Friedmann scale evolution.',
        },
    ],
    [
        'cosmic',
        {
            title: 'Cosmic Web | Waveism',
            description:
                "Zel'dovich large-scale cosmic filaments, baryon acoustic oscillation correlation shells, and relativistic dispersion E² = (pc)² + (m₀c²)².",
        },
    ],
]);

const ALL_MODULE_SLUGS = [
    'uncertainty',
    'quantum',
    'resonance',
    'wave_theory',
    'chaos',
    'arrow',
    'fabric',
    'blackhole',
    'wormhole',
    'spacetime',
    'expansion',
    'cosmic',
];

function ensureDistExists() {
    if (!fs.existsSync(DIST)) {
        throw new Error(`dist/ not found at ${DIST}. Run vite build first.`);
    }
}

function escapeHtmlAttr(str) {
    return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function emitPortedSpaShells() {
    const indexPath = path.join(DIST, 'index.html');
    const template = fs.readFileSync(indexPath, 'utf8');
    fs.mkdirSync(path.join(DIST, 'modules'), { recursive: true });

    for (const [slug, meta] of PORTED_MODULES.entries()) {
        const pageUrl = `${BASE_URL}/modules/${slug}`;
        const safeTitle = escapeHtmlAttr(meta.title);
        const safeDesc = escapeHtmlAttr(meta.description);

        const html = template
            .replace(/<title>.*?<\/title>/, `<title>${safeTitle}</title>`)
            .replace(
                /<meta name="description" content="[^"]*">/,
                `<meta name="description" content="${safeDesc}">`,
            )
            .replace(
                /<link rel="canonical" href="[^"]*">/,
                `<link rel="canonical" href="${pageUrl}">`,
            )
            .replace(
                /<meta property="og:url" content="[^"]*">/,
                `<meta property="og:url" content="${pageUrl}">`,
            )
            .replace(
                /<meta property="og:title" content="[^"]*">/,
                `<meta property="og:title" content="${safeTitle}">`,
            )
            .replace(
                /<meta property="og:description" content="[^"]*">/,
                `<meta property="og:description" content="${safeDesc}">`,
            );

        // Emit both /modules/<slug>.html (bookmark parity) and /modules/<slug>/index.html (clean URLs)
        fs.writeFileSync(path.join(DIST, 'modules', `${slug}.html`), html, 'utf8');
        const cleanDir = path.join(DIST, 'modules', slug);
        fs.mkdirSync(cleanDir, { recursive: true });
        fs.writeFileSync(path.join(cleanDir, 'index.html'), html, 'utf8');
    }
}

function verifyPortedSpaShells() {
    const missing = [];
    for (const slug of ALL_MODULE_SLUGS) {
        if (!fs.existsSync(path.join(DIST, 'modules', `${slug}.html`))) {
            missing.push(`modules/${slug}.html`);
        }
        if (!fs.existsSync(path.join(DIST, 'modules', slug, 'index.html'))) {
            missing.push(`modules/${slug}/index.html`);
        }
    }
    if (missing.length > 0) {
        throw new Error(`SPA prerender missing module paths: ${missing.join(', ')}`);
    }
}

function emitCrawlMetadata() {
    const robots = ['User-agent: *', 'Allow: /', '', `Sitemap: ${BASE_URL}/sitemap.xml`, ''].join('\n');
    fs.writeFileSync(path.join(DIST, 'robots.txt'), robots, 'utf8');

    const urls = [
        `${BASE_URL}/`,
        ...ALL_MODULE_SLUGS.map((slug) =>
            PORTED_MODULES.has(slug) ? `${BASE_URL}/modules/${slug}` : `${BASE_URL}/modules/${slug}.html`,
        ),
    ];
    const today = new Date().toISOString().slice(0, 10);
    const sitemap = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls.map(
            (loc) => `  <url><loc>${loc}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq></url>`,
        ),
        '</urlset>',
        '',
    ].join('\n');
    fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap, 'utf8');
}

ensureDistExists();
emitPortedSpaShells();
verifyPortedSpaShells();
emitCrawlMetadata();
console.log(
    `Prerender/SEO check complete: ${PORTED_MODULES.size} ported SPA shells + ${ALL_MODULE_SLUGS.length + 1} sitemap URLs`,
);
