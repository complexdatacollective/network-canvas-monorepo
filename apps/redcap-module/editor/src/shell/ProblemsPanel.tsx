import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { StageSummary } from '@codaco/protocol-builder/state/hooks';

import { locateProblem, type ProblemTarget } from './problemTarget.ts';
import { SECTIONS } from './sections.tsx';
import { stageLabel } from './stageLabel.ts';
import type {
  ProtocolValidation,
  ValidationIssue,
} from './useProtocolValidation.ts';

const SENTENCES: Readonly<Record<string, string>> = {
  invalid_type: 'A value is the wrong kind.',
  invalid_value: 'A value is not one of the choices allowed here.',
  invalid_format: 'A value is not written the way it needs to be.',
  invalid_union: 'A value fits none of the forms allowed here.',
  too_big: 'A value is more than is allowed here.',
  too_small: 'A value is less than is needed here.',
  not_multiple_of: 'A number is not one of the steps allowed here.',
  unrecognized_keys: 'There are settings here that do not belong.',
  invalid_key: 'An entry here is named in a way that is not allowed.',
  invalid_element: 'An entry here is not allowed.',
};

function sentence(issue: ValidationIssue): string {
  if (issue.kind === 'unassembled')
    return 'The protocol could not be put together to be checked.';
  if (issue.kind === 'release' || issue.code === 'custom') return issue.message;
  if (issue.absent) return 'Something required is missing.';
  return SENTENCES[issue.code] ?? 'Something here is not valid.';
}

function location(
  target: ProblemTarget,
  stages: readonly StageSummary[],
): string | undefined {
  if (target.kind === 'section')
    return SECTIONS.find((entry) => entry.id === target.section)?.label;
  if (target.kind !== 'stage') return undefined;
  const index = stages.findIndex((stage) => stage.id === target.stageId);
  const stage = stages[index];
  return stage === undefined ? undefined : stageLabel(stage, index);
}

export default function ProblemsPanel({
  validation,
  stages,
  onSelectProblem,
}: Readonly<{
  validation: ProtocolValidation;
  stages: readonly StageSummary[];
  onSelectProblem: (target: ProblemTarget) => void;
}>) {
  return (
    <section aria-labelledby="problems-heading">
      <Heading id="problems-heading" level="h2">
        Problems
      </Heading>
      {validation.status === 'pending' && (
        <Paragraph>Checking this protocol…</Paragraph>
      )}
      {validation.status === 'unreadable' && (
        <Paragraph>
          Part of this protocol could not be read, so it has not been checked.
        </Paragraph>
      )}
      {validation.status === 'valid' && (
        <Paragraph>
          No problems. Interviews can use this protocol once it is published.
        </Paragraph>
      )}
      {validation.status === 'invalid' && (
        <>
          <Paragraph>
            Interviews cannot use the protocol until these are fixed.
          </Paragraph>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {validation.issues.map((issue, index) => {
              const target = locateProblem(
                issue.path,
                stages,
                issue.kind === 'unassembled' ? undefined : issue.objectId,
              );
              const where = location(target, stages);
              return (
                <li key={`${issue.path.join('.')}-${index}`}>
                  <button
                    type="button"
                    className="focusable w-full rounded px-2 py-1 text-start"
                    onClick={() => onSelectProblem(target)}
                  >
                    <span className="block">{sentence(issue)}</span>
                    {where !== undefined && (
                      <span className="block text-xs opacity-70">{where}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
