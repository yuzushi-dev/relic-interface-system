// @vitest-environment node
import { expect, it } from 'vitest';

it('imports without a DOM', async () => {
  expect(typeof document).toBe('undefined');
  await import('../src/index.js');
  const { defineRisElements } = await import('../src/core/elements.js');
  defineRisElements();
});
