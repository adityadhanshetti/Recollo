/** The paper clip from the app icon. */
export function ClipMark({ className }: { className?: string }) {
  return (
    <svg viewBox="176 102 160 314" className={className} aria-hidden="true">
      <path
        d="M322 178v158a66 66 0 0 1-132 0V160a44 44 0 0 1 88 0v168a22 22 0 0 1-44 0V178"
        fill="none"
        stroke="currentColor"
        strokeWidth="26"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
