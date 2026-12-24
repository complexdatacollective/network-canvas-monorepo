import StageEditorLoader from '../../../_stage/StageEditorLoader';

type Props = Readonly<{
  params: Promise<{ lineageId: string; source: string; stageId: string }>;
}>;

export default async function StagePage({ params }: Props) {
  const { stageId } = await params;
  return (
    <StageEditorLoader address={{ stageId: decodeURIComponent(stageId) }} />
  );
}
