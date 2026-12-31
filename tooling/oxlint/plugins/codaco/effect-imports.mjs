// Adapted from oxlint-plugin-t3code (MIT; see LICENSE in this directory).

/** The variable that an identifier refers to, from the nearest scope that has it. */
export const findVariable = (sourceCode, identifier) => {
  let scope = sourceCode.getScope(identifier);
  while (scope !== null) {
    const variable = scope.set.get(identifier.name);
    if (variable !== undefined) return variable;
    scope = scope.upper;
  }
  return undefined;
};

/** `"Effect"` for an identifier imported from `effect/Effect` or `effect`. */
export const importedEffectModule = (sourceCode, identifier) => {
  for (const def of findVariable(sourceCode, identifier)?.defs ?? []) {
    if (
      def.type !== 'ImportBinding' ||
      def.parent?.type !== 'ImportDeclaration'
    ) {
      continue;
    }
    const source = def.parent.source.value;
    if (source !== 'effect' && !source.startsWith('effect/')) continue;
    if (def.node.type === 'ImportNamespaceSpecifier') {
      return source.slice(source.lastIndexOf('/') + 1);
    }
    if (def.node.type === 'ImportSpecifier') {
      return def.node.imported.name ?? def.node.imported.value;
    }
  }
  return undefined;
};

/** The member name of `Module.member`, when `Module` is that Effect module. */
export const effectMemberName = (sourceCode, node, module) => {
  if (
    node.type !== 'MemberExpression' ||
    node.computed ||
    node.object.type !== 'Identifier' ||
    node.property.type !== 'Identifier'
  ) {
    return undefined;
  }
  return importedEffectModule(sourceCode, node.object) === module
    ? node.property.name
    : undefined;
};

/** The member name of a `Module.member(...)` call, when `Module` is that Effect module. */
export const effectCallName = (sourceCode, node, module) =>
  node.type === 'CallExpression'
    ? effectMemberName(sourceCode, node.callee, module)
    : undefined;

const isPipeCall = (node) => {
  if (node?.type !== 'CallExpression') return false;
  const { callee } = node;
  return (
    (callee.type === 'Identifier' && callee.name === 'pipe') ||
    (callee.type === 'MemberExpression' &&
      !callee.computed &&
      callee.property.type === 'Identifier' &&
      callee.property.name === 'pipe')
  );
};

/** The step directly before `step` in the `pipe` call that it is an argument of. */
export const previousPipeStep = (step) => {
  const pipe = step.parent;
  if (!isPipeCall(pipe)) return undefined;
  const index = pipe.arguments.indexOf(step);
  return index > 0 ? pipe.arguments[index - 1] : undefined;
};

/** The steps that run after `node`, as later `pipe` arguments or as arguments of its own `.pipe(...)`. */
export const laterPipeSteps = (node) => {
  const { parent } = node;
  if (isPipeCall(parent)) {
    const index = parent.arguments.indexOf(node);
    if (index >= 0) return parent.arguments.slice(index + 1);
  }
  if (
    parent?.type === 'MemberExpression' &&
    parent.object === node &&
    isPipeCall(parent.parent)
  ) {
    return parent.parent.arguments;
  }
  return [];
};
