import type { SVGProps } from 'react';

export function WhatsAppIcon({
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
      <path d="M3 21l1.7-3.8A9 9 0 1 1 8 20.1z"/>
      <path d="M9.5 9a.5.5 0 0 1 .5-.5h1l1 2-1 1a6 6 0 0 0 2.5 2.5l1-1 2 1v1a.5.5 0 0 1-.5.5A7.5 7.5 0 0 1 9 9.5z"/>
    </svg>
  );
}
