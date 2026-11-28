import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const ASSETS = path.join(DIST, 'assets');

const BUDGETS = {
    indexJsGzipBytes: 40 * 1024,
    threeJsGzipBytes: 150 * 1024,
    combinedInitialJsGzipBytes: 180 * 1024,
    indexCssGzipBytes: 15 * 1024,
    sceneChunkGzipBytes: 12 * 1024,
    expectedSceneChunks: 12,
};

const ALL_SLUGS = [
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

const failures = [];
const kb = (bytes) => `${(bytes / 1024).toFixed(2)} kB`;

function gzipBytes(filePath) {
    return gzipSync(fs.readFileSync(filePath), { level: 9 }).length;
}

function walkFiles(dir, exts) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            out.push(...walkFiles(full, exts));
        } else if (exts.some((ext) => entry.name.endsWith(ext))) {
            out.push(full);
        }
    }
    return out;
}

function checkGzipBudgets() {
    if (!fs.existsSync(ASSETS)) {
        failures.push(`Missing build assets directory: ${ASSETS}`);
        return;
    }
    const assetFiles = fs.readdirSync(ASSETS);
    const indexJs = assetFiles.find((f) => /^index-.*\.js$/.test(f));
    const threeJs = assetFiles.find((f) => /^three-.*\.js$/.test(f));
    const indexCss = assetFiles.find((f) => /^index-.*\.css$/.test(f));
    const sceneChunks = assetFiles.filter((f) => /Scene-.*\.js$/.test(f));

    if (!indexJs || !threeJs || !indexCss) {
        failures.push('Missing one or more primary chunks (index-*.js, three-*.js, index-*.css).');
        return;
    }

    const indexGzip = gzipBytes(path.join(ASSETS, indexJs));
    const threeGzip = gzipBytes(path.join(ASSETS, threeJs));
    const cssGzip = gzipBytes(path.join(ASSETS, indexCss));
    const initialGzip = indexGzip + threeGzip;

    if (indexGzip > BUDGETS.indexJsGzipBytes) {
        failures.push(`${indexJs} gzip ${kb(indexGzip)} > ${kb(BUDGETS.indexJsGzipBytes)}`);
    }
    if (threeGzip > BUDGETS.threeJsGzipBytes) {
        failures.push(`${threeJs} gzip ${kb(threeGzip)} > ${kb(BUDGETS.threeJsGzipBytes)}`);
    }
    if (initialGzip > BUDGETS.combinedInitialJsGzipBytes) {
        failures.push(`Combined initial JS gzip ${kb(initialGzip)} > ${kb(BUDGETS.combinedInitialJsGzipBytes)}`);
    }
    if (cssGzip > BUDGETS.indexCssGzipBytes) {
        failures.push(`${indexCss} gzip ${kb(cssGzip)} > ${kb(BUDGETS.indexCssGzipBytes)}`);
    }
    if (sceneChunks.length !== BUDGETS.expectedSceneChunks) {
        failures.push(`Expected ${BUDGETS.expectedSceneChunks} lazy *Scene-*.js chunks, found ${sceneChunks.length}`);
    }

    let maxSceneName = '';
    let maxSceneGzip = 0;
    for (const chunk of sceneChunks) {
        const size = gzipBytes(path.join(ASSETS, chunk));
        if (size > maxSceneGzip) {
            maxSceneGzip = size;
            maxSceneName = chunk;
        }
        if (size > BUDGETS.sceneChunkGzipBytes) {
            failures.push(`Scene chunk ${chunk} gzip ${kb(size)} > ${kb(BUDGETS.sceneChunkGzipBytes)}`);
        }
    }

    console.log(
        `PASS  Gzip budgets — shell=${kb(indexGzip)}, three=${kb(threeGzip)}, initial=${kb(initialGzip)}, css=${kb(cssGzip)}, maxScene=${kb(maxSceneGzip)} (${maxSceneName})`,
    );
}

function checkSelfHostedDist() {
    const cdnRe = /cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com|cdn\.jsdelivr\.net/i;
    const files = walkFiles(DIST, ['.html', '.js', '.css', '.webmanifest', '.xml']);
    const hits = [];
    for (const f of files) {
        const text = fs.readFileSync(f, 'utf8');
        if (cdnRe.test(text)) {
            hits.push(path.relative(ROOT, f));
        }
    }
    if (hits.length > 0) {
        failures.push(`External CDN URL detected in dist/: ${hits.join(', ')}`);
    } else {
        console.log(`PASS  Self-hosted audit — 0 external CDN URLs across ${files.length} dist files`);
    }
}

