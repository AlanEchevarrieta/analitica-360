import type { SVGProps } from 'react';

export function StripeIcon({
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
      <rect x="4" y="3" width="16" height="18" rx="3"/>
      <path d="M14.5 9c-.8-.6-1.8-.8-2.7-.6-1.1.2-1.8.8-1.8 1.7 0 2 5 1.3 5 3.9 0 1.1-.9 2-2.4 2.2-1 .2-2.1 0-3-.5"/>
    </svg>
  );
}
