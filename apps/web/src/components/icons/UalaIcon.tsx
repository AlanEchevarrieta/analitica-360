import type { SVGProps } from 'react';

export function UalaIcon({
  'aria-label': ariaLabel,
  ...props
}: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      {...props}
    >
      <rect x="3" y="5" width="18" height="14" rx="3"/>
      <path d="M9 10v2.5a3 3 0 0 0 6 0V10"/>
      <path d="M16 9l1-1"/>
    </svg>
  );
}