function checkSeoAndPwaCompleteness() {
    const requiredFiles = ['index.html', 'sw.js', 'manifest.webmanifest', 'robots.txt', 'sitemap.xml'];
    for (const rel of requiredFiles) {
        if (!fs.existsSync(path.join(DIST, rel))) {
            failures.push(`Missing required dist file: ${rel}`);
        }
    }

    const titles = new Set();
    for (const slug of ALL_SLUGS) {
        const htmlPath = path.join(DIST, 'modules', `${slug}.html`);
        const cleanPath = path.join(DIST, 'modules', slug, 'index.html');
        if (!fs.existsSync(htmlPath)) failures.push(`Missing dist/modules/${slug}.html`);
        if (!fs.existsSync(cleanPath)) failures.push(`Missing dist/modules/${slug}/index.html`);
        if (fs.existsSync(cleanPath)) {
            const html = fs.readFileSync(cleanPath, 'utf8');
            const titleMatch = html.match(/<title>([^<]+)<\/title>/);
            if (!titleMatch) {
                failures.push(`Missing <title> in modules/${slug}/index.html`);
            } else if (titles.has(titleMatch[1])) {
                failures.push(`Duplicate <title> "${titleMatch[1]}" in modules/${slug}/index.html`);
            } else {
                titles.add(titleMatch[1]);
            }
            const expectedCanon = `<link rel="canonical" href="https://waveism.duar.one/modules/${slug}">`;
            if (!html.includes(expectedCanon)) {
                failures.push(`Missing canonical link ${expectedCanon} in modules/${slug}/index.html`);
            }
        }
    }

    console.log(`PASS  SEO & PWA — ${titles.size} unique module titles/canonicals, SW + manifest + sitemap verified`);
}

function checkEpistemicAndCspHygiene() {
    const netlify = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
    const cspLine = netlify.match(/Content-Security-Policy\s*=\s*"([^"]+)"/)?.[1] ?? '';
    if (!cspLine) {
        failures.push('Missing Content-Security-Policy in netlify.toml');
    } else if (/https:\/\//i.test(cspLine)) {
        failures.push(`netlify.toml CSP still allows external https:// hosts: ${cspLine}`);
    }

    let modeFilesChecked = 0;
    for (const slug of ALL_SLUGS) {
        const modeFile = path.join(ROOT, 'src', 'scenes', slug, `${slug}.modes.ts`);
        if (!fs.existsSync(modeFile)) {
            failures.push(`Missing mode file: src/scenes/${slug}/${slug}.modes.ts`);
            continue;
        }
        modeFilesChecked++;
        const src = fs.readFileSync(modeFile, 'utf8');
        const eqCount = (src.match(/\bequationKey:/g) ?? []).length;
        const tierCount = (src.match(/\bepistemicTier:/g) ?? []).length;
        const caveatCount = (src.match(/\bcaveat:/g) ?? []).length;
        const bridgeCount = (src.match(/\bwaveismBridge:/g) ?? []).length;
        const srcCount = (src.match(/\bsources:/g) ?? []).length;

        if (
            eqCount === 0 ||
            tierCount !== eqCount ||
            caveatCount !== eqCount ||
            bridgeCount !== eqCount ||
            srcCount !== eqCount
        ) {
            failures.push(
                `Incomplete mode epistemic metadata in ${slug}.modes.ts (eq=${eqCount}, tier=${tierCount}, caveat=${caveatCount}, bridge=${bridgeCount}, sources=${srcCount})`,
            );
        }

        if (slug === 'wormhole' && /epistemicTier:\s*'established'/.test(src)) {
            failures.push('wormhole.modes.ts must mark traversable wormhole/warp modes open_question, not established.');
        }
        if (slug === 'wave_theory' && !/epistemicTier:\s*'waveism_metaphor'/.test(src)) {
            failures.push('wave_theory.modes.ts must explicitly mark topology mode as waveism_metaphor.');
        }
    }

    console.log(`PASS  Epistemic & CSP — strict 'self' CSP verified, ${modeFilesChecked}/12 mode tables audited`);
}

checkGzipBudgets();
checkSelfHostedDist();
checkSeoAndPwaCompleteness();
checkEpistemicAndCspHygiene();

if (failures.length > 0) {
    console.error('\nBudget / Hygiene Gate Failures:');
    for (const f of failures) console.error(`FAIL  ${f}`);
    process.exit(1);
}
