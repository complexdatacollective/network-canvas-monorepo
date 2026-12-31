import assert from 'node:assert/strict';

import { test } from 'vitest';

import { compiledOutputProblems } from './verify-publish-exports.mjs';

const RUNTIME = 'import { c } from "react/compiler-runtime";';
const PLAIN = ['dist/typography/Heading.js', 'import * as React from "react";'];

test('a build that did not run the React Compiler is refused', () => {
  const problems = compiledOutputProblems([
    PLAIN,
    ['dist/Button.js', '"use client";\nimport * as React from "react";'],
  ]);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /did not run the React Compiler/);
});

test('a compiled module that a server component can render is refused', () => {
  const problems = compiledOutputProblems([
    ['dist/Button.js', `"use client";\n${RUNTIME}`],
    ['dist/Badge.js', RUNTIME],
  ]);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /dist\/Badge\.js/);
});

test('compiled client modules beside uncompiled shared ones are accepted', () => {
  assert.deepEqual(
    compiledOutputProblems([
      PLAIN,
      ['dist/Button.js', `'use client';\n${RUNTIME}`],
    ]),
    [],
  );
});
