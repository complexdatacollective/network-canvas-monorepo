import { describe, expect, it } from 'vitest';

import { protocolColor } from '../protocolColor.ts';

describe('protocolColor', () => {
  it('maps sequence names onto shared theme variables', () => {
    expect(protocolColor('node-color-seq-3')).toBe('var(--node-3)');
    expect(protocolColor('edge-color-seq-1')).toBe('var(--edge-1)');
    expect(protocolColor('ord-color-seq-8')).toBe('var(--ord-8)');
    expect(protocolColor('cat-color-seq-4')).toBe('var(--cat-4)');
  });

  it('derives dark sequence variants via relative color syntax', () => {
    expect(protocolColor('node-color-seq-3', { dark: true })).toBe(
      'oklch(from var(--node-3) calc(l - 0.05) c h)',
    );
  });
});
