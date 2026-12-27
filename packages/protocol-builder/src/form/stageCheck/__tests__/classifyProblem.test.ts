import { describe, expect, it } from 'vitest';

import { placeAt } from '../classifyProblem.ts';

describe('the part of the protocol that a problem is in', () => {
  it.each([
    [['codebook', 'ego', 'variables'], 'codebookEgo'],
    [['codebook', 'interview', 'dynamicAttributes'], 'codebookInterview'],
    [['codebook', 'interview'], 'codebookInterview'],
    [['codebook'], 'settings'],
  ])('%j is in %s', (path, kind) => {
    expect(placeAt(path, {}).kind).toBe(kind);
  });
});
