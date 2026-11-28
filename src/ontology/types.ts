export type EpistemicTier = 'established' | 'open_question' | 'waveism_metaphor';

export type ScaleRegime = 'quantum' | 'emergence' | 'cosmic';

export interface EquationSymbol {
    symbol: string;
    name: string;
    meaning: string;
    unit?: string;
}

export interface SliderSpec {
    label: string;
    min: number;
    max: number;
    step: number;
    defaultValue: number;
    unit: string;
    decimals: number;
}

export interface ModeSpec {
    id: string;
    label: string;
    year: string;
    epistemicTier: EpistemicTier;
    equationKey: string;
    equationLabel: string;
    summary: string;
    caveat: string;
    waveismBridge: string;
    slider: SliderSpec;
    sources: string[];
}

export interface TelemetryItem {
    label: string;
    value: string;
}

export interface ModuleMeta {
    id: string;
    title: string;
    subtitle: string;
    question: string;
    regime: ScaleRegime;
    scaleLabel: string;
    scaleOrder: number;
    epistemicTier: EpistemicTier;
    equationLatex: string;
    equationLabel: string;
    accentHex: string;
    baseFreqHz: number;
    legacyHref: string;
    ported: boolean;
    summary: string;
    symbols: EquationSymbol[];
}

export interface RegimeMeta {
    id: ScaleRegime;
    title: string;
    rangeLabel: string;
    accentHex: string;
    description: string;
}

export interface EpistemicMeta {
    tier: EpistemicTier;
    badge: string;
    title: string;
    description: string;
    colorHex: string;
}
