import type { WaveAudioEngine } from '../audio/WaveAudioEngine';
import type { RendererSingleton } from '../engine/RendererSingleton';
import type { SceneModule } from '../engine/types';
import { EPISTEMIC_META, MODULE_CATALOG, getEquationMathML } from '../ontology/catalog';
import type { ModeSpec, ModuleMeta } from '../ontology/types';

/**
 * Unobstructed, responsive Module HUD combining the best elements of the original Waveism UI
 * (top horizontal scale strip, compact centered mode tabs, floating circular right-edge orbs
 * with on-demand Sliders & Theory popovers, and airy bottom-center equation/telemetry footer)
 * with zero collisions across mobile, tablet, and desktop.
 */
export class ModuleShell {
    private zenMode = false;
    private openDrawer: 'sliders' | 'info' | null = null;
    private telemetryTimer = 0;
    private readonly cleanups: Array<() => void> = [];

    constructor(
        private readonly root: HTMLElement,
        private readonly meta: ModuleMeta,
        private readonly scene: SceneModule,
        private readonly renderer: RendererSingleton,
        private readonly audio: WaveAudioEngine,
        private readonly onHome: () => void,
        private readonly onSwitchModule?: (moduleId: string) => void,
    ) {}

    mount(): void {
        const modes = this.scene.getModes?.() ?? [];
        const activeMode = this.findActiveMode(modes);

        this.root.innerHTML = `
            <div class="mod-chrome" id="mod-chrome">
                <nav class="mod-top-nav" aria-label="Scale navigation">
                    <button type="button" class="mod-atlas-btn" id="back-home-btn" title="Return to Wave Home">⌂ Atlas</button>
                    <div class="mod-scale-strip" id="mod-scale-strip">
                        ${MODULE_CATALOG.map(
                            (m) => `
                            <a
                                href="/modules/${m.id}"
                                class="mod-scale-tab ${m.id === this.meta.id ? 'active' : ''}"
                                data-mod-id="${m.id}"
                            >${m.title}</a>`,
                        ).join('')}
                    </div>
                </nav>

                <h1 id="module-heading" class="sr-only" tabindex="-1">${this.meta.title}</h1>

                ${
                    modes.length > 0
                        ? `<div class="mod-mode-bar" role="tablist" aria-label="Simulation modes">
                            ${modes
                                .map(
                                    (m) => `
                                <button
                                    type="button"
                                    role="tab"
                                    class="mod-mode-tab"
                                    data-mode-id="${m.id}"
                                    aria-selected="${m.id === activeMode?.id}"
                                >${m.label}</button>`,
                                )
                                .join('')}
                        </div>`
                        : ''
                }

                <aside class="mod-popover mod-popover-sliders" id="mod-sliders-popover" hidden aria-label="Simulation parameters">
                    <div class="mod-popover-head">
                        <span>PARAMETERS</span>
                        <button type="button" class="mod-popover-close" data-close-drawer>×</button>
                    </div>
                    <div class="slider-stack">
                        <div class="slider-row" id="primary-slider-row">
                            <label for="param-slider" id="param-label">Parameter</label>
                            <output id="param-output" for="param-slider">—</output>
                            <input id="param-slider" type="range" min="0" max="100" step="1" value="50">
                        </div>
                        <div class="slider-row">
                            <label for="speed-slider">Simulation Rate</label>
                            <output id="speed-output" for="speed-slider">1.0×</output>
                            <input id="speed-slider" type="range" min="0.1" max="3.0" step="0.1" value="1.0">
                        </div>
                    </div>
                    <button type="button" class="hud-btn mod-reset-inline" id="mod-reset-btn">↻ Reset State</button>
                </aside>

                <aside class="mod-popover mod-popover-info" id="mod-info-popover" hidden aria-label="Physics theory and epistemic notes">
                    <div class="mod-popover-head">
                        <span>EPISTEMIC PROTOCOL</span>
                        <button type="button" class="mod-popover-close" data-close-drawer>×</button>
                    </div>
                    <div class="mod-info-body" id="mod-info-body"></div>
                    <div class="mod-symbol-section">
                        <div class="mod-section-kicker">Equation Terms</div>
                        <div class="eq-symbol-list" id="eq-symbol-list">
                            ${this.meta.symbols
                                .map(
                                    (s, idx) =>
                                        `<button type="button" class="eq-symbol-btn" data-idx="${idx}">${s.symbol}</button>`,
                                )
                                .join('')}
                        </div>
                        <div class="eq-symbol-detail" id="eq-symbol-detail" hidden></div>
                    </div>
                </aside>

                <footer class="mod-footer" id="mod-footer">
                    <div class="mod-footer-title-row">
                        <span class="mod-theory-name" id="mod-theory-name">${activeMode?.label ?? this.meta.title}</span>
                        <span class="mod-theory-year" id="mod-theory-year">${activeMode?.year ?? ''}</span>
                        <span class="tier-badge tier-${activeMode?.epistemicTier ?? this.meta.epistemicTier}" id="shell-tier-badge">
                            ${EPISTEMIC_META[activeMode?.epistemicTier ?? this.meta.epistemicTier].badge}
                        </span>
                    </div>
                    <div class="mod-eq-box">
                        <div class="mod-eq-label" id="mod-eq-label">${activeMode?.equationLabel ?? this.meta.equationLabel}</div>
                        <div class="mod-eq-math" id="mod-eq-math">${getEquationMathML(activeMode?.equationKey ?? this.meta.id)}</div>
                    </div>
                    <div class="mod-telemetry-row" id="telemetry-strip" aria-live="off"></div>
                </footer>
            </div>

            <div class="mod-orb-dock" aria-label="Simulation controls">
                <button type="button" class="mod-orb" id="orb-sliders-btn" aria-expanded="false" aria-label="Parameters" title="Parameters">
                    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="4" y1="7" x2="20" y2="7"/><circle cx="9" cy="7" r="2.2"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="15" cy="17" r="2.2"/></svg>
                </button>
                <button type="button" class="mod-orb" id="orb-info-btn" aria-expanded="false" aria-label="Theory & Epistemic Notes" title="Theory & Epistemic Notes">
                    <span class="mod-orb-glyph">ⓘ</span>
                </button>
                <button type="button" class="mod-orb" id="mod-pause-btn" aria-pressed="${this.renderer.isPaused()}" aria-label="${this.renderer.isPaused() ? 'Play' : 'Pause'}" title="Play / Pause (Space)">
                    <span class="mod-orb-glyph" id="mod-pause-glyph">${this.renderer.isPaused() ? '▶' : '❚❚'}</span>
                </button>
                <button type="button" class="mod-orb" id="mod-audio-btn" aria-pressed="${this.audio.isEnabled()}" aria-label="Toggle Audio" title="Harmonic Audio">
                    <span class="mod-orb-glyph">♪</span>
                </button>
                <button type="button" class="mod-orb" id="mod-zen-btn" aria-pressed="false" aria-label="Zen Mode (H)" title="Zen Mode (H)">
                    <span class="mod-orb-glyph">◎</span>
                </button>
            </div>
        `;

        // Scroll active module pill into view smoothly
        const activeScalePill = this.root.querySelector<HTMLElement>('.mod-scale-tab.active');
        activeScalePill?.scrollIntoView({ inline: 'center', block: 'nearest' });

        const homeBtn = this.root.querySelector<HTMLButtonElement>('#back-home-btn');
        if (homeBtn) {
            homeBtn.addEventListener('click', this.onHome);
            this.cleanups.push(() => homeBtn.removeEventListener('click', this.onHome));
        }

        // Direct in-SPA scale bar navigation
        this.root.querySelectorAll<HTMLAnchorElement>('.mod-scale-tab').forEach((link) => {
            const onNav = (e: MouseEvent) => {
                const targetId = link.dataset.modId;
                if (!targetId) return;
                e.preventDefault();
                if (targetId === this.meta.id) return;
                if (this.onSwitchModule) {
                    this.onSwitchModule(targetId);
                } else {
                    window.history.pushState({ route: 'module', moduleId: targetId }, '', `/modules/${targetId}`);
                    window.dispatchEvent(new PopStateEvent('popstate'));
                }
            };
            link.addEventListener('click', onNav);
            this.cleanups.push(() => link.removeEventListener('click', onNav));
        });

        // Drawer toggles (Sliders & Info)
        const slidersBtn = this.root.querySelector<HTMLButtonElement>('#orb-sliders-btn');
        const infoBtn = this.root.querySelector<HTMLButtonElement>('#orb-info-btn');
        const slidersPop = this.root.querySelector<HTMLElement>('#mod-sliders-popover');
        const infoPop = this.root.querySelector<HTMLElement>('#mod-info-popover');

        const syncDrawers = () => {
            const showSliders = this.openDrawer === 'sliders' && !this.zenMode;
            const showInfo = this.openDrawer === 'info' && !this.zenMode;
            if (slidersPop) slidersPop.hidden = !showSliders;
            if (infoPop) infoPop.hidden = !showInfo;
            slidersBtn?.classList.toggle('active', showSliders);
            infoBtn?.classList.toggle('active', showInfo);
            slidersBtn?.setAttribute('aria-expanded', String(showSliders));
            infoBtn?.setAttribute('aria-expanded', String(showInfo));
        };

        if (slidersBtn) {
            const onToggleSliders = () => {
                if (this.zenMode) this.setZen(false, syncDrawers);
                this.openDrawer = this.openDrawer === 'sliders' ? null : 'sliders';
                syncDrawers();
            };
            slidersBtn.addEventListener('click', onToggleSliders);
            this.cleanups.push(() => slidersBtn.removeEventListener('click', onToggleSliders));
        }

        if (infoBtn) {
            const onToggleInfo = () => {
                if (this.zenMode) this.setZen(false, syncDrawers);
                this.openDrawer = this.openDrawer === 'info' ? null : 'info';
                syncDrawers();
            };
            infoBtn.addEventListener('click', onToggleInfo);
            this.cleanups.push(() => infoBtn.removeEventListener('click', onToggleInfo));
        }

        this.root.querySelectorAll<HTMLButtonElement>('[data-close-drawer]').forEach((btn) => {
            const onClose = () => {
                this.openDrawer = null;
                syncDrawers();
            };
            btn.addEventListener('click', onClose);
            this.cleanups.push(() => btn.removeEventListener('click', onClose));
        });

        const resetBtn = this.root.querySelector<HTMLButtonElement>('#mod-reset-btn');
        if (resetBtn) {
            const onReset = () => {
                this.scene.reset?.();
                this.syncModeUi(modes);
                this.renderer.wake();
            };
            resetBtn.addEventListener('click', onReset);
            this.cleanups.push(() => resetBtn.removeEventListener('click', onReset));
        }

        const audioBtn = this.root.querySelector<HTMLButtonElement>('#mod-audio-btn');
        if (audioBtn) {
            const onAudio = () => {
                const on = this.audio.toggle();
                audioBtn.setAttribute('aria-pressed', String(on));
                audioBtn.classList.toggle('active', on);
                if (on) this.audio.setFrequency(this.meta.baseFreqHz, 0.2);
            };
            audioBtn.classList.toggle('active', this.audio.isEnabled());
            audioBtn.addEventListener('click', onAudio);
            this.cleanups.push(() => audioBtn.removeEventListener('click', onAudio));
        }

        const pauseBtn = this.root.querySelector<HTMLButtonElement>('#mod-pause-btn');
        const pauseGlyph = this.root.querySelector<HTMLElement>('#mod-pause-glyph');
        if (pauseBtn) {
            const onPause = () => this.renderer.togglePaused();
            pauseBtn.addEventListener('click', onPause);
            this.cleanups.push(() => pauseBtn.removeEventListener('click', onPause));
            this.cleanups.push(
                this.renderer.subscribePaused((paused) => {
                    pauseBtn.setAttribute('aria-pressed', String(paused));
                    pauseBtn.classList.toggle('active', paused);
                    if (pauseGlyph) pauseGlyph.textContent = paused ? '▶' : '❚❚';
                    this.updateTelemetry();
                }),
            );
        }

        const zenBtn = this.root.querySelector<HTMLButtonElement>('#mod-zen-btn');
        if (zenBtn) {
            const onZen = () => this.setZen(!this.zenMode, syncDrawers);
            zenBtn.addEventListener('click', onZen);
            this.cleanups.push(() => zenBtn.removeEventListener('click', onZen));
        }

        const onKey = (e: KeyboardEvent) => {
            if (e.target instanceof HTMLInputElement) return;
            if (e.key.toLowerCase() === 'h') {
                this.setZen(!this.zenMode, syncDrawers);
            } else if (e.key === 'Escape' && this.openDrawer !== null) {
                this.openDrawer = null;
                syncDrawers();
            }
        };
        window.addEventListener('keydown', onKey);
        this.cleanups.push(() => window.removeEventListener('keydown', onKey));

        // Accessible mode tabs with ArrowLeft/ArrowRight roving focus
        const tabButtons = Array.from(this.root.querySelectorAll<HTMLButtonElement>('.mod-mode-tab'));
        tabButtons.forEach((btn, idx) => {
            const activate = () => {
                const id = btn.dataset.modeId;
                if (!id) return;
                this.scene.setMode?.(id);
                this.syncModeUi(modes);
                this.renderer.wake();
            };
            const onKeyDown = (e: KeyboardEvent) => {
                if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    tabButtons[(idx + 1) % tabButtons.length]?.focus();
                } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    tabButtons[(idx - 1 + tabButtons.length) % tabButtons.length]?.focus();
                }
            };
            btn.addEventListener('click', activate);
            btn.addEventListener('keydown', onKeyDown);
            this.cleanups.push(() => {
                btn.removeEventListener('click', activate);
                btn.removeEventListener('keydown', onKeyDown);
            });
        });

        const paramSlider = this.root.querySelector<HTMLInputElement>('#param-slider');
        const paramOutput = this.root.querySelector<HTMLOutputElement>('#param-output');
        if (paramSlider && paramOutput) {
            const onParam = () => {
                const val = Number(paramSlider.value);
                const mode = this.findActiveMode(modes);
                const dec = mode?.slider.decimals ?? 0;
                const unit = mode?.slider.unit ?? '';
                paramOutput.textContent = `${val.toFixed(dec)}${unit}`;
                this.scene.setParam?.(val);
                this.updateTelemetry();
                this.renderer.wake();
            };
            paramSlider.addEventListener('input', onParam);
            this.cleanups.push(() => paramSlider.removeEventListener('input', onParam));
        }

        const speedSlider = this.root.querySelector<HTMLInputElement>('#speed-slider');
        const speedOutput = this.root.querySelector<HTMLOutputElement>('#speed-output');
        if (speedSlider && speedOutput) {
            const onSpeed = () => {
                const v = Number(speedSlider.value);
                speedOutput.textContent = `${v.toFixed(1)}×`;
                this.scene.setTimeScale?.(v);
                this.renderer.wake();
            };
            speedSlider.addEventListener('input', onSpeed);
            this.cleanups.push(() => speedSlider.removeEventListener('input', onSpeed));
        }

        const detail = this.root.querySelector<HTMLElement>('#eq-symbol-detail');
        this.root.querySelectorAll<HTMLButtonElement>('.eq-symbol-btn').forEach((btn) => {
            const onSymbolClick = () => {
                const sym = this.meta.symbols[Number(btn.dataset.idx)];
                if (!sym || !detail) return;
                detail.hidden = false;
                detail.innerHTML = `<strong>${sym.symbol} — ${sym.name}</strong><br>${sym.meaning}${sym.unit ? ` <em>(${sym.unit})</em>` : ''}`;
            };
            btn.addEventListener('click', onSymbolClick);
            this.cleanups.push(() => btn.removeEventListener('click', onSymbolClick));
        });

        this.syncModeUi(modes);
        this.telemetryTimer = window.setInterval(() => {
            if (!document.hidden && !this.renderer.isPaused()) {
                this.updateTelemetry();
            }
        }, 120);
        this.cleanups.push(() => window.clearInterval(this.telemetryTimer));
    }

    private setZen(next: boolean, syncDrawers: () => void): void {
        this.zenMode = next;
        const chrome = this.root.querySelector<HTMLElement>('#mod-chrome');
        const zenBtn = this.root.querySelector<HTMLButtonElement>('#mod-zen-btn');
        if (chrome) {
            chrome.classList.toggle('zen-hidden', this.zenMode);
            chrome.inert = this.zenMode;
        }
        zenBtn?.setAttribute('aria-pressed', String(this.zenMode));
        zenBtn?.classList.toggle('active', this.zenMode);
        syncDrawers();
    }

    private findActiveMode(modes: ModeSpec[]): ModeSpec | undefined {
        const activeId = this.scene.getActiveModeId?.();
        return modes.find((m) => m.id === activeId) ?? modes[0];
    }

    private syncModeUi(modes: ModeSpec[]): void {
        const mode = this.findActiveMode(modes);
        if (!mode) return;

        this.root.querySelectorAll<HTMLButtonElement>('.mod-mode-tab').forEach((btn) => {
            btn.setAttribute('aria-selected', String(btn.dataset.modeId === mode.id));
        });

        const nameEl = this.root.querySelector<HTMLElement>('#mod-theory-name');
        const yearEl = this.root.querySelector<HTMLElement>('#mod-theory-year');
        const badgeEl = this.root.querySelector<HTMLElement>('#shell-tier-badge');
        const eqLabelEl = this.root.querySelector<HTMLElement>('#mod-eq-label');
        const eqMathEl = this.root.querySelector<HTMLElement>('#mod-eq-math');

        if (nameEl) nameEl.textContent = mode.label;
        if (yearEl) yearEl.textContent = mode.year;
        if (badgeEl) {
            const tierMeta = EPISTEMIC_META[mode.epistemicTier];
            badgeEl.className = `tier-badge tier-${mode.epistemicTier}`;
            badgeEl.textContent = tierMeta.badge;
        }
        if (eqLabelEl) eqLabelEl.textContent = mode.equationLabel;
        if (eqMathEl) eqMathEl.innerHTML = getEquationMathML(mode.equationKey);

        const infoBody = this.root.querySelector<HTMLElement>('#mod-info-body');
        if (infoBody) {
            infoBody.innerHTML = `
                <p class="mode-summary">${mode.summary}</p>
                <div class="mode-caveat"><strong>Physical Boundary:</strong> ${mode.caveat}</div>
                <div class="mode-metaphor">
                    <span class="tier-badge tier-waveism_metaphor">WAVEISM METAPHOR</span>
                    <p>${mode.waveismBridge}</p>
                </div>
                <details class="mode-sources">
                    <summary>Primary Sources (${mode.sources.length})</summary>
                    <ul>${mode.sources.map((s) => `<li>${s}</li>`).join('')}</ul>
                </details>
            `;
        }

        const label = this.root.querySelector<HTMLLabelElement>('#param-label');
        const slider = this.root.querySelector<HTMLInputElement>('#param-slider');
        const output = this.root.querySelector<HTMLOutputElement>('#param-output');
        if (label && slider && output) {
            label.textContent = mode.slider.label;
            slider.min = String(mode.slider.min);
            slider.max = String(mode.slider.max);
            slider.step = String(mode.slider.step);
            slider.value = String(mode.slider.defaultValue);
            output.textContent = `${mode.slider.defaultValue.toFixed(mode.slider.decimals)}${mode.slider.unit}`;
        }

        this.updateTelemetry();
    }

    private updateTelemetry(): void {
        const strip = this.root.querySelector<HTMLElement>('#telemetry-strip');
        if (!strip) return;
        const items = this.scene.getTelemetry?.() ?? [];
        strip.innerHTML = items
            .map(
                (it) =>
                    `<span class="mod-fact"><span class="mod-fact-dot"></span><em>${it.label}</em> <strong>${it.value}</strong></span>`,
            )
            .join('');
    }

    dispose(): void {
        for (const fn of this.cleanups) fn();
        this.cleanups.length = 0;
        this.root.innerHTML = '';
    }
}
