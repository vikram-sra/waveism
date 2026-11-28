import { defineConfig, devices } from '@playwright/test';

/**
 * Browser-level regression tests against the production build (`vite preview`).
 * Pages load with `?freeze` (see src/shell/freezeMode.ts) so layout and pixels are deterministic.
 *
 *   npm run e2e                 run all browser tests
 *   npm run e2e:update          rewrite all screenshot baselines for this OS
 *
 * Screenshot baselines are per-platform ({platform} in the path). A missing baseline skips that
 * visual check rather than failing, so CI on Linux runs the layout/behaviour tests until Linux
 * baselines are generated with the `update-snapshots` workflow input.
 */
export default defineConfig({
    testDir: 'e2e',
    testMatch: '**/*.pw.ts',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
    // Visual baselines are only written on purpose (npm run e2e:update); a missing one skips its test
    updateSnapshots: 'none',
    snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}-{platform}{ext}',
    expect: {
        toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled', caret: 'hide' },
    },
    use: {
        baseURL: 'http://127.0.0.1:4173',
        trace: 'retain-on-failure',
        // Same software GL on every machine keeps WebGL pixels stable across runs
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-rasterization'] },
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    webServer: {
        command: 'npx vite preview --host 127.0.0.1 --port 4173 --strictPort',
        url: 'http://127.0.0.1:4173',
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
    },
});
