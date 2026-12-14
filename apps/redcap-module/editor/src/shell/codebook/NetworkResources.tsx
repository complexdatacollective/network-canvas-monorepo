import { Redacted } from 'effect';
import { useEffect, useId, useState } from 'react';

import Surface from '@codaco/fresco-ui/layout/Surface';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { Asset } from '@codaco/protocol-validation';

import { useRedcapEditor } from '../editorContext.ts';
import EntityIcon from './EntityIcon.tsx';

function useVariableNames(
  resourceId: string,
): readonly string[] | null | undefined {
  const { adapter, protocolId } = useRedcapEditor();
  const [read, setRead] = useState<
    | Readonly<{ resourceId: string; names: readonly string[] | null }>
    | undefined
  >(undefined);
  useEffect(() => {
    let current = true;
    const inspect = async (): Promise<readonly string[] | null> => {
      try {
        const result = await adapter.rpcCall('ResourcesInspect', {
          protocolId,
          resourceId,
        });
        return result.status === 'ok' && result.data.variableNames !== undefined
          ? Redacted.value(result.data.variableNames)
          : null;
      } catch {
        return null;
      }
    };
    void inspect().then((names) => {
      if (current) setRead({ resourceId, names });
      return undefined;
    });
    return () => {
      current = false;
    };
  }, [adapter, protocolId, resourceId]);
  return read?.resourceId === resourceId ? read.names : undefined;
}

function NetworkResource({ id, name }: Readonly<{ id: string; name: string }>) {
  const headingId = useId();
  const names = useVariableNames(id);
  return (
    <section aria-labelledby={headingId}>
      <Surface spacing="sm" shadow="sm" noContainer>
        <div className="flex flex-wrap items-start gap-3">
          <div aria-hidden="true" className="flex shrink-0 items-center">
            <EntityIcon entity="asset" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Heading
              id={headingId}
              level="h4"
              margin="none"
              className="wrap-break-word"
            >
              {name}
            </Heading>
            {names === undefined ? (
              <Paragraph intent="smallText" emphasis="muted" margin="none">
                Reading its attributes…
              </Paragraph>
            ) : names === null ? (
              <Paragraph intent="smallText" emphasis="muted" margin="none">
                Its attributes could not be read.
              </Paragraph>
            ) : names.length === 0 ? (
              <Paragraph intent="smallText" emphasis="muted" margin="none">
                It has no attributes.
              </Paragraph>
            ) : (
              <ul
                aria-label={`Attributes of ${name}`}
                className="m-0 flex list-none flex-wrap gap-2 p-0"
              >
                {names.map((variable) => (
                  <li
                    key={variable}
                    className="bg-surface-2 text-surface-2-contrast rounded px-3 py-1 text-sm wrap-anywhere"
                  >
                    {variable}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Surface>
    </section>
  );
}

export default function NetworkResources({
  assets,
}: Readonly<{ assets: Readonly<Record<string, Asset>> }>) {
  const networks = Object.entries(assets)
    .filter(([, asset]) => asset.type === 'network')
    .map(([id, asset]) => ({ id, name: asset.name }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
  if (networks.length === 0) return null;
  return (
    <section aria-label="Network resources" className="flex flex-col gap-4">
      <Heading level="h3" margin="none">
        Network resources ({networks.length})
      </Heading>
      {networks.map((network) => (
        <NetworkResource key={network.id} {...network} />
      ))}
    </section>
  );
}
