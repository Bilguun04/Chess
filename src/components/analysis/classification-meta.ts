import { CLASSIFICATION_SYMBOLS } from '../../engine/classification.ts';
import type { MoveClassification } from '../../types/analysis.ts';

export interface ClassificationMeta {
  label: string;
  symbol: string;
  /** Text color, for symbols next to moves. */
  text: string;
  /** Badge background and text. */
  badge: string;
  /** Hex color for the board and the graph. */
  hex: string;
}

/**
 * How each classification is shown. Every one carries a text label and a symbol, so
 * color is never the only signal. Badge and text colors meet WCAG AA contrast (4.5:1).
 */
export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    label: 'Brilliant',
    symbol: CLASSIFICATION_SYMBOLS.brilliant,
    text: 'text-cyan-700',
    badge: 'bg-cyan-700 text-white',
    hex: '#0891b2',
  },
  great: {
    label: 'Great',
    symbol: CLASSIFICATION_SYMBOLS.great,
    text: 'text-indigo-700',
    badge: 'bg-indigo-600 text-white',
    hex: '#4f46e5',
  },
  best: {
    label: 'Best',
    symbol: CLASSIFICATION_SYMBOLS.best,
    text: 'text-emerald-700',
    badge: 'bg-emerald-700 text-white',
    hex: '#059669',
  },
  excellent: {
    label: 'Excellent',
    symbol: CLASSIFICATION_SYMBOLS.excellent,
    text: 'text-emerald-700',
    badge: 'bg-emerald-100 text-emerald-900',
    hex: '#34d399',
  },
  good: {
    label: 'Good',
    symbol: CLASSIFICATION_SYMBOLS.good,
    text: 'text-stone-600',
    badge: 'bg-stone-200 text-stone-800',
    hex: '#a8a29e',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    symbol: CLASSIFICATION_SYMBOLS.inaccuracy,
    text: 'text-amber-700',
    badge: 'bg-amber-400 text-amber-950',
    hex: '#f59e0b',
  },
  mistake: {
    label: 'Mistake',
    symbol: CLASSIFICATION_SYMBOLS.mistake,
    text: 'text-orange-700',
    badge: 'bg-orange-700 text-white',
    hex: '#ea580c',
  },
  blunder: {
    label: 'Blunder',
    symbol: CLASSIFICATION_SYMBOLS.blunder,
    text: 'text-red-700',
    badge: 'bg-red-600 text-white',
    hex: '#dc2626',
  },
};

/** Display order, best first. */
export const CLASSIFICATION_ORDER: readonly MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'blunder',
];
