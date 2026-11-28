import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** Ruler order (scale-bound small → large) then scale-free modules, as rendered on Home. */
const SCALE_ORDER = [
    'uncertainty',
    'quantum',
    'resonance',
    'blackhole',
    'wormhole',
    'spacetime',
    'expansion',
    'cosmic',
    'wave_theory',
    'chaos',
    'arrow',
    'fabric',
];

const VIEWPORTS = [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'laptop', width: 1024, height: 768 },
    { name: 'tablet', width: 768, height: 1024 },
    { name: 'phone', width: 390, height: 844 },
    { name: 'small-phone', width: 360, height: 640 },
] as const;

/** Viewports with committed screenshot baselines (the others run layout checks only). */
const VISUAL_VIEWPORTS = new Set(['desktop', 'laptop', 'phone']);

/** Fail the test on any uncaught page error or console error. */
function watchErrors(page: Page): string[] {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
        if (m.type() === 'error') errors.push(`console: ${m.text()}`);
    });
    return errors;
}

async function openHome(page: Page): Promise<void> {
    await page.goto('/?freeze');
    await expect(page.locator('.wave-node')).toHaveCount(12);
    // Two frames so the paused renderer and the atlas have both drawn
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** Skip a pixel comparison when this OS has no committed baseline yet (layout tests still run). */
function skipWithoutBaseline(name: string): void {
    const file = test.info().snapshotPath(name);
    test.skip(!fs.existsSync(file) && test.info().config.updateSnapshots === 'none', `no ${process.platform} baseline for ${name}`);
}

for (const vp of VIEWPORTS) {
    test.describe(`Home atlas @ ${vp.name} ${vp.width}×${vp.height}`, () => {
        test.use({ viewport: { width: vp.width, height: vp.height } });

        test('every sphere is on screen, below the top bar, and no two sphere discs overlap', async ({ page }) => {
            const errors = watchErrors(page);
            await openHome(page);

            const topbarBottom = await page.locator('.topbar-home').evaluate((el) => el.getBoundingClientRect().bottom);
            const orbs = await page.locator('.wave-node').evaluateAll((nodes) =>
                nodes.map((n) => {
                    const r = n.querySelector('.sphere-orb')!.getBoundingClientRect();
                    return { id: (n as HTMLElement).dataset.moduleId!, x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
                }),
            );

            for (const o of orbs) {
                expect(o.left, `${o.id} left`).toBeGreaterThanOrEqual(0);
                expect(o.right, `${o.id} right`).toBeLessThanOrEqual(vp.width);
                expect(o.bottom, `${o.id} bottom`).toBeLessThanOrEqual(vp.height);
                expect(o.top, `${o.id} under top bar`).toBeGreaterThanOrEqual(topbarBottom - 4);
            }
            for (let i = 0; i < orbs.length; i++) {
                for (let j = i + 1; j < orbs.length; j++) {
                    const d = Math.hypot(orbs[i].x - orbs[j].x, orbs[i].y - orbs[j].y);
                    expect(d, `${orbs[i].id} / ${orbs[j].id} overlap`).toBeGreaterThan(orbs[i].r + orbs[j].r);
                }
            }
            expect(errors).toEqual([]);
        });

        test('no sphere label runs into another sphere or another label', async ({ page }) => {
            await openHome(page);
            const nodes = await page.locator('.wave-node').evaluateAll((ns) =>
                ns.map((n) => {
                    const o = n.querySelector('.sphere-orb')!.getBoundingClientRect();
                    const b = n.querySelector('.wave-node-body')!.getBoundingClientRect();
                    return {
                        id: (n as HTMLElement).dataset.moduleId!,
                        cx: o.x + o.width / 2,
                        cy: o.y + o.height / 2,
                        r: o.width / 2,
                        label: { l: b.left, r: b.right, t: b.top, b: b.bottom },
                    };
                }),
            );
            // A label box and a sphere disc intersect when the closest box point is inside the disc
            const hitsDisc = (L: { l: number; r: number; t: number; b: number }, cx: number, cy: number, r: number) => {
                const px = Math.max(L.l, Math.min(cx, L.r));
                const py = Math.max(L.t, Math.min(cy, L.b));
                return Math.hypot(px - cx, py - cy) < r - 1;
            };
            const boxes = (A: typeof nodes[number]['label'], B: typeof nodes[number]['label']) =>
                Math.min(A.r, B.r) - Math.max(A.l, B.l) > 1 && Math.min(A.b, B.b) - Math.max(A.t, B.t) > 1;
            for (const a of nodes) {
                for (const b of nodes) {
                    if (a.id === b.id) continue;
                    expect(hitsDisc(a.label, b.cx, b.cy, b.r), `${a.id} label under ${b.id} sphere`).toBe(false);
                    if (a.id < b.id) expect(boxes(a.label, b.label), `${a.id} / ${b.id} labels overlap`).toBe(false);
                }
            }
        });

        test('the intro text does not cover any sphere', async ({ page }) => {
            await openHome(page);
            const hero = await page.locator('#home-hero').evaluate((h) => {
                // Union of the visible text lines (the section box itself can be wider than its text)
                const rects = [...h.children]
                    .filter((c) => getComputedStyle(c).display !== 'none')
                    .map((c) => c.getBoundingClientRect());
                return {
                    l: Math.min(...rects.map((r) => r.left)),
                    r: Math.max(...rects.map((r) => r.right)),
                    t: Math.min(...rects.map((r) => r.top)),
                    b: Math.max(...rects.map((r) => r.bottom)),
                };
            });
            const nodes = await page.locator('.wave-node').evaluateAll((ns) =>
                ns.map((n) => {
                    const r = n.getBoundingClientRect();
                    return { id: (n as HTMLElement).dataset.moduleId, l: r.left, r: r.right, t: r.top, b: r.bottom };
                }),
            );
            for (const n of nodes) {
                const overlap = hero.l < n.r && hero.r > n.l && hero.t < n.b && hero.b > n.t;
                expect(overlap, `intro text covers ${n.id}`).toBe(false);
            }
        });

        test('ruler end labels never overlap a sphere or its label', async ({ page }) => {
            await openHome(page);
            const labels = await page.locator('#space-nav-signals .atlas-end, #space-nav-signals .atlas-end-sub').evaluateAll((els) =>
                els.map((e) => {
                    const r = e.getBoundingClientRect();
                    return { text: e.textContent, l: r.left, r: r.right, t: r.top, b: r.bottom };
                }),
            );
            const nodes = await page.locator('.wave-node').evaluateAll((ns) =>
                ns.map((n) => {
                    const r = n.getBoundingClientRect();
                    return { id: (n as HTMLElement).dataset.moduleId, l: r.left, r: r.right, t: r.top, b: r.bottom };
                }),
            );
            for (const a of labels) {
                expect(a.l, `${a.text} left edge`).toBeGreaterThanOrEqual(0);
                expect(a.r, `${a.text} right edge`).toBeLessThanOrEqual(vp.width);
                for (const n of nodes) {
                    const overlap = a.l < n.r && a.r > n.l && a.t < n.b && a.b > n.t;
                    expect(overlap, `${a.text} overlaps ${n.id}`).toBe(false);
                }
            }
        });

        test('renders the scale ruler with both end labels and a tether per scale-bound sphere', async ({ page }) => {
            await openHome(page);
            const svg = page.locator('#space-nav-signals');
            await expect(svg.locator('path.atlas-axis')).toHaveAttribute('d', /^M[\d.-]+ [\d.-]+ L/);
            await expect(svg.locator('.atlas-end')).toHaveText(['PLANCK', 'COSMIC WEB']);
            await expect(svg.locator('.atlas-end-sub')).toHaveText(['10⁻³⁵ m', '10²⁵ m']);
            expect(await svg.locator('.atlas-tick').count()).toBeGreaterThan(8);
            await expect(svg.locator(':scope > g:nth-of-type(2) > g')).toHaveCount(8);
        });

        test('matches the visual baseline', async ({ page }) => {
            test.skip(!VISUAL_VIEWPORTS.has(vp.name), 'layout-only viewport');
            skipWithoutBaseline(`home-${vp.name}.png`);
            await openHome(page);
            await expect(page).toHaveScreenshot(`home-${vp.name}.png`);
        });
    });
}

test.describe('Home atlas behaviour', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('Tab order follows the scale ruler and each sphere has a tier description', async ({ page }) => {
        await openHome(page);
        const ids = await page.locator('.wave-node').evaluateAll((ns) => ns.map((n) => (n as HTMLElement).dataset.moduleId));
        expect(ids).toEqual(SCALE_ORDER);
        await expect(page.locator('[data-module-id=quantum] .sr-only')).toContainText('Established');
    });

    test('hovering a sphere shows its tier and equation; clicking opens the module; Back returns Home', async ({ page }) => {
        const errors = watchErrors(page);
        await openHome(page);
        // Chaos rather than the Black Hole raymarcher: software GL renders it in milliseconds, not seconds
        const node = page.locator('[data-module-id=chaos]');
        const title = (await node.locator('.wave-node-title').textContent())!.trim();
        await node.hover();
        await expect(page.locator('#wave-whisper')).toHaveClass(/active/);
        await expect(page.locator('#wave-whisper .tier-badge')).toBeVisible();
        await expect(page.locator('#wave-whisper math')).toHaveCount(1);
        await node.click();
        await expect(page).toHaveURL(/\/modules\/chaos$/);
        await expect(page.locator('#module-heading')).toHaveText(title);
        await page.goBack();
        await expect(page.locator('.wave-node')).toHaveCount(12);
        expect(errors).toEqual([]);
    });

    test('touch: first tap previews, second tap opens', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const page = await context.newPage();
        await openHome(page);
        const node = page.locator('[data-module-id=quantum]');
        await node.tap();
        await expect(page).toHaveURL(/\/\?freeze$/);
        await expect(page.locator('#wave-whisper .wave-whisper-tap')).toHaveText('Tap again to open');
        await node.tap();
        await expect(page).toHaveURL(/\/modules\/quantum$/);
        await context.close();
    });

    test('pointer probe on the ruler reads out a power-of-ten scale', async ({ page }) => {
        await openHome(page);
        const box = (await page.locator('path.atlas-axis').boundingBox())!;
        // Hover the ruler itself, away from spheres
        await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5 + 2);
        await page.mouse.move(box.x + box.width * 0.5 + 3, box.y + box.height * 0.5 + 3);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await expect(page.locator('.atlas-probe-label')).toHaveText(/^10[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+ m$/);
    });
});

test.describe('Module routes', () => {
    test.use({ viewport: { width: 1280, height: 800 } });

    for (const id of SCALE_ORDER) {
        test(`/modules/${id} loads its scene without errors`, async ({ page }) => {
            const errors = watchErrors(page);
            await page.goto(`/modules/${id}?freeze`);
            await expect(page.locator('#module-heading')).not.toBeEmpty();
            await expect(page).toHaveTitle(/\| Waveism$/);
            await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
            expect(errors).toEqual([]);
        });
    }

    test('legacy /modules/<id>.html bookmarks open the same module', async ({ page }) => {
        await page.goto('/modules/chaos.html?freeze');
        await expect(page.locator('#module-heading')).toHaveText('Chaos');
    });

    for (const id of ['blackhole', 'chaos', 'quantum']) {
        test(`/modules/${id} matches the visual baseline`, async ({ page }) => {
            skipWithoutBaseline(`module-${id}.png`);
            await page.goto(`/modules/${id}?freeze`);
            await expect(page.locator('#module-heading')).not.toBeEmpty();
            await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
            await expect(page).toHaveScreenshot(`module-${id}.png`);
        });
    }
});
