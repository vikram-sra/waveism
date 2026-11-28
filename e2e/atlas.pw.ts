import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** Ruler order (scale-bound small → large) then scale-free modules, as rendered on Home. */
const SCALE_ORDER = [
    'uncertainty',
    'quantum',
    'blackhole',
    'wormhole',
    'spacetime',
    'expansion',
    'cosmic',
    'wave_theory',
    'resonance',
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
            // Every rendered line of intro text (block boxes are wider than their text)
            const lines = await page.locator('#home-hero').evaluate((h) => {
                const out: Array<{ l: number; r: number; t: number; b: number }> = [];
                for (const c of h.children) {
                    if (getComputedStyle(c).display === 'none') continue;
                    const range = document.createRange();
                    range.selectNodeContents(c);
                    for (const r of range.getClientRects()) if (r.width > 0) out.push({ l: r.left, r: r.right, t: r.top, b: r.bottom });
                }
                return out;
            });
            const nodes = await page.locator('.wave-node').evaluateAll((ns) =>
                ns.map((n) => {
                    const r = n.getBoundingClientRect();
                    return { id: (n as HTMLElement).dataset.moduleId, l: r.left, r: r.right, t: r.top, b: r.bottom };
                }),
            );
            expect(lines.length).toBeGreaterThan(0);
            for (const n of nodes) {
                for (const L of lines) {
                    const overlap = L.l < n.r && L.r > n.l && L.t < n.b && L.b > n.t;
                    expect(overlap, `intro text covers ${n.id}`).toBe(false);
                }
            }
        });

        test('each sphere is centred on its projected point, where its tether starts', async ({ page }) => {
            await openHome(page);
            const rows = await page.evaluate(() => {
                const tethers = [...document.querySelectorAll('#space-nav-signals g > g > line')].map((l) => ({
                    x: +l.getAttribute('x1')!,
                    y: +l.getAttribute('y1')!,
                }));
                const orbs = [...document.querySelectorAll('.wave-node .sphere-orb')].map((o) => {
                    const r = o.getBoundingClientRect();
                    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
                });
                return { tethers, orbs };
            });
            expect(rows.tethers.length).toBe(7);
            for (const t of rows.tethers) {
                const nearest = Math.min(...rows.orbs.map((o) => Math.hypot(o.x - t.x, o.y - t.y)));
                expect(nearest, `tether start (${t.x}, ${t.y}) is off-centre`).toBeLessThan(1.5);
            }
        });

        test('the ruler line never runs through a sphere label', async ({ page }) => {
            await openHome(page);
            const crossings = await page.evaluate(() => {
                const d = document.querySelector('#space-nav-signals path.atlas-axis')!.getAttribute('d')!;
                const pts = [...d.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].map((m) => [+m[1], +m[2]]);
                const labels = [...document.querySelectorAll('.wave-node')].map((n) => {
                    const r = n.querySelector('.wave-node-body')!.getBoundingClientRect();
                    return { id: (n as HTMLElement).dataset.moduleId, l: r.left + 2, r: r.right - 2, t: r.top + 2, b: r.bottom - 2 };
                });
                const hits = new Set<string>();
                for (let i = 0; i < pts.length - 1; i++) {
                    for (let k = 0; k <= 8; k++) {
                        const x = pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * k) / 8;
                        const y = pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * k) / 8;
                        for (const L of labels) if (x > L.l && x < L.r && y > L.t && y < L.b) hits.add(L.id!);
                    }
                }
                return [...hits];
            });
            expect(crossings).toEqual([]);
        });

        test('ruler end labels never overlap a sphere or its label', async ({ page }) => {
            await openHome(page);
            const labels = await page.locator('#space-nav-signals .atlas-end, #space-nav-signals .atlas-end-sub').evaluateAll((els) =>
                els.filter((e) => e.textContent!.trim() !== '').map((e) => {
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
            // The top end is unnamed: the Cosmic Web sphere sits right there
            await expect(svg.locator('.atlas-end')).toHaveText(['PLANCK', '']);
            // Exponents are real superscripts set in the font's own digits (not U+207x glyphs)
            await expect(svg.locator('.atlas-end-sub tspan')).toHaveText(['−35', '25']);
            expect(await svg.locator('.atlas-tick').count()).toBeGreaterThan(8);
            await expect(svg.locator(':scope > g:nth-of-type(2) > g')).toHaveCount(7);
        });

        test('matches the visual baseline', async ({ page }) => {
            test.skip(!VISUAL_VIEWPORTS.has(vp.name), 'layout-only viewport');
            skipWithoutBaseline(`home-${vp.name}.png`);
            await openHome(page);
            await expect(page).toHaveScreenshot(`home-${vp.name}.png`);
        });
    });
}

