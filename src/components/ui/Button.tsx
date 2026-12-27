import type { ButtonHTMLAttributes } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  isPrimary?: boolean;
  /** A square button that holds only an icon. Give it an `aria-label`. */
  isIcon?: boolean;
}

export function Button({ isPrimary, isIcon, className = "", ...props }: ButtonProps) {
  const look = isPrimary ? "bg-moss text-on-moss hover:opacity-90" : "border border-line hover:bg-raised";
  return (
    <button
      type="button"
      className={`flex h-9 flex-none items-center justify-center gap-2 rounded-lg ${isIcon ? "w-9" : "px-4"} font-medium transition-[background-color,opacity,transform] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${look} ${className}`}
      {...props}
    />
  );
}
