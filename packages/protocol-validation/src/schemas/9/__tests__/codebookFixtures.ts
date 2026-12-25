import { withFinishStage } from '../../../__tests__/finishStage.ts';
import { testTypeId, withTestCodebookIds } from '../../../__tests__/testIds.ts';
import { withDefaultNodeLabel } from '../../../testing/fixtures.ts';
import { createBaseProtocol } from '../../../utils/test-utils.ts';
import { ProtocolSchemaV9 } from '../schema.ts';

/**
 * Fixtures for the tests of a codebook entity type's definitions: the base
 * protocol, whose person type has the starting Label (or `person.label`), with
 * `person`, `knows`
 * and `ego` written over its person type, its "knows" edge type and the
 * participant, with `interview` as its interview's definitions, and with
 * `stages` in place of its stages.
 */
export const protocolWithDefinitions = ({
  person = {},
  knows = {},
  ego = {},
  interview,
  stages,
  locales = ['en'],
}: Readonly<{
  person?: Readonly<Record<string, unknown>>;
  knows?: Readonly<Record<string, unknown>>;
  ego?: Readonly<Record<string, unknown>>;
  interview?: Readonly<Record<string, unknown>> | undefined;
  stages?: readonly unknown[];
  locales?: readonly string[];
}> = {}) => {
  const base = createBaseProtocol();
  return withFinishStage(
    withTestCodebookIds({
      ...base,
      localization: { defaultLocale: locales[0] ?? 'en', locales },
      codebook: {
        ...base.codebook,
        node: {
          ...base.codebook.node,
          // A Label of the test's own replaces the starting Label, and the
          // test's own conditions and functions replace the ones it reads.
          person:
            'label' in person
              ? { ...base.codebook.node.person, ...person }
              : withDefaultNodeLabel({
                  ...base.codebook.node.person,
                  ...person,
                }),
        },
        edge: {
          ...base.codebook.edge,
          knows: { ...base.codebook.edge.knows, ...knows },
        },
        ego: { ...base.codebook.ego, ...ego },
        ...(interview !== undefined && { interview }),
      },
      stages: stages ?? base.stages,
    }),
  );
};

/** The id that the person type has in `protocolWithDefinitions`. */
export const PERSON = testTypeId('person');
/** The id that the "knows" edge type has in `protocolWithDefinitions`. */
export const KNOWS = testTypeId('knows');

/**
 * A use of the "Add" function that adds the values that `values` name, or 1 to
 * the only one.
 */
export const sumOf = (...values: readonly string[]) => ({
  function: 'add',
  values:
    values.length === 1
      ? [{ value: values[0] }, { number: 1 }]
      : values.map((value) => ({ value })),
});

/** The problems that the protocol's check finds, each path joined by dots. */
export const problemsOf = (protocol: unknown) => {
  const result = ProtocolSchemaV9.safeParse(protocol);
  return result.success
    ? []
    : result.error.issues.map(({ path, message }) => ({
        path: path.join('.'),
        message,
      }));
};