test.describe('Home atlas in motion (not frozen)', () => {
    // Unfrozen software-GL rendering is slow under parallel load; these run one at a time with room
    test.describe.configure({ mode: 'serial', timeout: 120_000 });
    for (const vp of [VIEWPORTS[0], VIEWPORTS[3], VIEWPORTS[4]]) {
        test(`labels stay clear while the atlas moves @ ${vp.name}`, async ({ page }) => {
            await page.setViewportSize({ width: vp.width, height: vp.height });
            await page.goto('/');
            await expect(page.locator('.wave-node')).toHaveCount(12);
            const bad: string[] = [];
            // Keep the pointer moving (so the silence spiral never starts) and sample the layout
            for (let k = 0; k < 12; k++) {
                const x = vp.width * (0.15 + 0.7 * ((k * 0.37) % 1));
                const y = vp.height * (0.2 + 0.6 * ((k * 0.61) % 1));
                await page.mouse.move(x, y);
                await page.waitForTimeout(300);
                const found = await page.evaluate(() => {
                    const out: string[] = [];
                    const nodes = [...document.querySelectorAll('.wave-node')].map((n) => {
                        const o = n.querySelector('.sphere-orb')!.getBoundingClientRect();
                        const b = n.querySelector('.wave-node-body')!.getBoundingClientRect();
                        return { id: (n as HTMLElement).dataset.moduleId!, cx: o.x + o.width / 2, cy: o.y + o.height / 2, r: o.width / 2, b };
                    });
                    for (const a of nodes)
                        for (const o of nodes) {
                            if (a.id === o.id) continue;
                            const px = Math.max(a.b.left, Math.min(o.cx, a.b.right));
                            const py = Math.max(a.b.top, Math.min(o.cy, a.b.bottom));
                            if (Math.hypot(px - o.cx, py - o.cy) < o.r - 2) out.push(`${a.id} label under ${o.id}`);
                        }
                    for (const e of document.querySelectorAll('#space-nav-signals .atlas-end, #space-nav-signals .atlas-end-sub')) {
                        if (!e.textContent!.trim()) continue;
                        const r = e.getBoundingClientRect();
                        for (const n of nodes)
                            if (r.left < n.b.right && r.right > n.b.left && r.top < n.b.bottom && r.bottom > n.b.top)
                                out.push(`${e.textContent} on ${n.id} label`);
                    }
                    return out;
                });
                bad.push(...found.map((f) => `t${k}: ${f}`));
            }
            // Brief transients while a sphere glides past are tolerated; persistent overlap is not
            const counts = new Map<string, number>();
            for (const b of bad) {
                const key = b.replace(/^t\d+: /, '');
                counts.set(key, (counts.get(key) ?? 0) + 1);
            }
            const persistent = [...counts].filter(([, n]) => n > 2).map(([k, n]) => `${k} (${n}/12 samples)`);
            expect(persistent).toEqual([]);
        });
    }
});

test.describe('Spiral body on touch screens', () => {
    for (const vp of [VIEWPORTS[3], VIEWPORTS[4]]) {
        test(`rests in the scale-free ring, clear of every sphere and label @ ${vp.name}`, async ({ browser }) => {
            const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: true, isMobile: true });
            const page = await context.newPage();
            await openHome(page);
            const spiral = page.locator('.fib-cursor.is-body');
            await expect(spiral).toHaveClass(/is-visible/);
            await page.waitForTimeout(300);
            const { disc, nodes } = await page.evaluate(() => {
                const s = document.querySelector('.fib-cursor-svg')!.getBoundingClientRect();
                const nodes = [...document.querySelectorAll('.wave-node')].map((n) => {
                    const o = n.querySelector('.sphere-orb')!.getBoundingClientRect();
                    const b = n.querySelector('.wave-node-body')!.getBoundingClientRect();
                    return { id: (n as HTMLElement).dataset.moduleId!, cx: o.x + o.width / 2, cy: o.y + o.height / 2, r: o.width / 2, b: { l: b.left, r: b.right, t: b.top, bt: b.bottom } };
                });
                return { disc: { cx: s.x + s.width / 2, cy: s.y + s.height / 2, r: s.width / 2 }, nodes };
            });
            expect(disc.r).toBeGreaterThan(18);
            for (const n of nodes) {
                expect(Math.hypot(n.cx - disc.cx, n.cy - disc.cy), `${n.id} sphere on the spiral`).toBeGreaterThan(n.r + disc.r * 0.8);
                const px = Math.max(n.b.l, Math.min(disc.cx, n.b.r));
                const py = Math.max(n.b.t, Math.min(disc.cy, n.b.bt));
                expect(Math.hypot(px - disc.cx, py - disc.cy), `${n.id} label on the spiral`).toBeGreaterThan(disc.r * 0.8);
            }
            await context.close();
        });
    }
});

