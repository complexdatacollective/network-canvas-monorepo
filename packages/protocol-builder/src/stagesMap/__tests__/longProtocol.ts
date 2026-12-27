import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { CurrentProtocolSchema } from '@codaco/protocol-validation';
import sample from '@codaco/protocols/sample';

const STAGES = 200;
const ATTRIBUTES = 500;

const protocol = CurrentProtocolSchema.parse(sample);
const { stages, codebook, ...rest } = protocol;
const isFinish = ({ type }: (typeof stages)[number]) =>
  type === 'FinishSession';
const finishes = stages.filter(isFinish);
const others = stages.filter((stage) => !isFinish(stage));

/** The stages, with other ids for them and for everything that they contain. */
const copyOfStages = (copy: number) => {
  if (copy === 0) return others;
  const ids = new Set<unknown>();
  JSON.stringify(others, (key, value: unknown) => {
    if (key === 'id') ids.add(value);
    return value;
  });
  const text = JSON.stringify(protocol).replaceAll(
    /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/gu,
    (id) => (ids.has(id) ? testId(`${id}-${copy}`) : id),
  );
  return CurrentProtocolSchema.parse(JSON.parse(text)).stages.filter(
    (stage) => !isFinish(stage),
  );
};

const kept = [
  ...Array.from({ length: Math.ceil(STAGES / others.length) }, (_, copy) =>
    copyOfStages(copy),
  )
    .flat()
    .slice(0, STAGES - finishes.length),
  ...finishes,
];
const keptIds = new Set<string>(kept.map(({ id }) => id));

/** The sample protocol again and again, with 200 stages and 500 attributes. */
export const longProtocol = CurrentProtocolSchema.parse({
  ...rest,
  // The last copy is not complete, so a stage that is skipped to can be absent.
  stages: kept.map((stage) => {
    const { skipLogic, ...stageRest } = stage;
    const destination = skipLogic?.destination;
    return destination?.type === 'stage' && !keptIds.has(destination.stageId)
      ? stageRest
      : stage;
  }),
  codebook: {
    ...codebook,
    ego: {
      ...codebook.ego,
      variables: {
        ...codebook.ego?.variables,
        ...Object.fromEntries(
          Array.from({ length: ATTRIBUTES }, (_, index) => [
            testId(`attribute-${index}`),
            { name: `attribute_${index}`, type: 'text' },
          ]),
        ),
      },
    },
  },
});
