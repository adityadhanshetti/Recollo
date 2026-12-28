/** A magpie with a slip in its beak: it collects what you copy. The app icon shows the same bird. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 9 64 54" className={className} aria-hidden="true">
      <path fill="var(--logo-slip)" d="M50.6 25.6 61 27.200a2.300 2.300 0 0 1 1.900 2.600l-1.700 11.200a2.300 2.300 0 0 1-2.600 1.900l-8.900-1.400a2.300 2.300 0 0 1-1.900-2.600l1.700-11.700Z" />
      <path fill="var(--logo-bird)" d="M21.500 23a12.500 12.500 0 0 1 24.200-4.300L58.600 24a1.250 1.250 0 0 1-.3 2.400L46.300 29C45.500 42 38 51 26 51h-5L6.300 61.300a2 2 0 0 1-2.900-.5L1.200 57.200a2 2 0 0 1 .4-2.500L15.500 41c4-4.500 6-10 6-18Z" />
      <path fill="var(--logo-belly)" d="M44.600 33.500C42.700 42 36.500 47.100 27.500 47.100c-1.600 0-2-1.600-.9-2.600C30.400 41 32.500 38 33.200 33.900c.2-1.300 1-2 2.200-2.200l7.200-.9c1.600-.2 2.400.9 2 2.700Z" />
      <circle cx="36.5" cy="20.5" r="2.6" fill="var(--logo-belly)" />
    </svg>
  );
}
