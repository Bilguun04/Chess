import { useId, useState } from 'react';
import { ANALYSIS_PRESETS } from '../../engine/config.ts';
import type { AnalysisStatus } from '../../hooks/useAnalysis.ts';
import type { AnalysisDepthPreset, AnalysisProgress as Progress } from '../../types/analysis.ts';

interface AnalysisProgressProps {
  status: AnalysisStatus;
  progress: Progress | null;
  preset: AnalysisDepthPreset;
  error: string | null;
  onStart: (preset: AnalysisDepthPreset) => void;
  onCancel: () => void;
}

const PRESET_LABELS: Record<AnalysisDepthPreset, string> = {
  quick: 'Quick',
  standard: 'Standard',
  deep: 'Deep',
};

const PRESETS = Object.keys(ANALYSIS_PRESETS) as AnalysisDepthPreset[];

/** Progress while the engine runs; preset choice and (re)start otherwise. */
export function AnalysisProgress({
  status,
  progress,
  preset,
  error,
  onStart,
  onCancel,
}: AnalysisProgressProps) {
  const [selected, setSelected] = useState(preset);
  const selectId = useId();

  if (status === 'running') {
    const completed = progress?.completed ?? 0;
    const total = progress?.total ?? 1;
    const percent = Math.round((completed / total) * 100);
    return (
      <section aria-label="Analysis progress" className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span>
            Analyzing ({PRESET_LABELS[preset]}, depth {ANALYSIS_PRESETS[preset].depth})…{' '}
            <span className="tabular-nums text-stone-500">
              {completed}/{total} positions
            </span>
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-100"
          >
            Cancel
          </button>
        </div>
        <div
          role="progressbar"
          aria-label="Analysis progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-2 overflow-hidden rounded-full bg-stone-200"
        >
          <div
            className="h-full bg-cyan-600 transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${String(percent)}%` }}
          />
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Analysis" className="space-y-2">
      {status === 'cancelled' && <p className="text-sm text-stone-600">Analysis cancelled.</p>}
      {status === 'error' && error && (
        <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-800">
          {error}
        </p>
      )}
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onStart(selected);
        }}
      >
        <label htmlFor={selectId} className="text-sm text-stone-600">
          Depth
        </label>
        <select
          id={selectId}
          value={selected}
          onChange={(event) => {
            setSelected(event.target.value as AnalysisDepthPreset);
          }}
          className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
        >
          {PRESETS.map((name) => (
            <option key={name} value={name}>
              {PRESET_LABELS[name]} ({ANALYSIS_PRESETS[name].depth})
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="ml-auto rounded-md bg-stone-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-stone-700"
        >
          {status === 'done' ? 'Re-analyze' : 'Analyze'}
        </button>
      </form>
    </section>
  );
}
