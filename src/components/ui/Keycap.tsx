export function Keycap({ children }: { children: string }) {
  return (
    <kbd className="inline-grid h-5 min-w-5 place-items-center rounded-[4px] border border-line bg-raised px-1 font-sans text-xs text-soft">
      {children}
    </kbd>
  );
}
