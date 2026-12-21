'use client';

import type { SVGProps } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import { isDecorativeIcon } from './isDecorativeIcon';

const messages = defineMessages({
  title: {
    id: 'frescoUi.icon.success',
    defaultMessage: 'Success',
    description: 'Accessible name (SVG title) of the success icon.',
  },
});

export default function Icon(props: SVGProps<SVGSVGElement>) {
  const intl = useAppIntl();
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" {...props}>
      {isDecorativeIcon(props) ? null : (
        <title>{intl.formatMessage(messages.title)}</title>
      )}
      <g data-icon-part="ribbons">
        <path
          className="fill-slate-blue"
          d="M50.57 105.66 39.2 171.83 70 158.06 90 180l10.88-63.3z"
        />
        <path
          className="fill-slate-blue-dark"
          d="m129.43 105.66 11.37 66.17-30.8-13.77L90 180l-10.88-63.3z"
        />
      </g>
      <g data-icon-part="badge" className="origin-center transform-fill">
        <circle
          fill="var(--alert-icon-body, oklch(var(--platinum)))"
          cx="90"
          cy="76"
          r="58"
        />
        <path
          fill="var(--alert-icon-body-shade, oklch(var(--platinum--dark)))"
          d="M131.01 34.99 48.99 117.01a58 58 0 0 0 82.02-82.02z"
        />
        <g data-icon-part="tick" className="origin-center transform-fill">
          <path
            stroke="var(--alert-icon-tick-shade, oklch(var(--sea-green--dark)))"
            d="m65.58 79.14 18.23 18.23"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="14"
          />
          <path
            stroke="var(--alert-icon-tick, oklch(var(--sea-green)))"
            d="m83.81 97.37 30.61-30.61"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="14"
          />
        </g>
      </g>
    </svg>
  );
}
