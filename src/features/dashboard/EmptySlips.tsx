/** Blank slips held by a paper clip: the drawer before anything is in it. */
export function EmptySlips() {
  return (
    <svg viewBox="0 0 176 128" className="h-32 w-44" aria-hidden="true" fill="none">
      <g stroke="var(--color-track)" fill="var(--color-card)">
        <rect x="42" y="30" width="104" height="80" rx="6" transform="rotate(6 94 70)" />
        <rect x="34" y="28" width="104" height="80" rx="6" transform="rotate(-3 86 68)" />
        <rect x="36" y="28" width="104" height="80" rx="6" />
      </g>
      <g stroke="var(--color-track)" strokeWidth="3" strokeLinecap="round">
        <path d="M52 64h64M52 76h72M52 88h40" />
      </g>
      <path
        d="M68 26v24a7 7 0 0 1-14 0V22a5 5 0 0 1 10 0v26a2 2 0 0 1-4 0V26"
        stroke="var(--color-moss)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
