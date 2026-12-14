import type { ReactNode } from 'react';

interface MoveNavigationProps {
  ply: number;
  lastPly: number;
  onFirst: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onLast: () => void;
  onFlip: () => void;
}

/** Inline icons: text glyphs such as ⏮ render as color emoji on some phones. */
const ICONS = {
  flip: 'M7 4v14M7 18l-3-3M7 18l3-3M17 20V6M17 6l-3 3M17 6l3 3',
  first: 'M6 5v14M18 6l-8 6 8 6',
  previous: 'M15 6l-6 6 6 6',
  next: 'M9 6l6 6-6 6',
  last: 'M18 5v14M6 6l8 6-8 6',
} as const;

function Icon({ path }: { path: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

function NavButton({
  label,
  onClick,
  disabled = false,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 flex-1 items-center justify-center rounded-md bg-stone-200 text-stone-800 hover:bg-stone-300 disabled:opacity-40 disabled:hover:bg-stone-200"
    >
      {children}
    </button>
  );
}

/** Large touch targets; the same actions are on the arrow, Home and End keys. */
export function MoveNavigation({
  ply,
  lastPly,
  onFirst,
  onPrevious,
  onNext,
  onLast,
  onFlip,
}: MoveNavigationProps) {
  const atStart = ply === 0;
  const atEnd = ply === lastPly;
  return (
    <div className="flex gap-2" role="group" aria-label="Move navigation">
      <NavButton label="Flip board" onClick={onFlip}>
        <Icon path={ICONS.flip} />
      </NavButton>
      <NavButton label="First move" onClick={onFirst} disabled={atStart}>
        <Icon path={ICONS.first} />
      </NavButton>
      <NavButton label="Previous move" onClick={onPrevious} disabled={atStart}>
        <Icon path={ICONS.previous} />
      </NavButton>
      <NavButton label="Next move" onClick={onNext} disabled={atEnd}>
        <Icon path={ICONS.next} />
      </NavButton>
      <NavButton label="Last move" onClick={onLast} disabled={atEnd}>
        <Icon path={ICONS.last} />
      </NavButton>
    </div>
  );
}
