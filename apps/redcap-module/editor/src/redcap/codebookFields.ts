import {
  buildPlan,
  type VariablePlan,
} from '../../../host/src/redcap/perTypeInstruments.ts';
import type { MappableProtocol } from '../../../host/src/redcap/storageDesign.ts';
import type { Names } from './names.ts';

export type EntityKey = string;

export type CodebookFieldNames = Readonly<{
  instruments: ReadonlyMap<EntityKey, string>;
  fields: ReadonlyMap<EntityKey, ReadonlyMap<string, readonly string[]>>;
}>;

export const entityKey = (
  subject: Readonly<
    { entity: 'ego' } | { entity: 'node' | 'edge'; type: string }
  >,
): EntityKey =>
  subject.entity === 'ego' ? 'ego' : `${subject.entity}:${subject.type}`;

function columnsOf(variable: VariablePlan): readonly string[] {
  if (variable.fieldY !== undefined) return [variable.field, variable.fieldY];
  if (variable.redcapType === 'checkbox' && variable.choices?.length)
    return variable.choices.map(
      (choice) => `${variable.field}___${choice.code}`,
    );
  return [variable.field];
}

export function codebookFieldNames(
  protocol: MappableProtocol,
  context: Readonly<{
    hostInstrument: string;
    names: Names;
    projectFields: Iterable<string>;
  }>,
): CodebookFieldNames {
  const plan = buildPlan(protocol, context);
  const instruments = new Map<EntityKey, string>();
  const fields = new Map<EntityKey, ReadonlyMap<string, readonly string[]>>();
  for (const entity of plan.entities) {
    const key =
      entity.typeId === undefined ? 'ego' : `${entity.entity}:${entity.typeId}`;
    instruments.set(key, entity.instrument);
    fields.set(
      key,
      new Map(
        entity.variables.map((variable) => [
          variable.variableId,
          columnsOf(variable),
        ]),
      ),
    );
  }
  return { instruments, fields };
}
