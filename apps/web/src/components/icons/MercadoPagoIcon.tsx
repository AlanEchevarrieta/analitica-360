import type { SVGProps } from 'react';

export function MercadoPagoIcon({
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
      <ellipse cx="12" cy="12" rx="9.5" ry="7"/>
      <path d="M7.5 13l2-2.5L12 13l2.5-2.5 2 2.5"/>
    </svg>
  );
}
