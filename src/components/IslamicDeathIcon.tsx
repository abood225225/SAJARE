/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

interface IslamicDeathIconProps {
  className?: string;
}

/**
 * Islamic arched tombstone silhouette with flanked side pillars and an engraved crescent & star cutout.
 */
export const IslamicDeathIcon: React.FC<IslamicDeathIconProps> = ({
  className = 'w-4 h-4 shrink-0',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    {/* Central pointed-arch tombstone with cutout crescent & 5-point star */}
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M 6.8 7.2 Q 6.8 3.9 12 2.0 Q 17.2 3.9 17.2 7.2 L 17.2 21.0 Q 17.2 21.8 16.4 21.8 L 7.6 21.8 Q 6.8 21.8 6.8 21.0 Z M 11.43 7.61 A 3.1 3.1 0 1 0 13.89 12.89 A 2.95 2.95 0 0 1 11.43 7.61 Z M 13.6 7.65 L 13.98 8.67 L 15.07 8.72 L 14.22 9.40 L 14.51 10.45 L 13.6 9.85 L 12.69 10.45 L 12.98 9.40 L 12.13 8.72 L 13.22 8.67 Z"
    />
    {/* Left flanking shoulder pillar */}
    <rect x="3.1" y="11.2" width="2.8" height="10.4" rx="1.2" />
    {/* Right flanking shoulder pillar */}
    <rect x="18.1" y="11.2" width="2.8" height="10.4" rx="1.2" />
  </svg>
);

export default IslamicDeathIcon;