test.describe('Spiral body on touch screens (not frozen)', () => {
    test.describe.configure({ mode: 'serial', timeout: 120_000 });

    test('taps on spheres and controls do not pick the spiral up', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const page = await context.newPage();
        await page.goto('/');
        await expect(page.locator('.fib-cursor.is-body')).toHaveClass(/is-visible/, { timeout: 10_000 });
        const at = () => page.evaluate(() => {
            const b = document.querySelector('.fib-cursor-svg')!.getBoundingClientRect();
            return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        });
        await page.locator('[data-module-id=quantum]').tap();
        await page.waitForTimeout(200);
        const after = await at();
        // The atlas turns toward the finger (so the spiral may shift with it), but the spiral must
        // not jump onto the sphere being previewed
        const orb = (await page.locator('[data-module-id=quantum] .sphere-orb').boundingBox())!;
        const d = Math.hypot(after.x - (orb.x + orb.width / 2), after.y - (orb.y + orb.height / 2));
        expect(d, 'spiral covers the tapped sphere').toBeGreaterThan(orb.width / 2 + 10);
        await context.close();
    });

    test('with reduced motion the resting spiral runs no frame loop', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
        const page = await context.newPage();
        await page.addInitScript(() => {
            const raf = window.requestAnimationFrame.bind(window);
            (window as unknown as { __rafCount: number }).__rafCount = 0;
            window.requestAnimationFrame = (cb) => {
                (window as unknown as { __rafCount: number }).__rafCount++;
                return raf(cb);
            };
        });
        await page.goto('/');
        await expect(page.locator('.fib-cursor.is-body')).toHaveClass(/is-visible/, { timeout: 10_000 });
        await page.waitForTimeout(1500);
        const start = await page.evaluate(() => (window as unknown as { __rafCount: number }).__rafCount);
        await page.waitForTimeout(1000);
        const end = await page.evaluate(() => (window as unknown as { __rafCount: number }).__rafCount);
        expect(end - start, 'rAF calls per idle second').toBeLessThan(5);
        await context.close();
    });

    test('a finger carries the spiral, and idling dollies the camera into it until the spheres are gone', async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
        const page = await context.newPage();
        await page.goto('/');
        await expect(page.locator('.wave-node')).toHaveCount(12);
        await expect(page.locator('.fib-cursor.is-body')).toHaveClass(/is-visible/, { timeout: 10_000 });
        const centre = () =>
            page.evaluate(() => {
                const b = document.querySelector('.fib-cursor-svg')!.getBoundingClientRect();
                return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
            });
        const cdp = await context.newCDPSession(page);
        const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
            cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
        await page.waitForTimeout(500);
        const rest = await centre();
        await touch('touchStart', 330, 800);
        await touch('touchMove', 316, 786);
        await page.waitForTimeout(250);
        const held = await centre();
        expect(Math.hypot(held.x - 316, held.y - 786)).toBeLessThan(3);
        await touch('touchEnd', 316, 786);

        // It glides home well before the idle dolly (1.6 s after release) begins. Its place moves with
        // the atlas (which turned toward the finger), so compare with the current resting place
        const distanceHome = () =>
            page.evaluate(() => {
                const el = document.querySelector('.fib-cursor') as HTMLElement;
                const b = el.querySelector('.fib-cursor-svg')!.getBoundingClientRect();
                return Math.hypot(b.x + b.width / 2 - +el.dataset.restX!, b.y + b.height / 2 - +el.dataset.restY!);
            });
        await expect.poll(distanceHome, { timeout: 1400, intervals: [100] }).toBeLessThan(24);
        const home = await centre();
        const place = await page.locator('.fib-cursor').evaluate((el) => ({
            x: +(el as HTMLElement).dataset.restX!,
            y: +(el as HTMLElement).dataset.restY!,
        }));
        expect(Math.hypot(home.x - 316, home.y - 786), 'spiral left the release point').toBeGreaterThan(300);
        expect(Math.hypot(place.x - rest.x, place.y - rest.y), 'resting place stays in the ring').toBeLessThan(220);

        // Idle: the silence dolly flies into the spiral; every sphere leaves the screen
        await expect
            .poll(
                () =>
                    page.evaluate(
                        () =>
                            [...document.querySelectorAll('.wave-node')].filter(
                                (n) => (n as HTMLElement).style.visibility !== 'hidden' && +(n as HTMLElement).style.opacity > 0.02,
                            ).length,
                    ),
                { timeout: 40_000, intervals: [1000] },
            )
            .toBe(0);
        await expect(page.locator('.fib-cursor-canvas')).toBeVisible();

        // Touching again brings the atlas back
        await touch('touchStart', 200, 400);
        await touch('touchEnd', 200, 400);
        await expect
            .poll(() => page.evaluate(() => [...document.querySelectorAll('.wave-node')].filter((n) => +(n as HTMLElement).style.opacity > 0.5).length), {
                timeout: 15_000,
                intervals: [500],
            })
            .toBe(12);
        await context.close();
    });
});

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
        await expect(page.locator('.atlas-probe-label')).toHaveText(/^10−?\d+ m$/);
        await expect(page.locator('.atlas-probe-label tspan')).toHaveCount(1);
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
