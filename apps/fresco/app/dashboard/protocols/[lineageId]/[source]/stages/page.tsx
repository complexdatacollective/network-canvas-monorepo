import StagesLoader from '../../_stages/StagesLoader';

type Props = Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>;

export default async function StagesRoute({ searchParams }: Props) {
  const { stage } = await searchParams;
  return (
    <StagesLoader stageId={typeof stage === 'string' ? stage : undefined} />
  );
}
