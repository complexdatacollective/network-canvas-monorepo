import { useEffect, useState, type CSSProperties } from 'react';

import Icon from '@codaco/fresco-ui/Icon';
import Node, { isNodeColorSequence } from '@codaco/fresco-ui/Node';
import { useProtocolContext } from '@codaco/protocol-builder/state/protocolContext';
import {
  resolveNodeShapeReference,
  type ColorReference,
  type NodeDefinition,
  type NodeShapeReference,
} from '@codaco/protocol-validation';

import { useRedcapEditor } from '../editorContext.ts';

const SEQUENCE_PREFIXES = [
  'node-color-seq-',
  'edge-color-seq-',
  'ord-color-seq-',
  'cat-color-seq-',
] as const;

function protocolColor(
  name: ColorReference,
  options?: Readonly<{ dark?: boolean }>,
): string | undefined {
  const prefix = SEQUENCE_PREFIXES.find((candidate) =>
    name.startsWith(candidate),
  );
  if (prefix === undefined) return undefined;
  const reference = `var(--${prefix.replace('-color-seq-', '-')}${name.slice(prefix.length)})`;
  return options?.dark === true
    ? `oklch(from ${reference} calc(l - 0.05) c h)`
    : reference;
}

type CustomShapes = NodeDefinition['customShapes'];

function useShapeSvgs(
  customShapes: CustomShapes,
): Readonly<Record<string, string>> {
  const { resources } = useRedcapEditor();
  const { assets } = useProtocolContext();
  const [svgs, setSvgs] = useState<Readonly<Record<string, string>>>({});
  const wanted = [
    ...new Set(Object.values(customShapes ?? {}).map(({ asset }) => asset)),
  ].toSorted();
  const key = wanted.join('\u0000');
  useEffect(() => {
    if (key === '') return undefined;
    let current = true;
    const links = resources.links(
      Object.fromEntries(
        key
          .split('\u0000')
          .flatMap((asset) =>
            Object.hasOwn(assets, asset) ? [[asset, assets[asset]]] : [],
          ),
      ),
    );
    const read = async (asset: string, url: string) => {
      try {
        const res = await fetch(url, { credentials: 'same-origin' });
        return res.ok ? ([asset, await res.text()] as const) : undefined;
      } catch {
        return undefined;
      }
    };
    void Promise.all(
      Object.entries(links).map(([asset, link]) => read(asset, link.url)),
    ).then((entries) => {
      if (current)
        setSvgs(
          Object.fromEntries(entries.filter((entry) => entry !== undefined)),
        );
      return undefined;
    });
    return () => {
      current = false;
    };
  }, [assets, key, resources]);
  return svgs;
}

function NodeIcon({
  color,
  shape,
  customShapes,
}: Readonly<{
  color: ColorReference;
  shape?: NodeShapeReference;
  customShapes?: CustomShapes;
}>) {
  const svgs = useShapeSvgs(customShapes);
  return (
    <Node
      presentational
      label=""
      color={isNodeColorSequence(color) ? color : undefined}
      shape={resolveNodeShapeReference(shape, customShapes, svgs)}
      size="xs"
    />
  );
}

export default function EntityIcon(
  props: Readonly<
    | {
        entity: 'node';
        color: ColorReference;
        shape?: NodeShapeReference;
        customShapes?: CustomShapes;
      }
    | { entity: 'edge'; color: ColorReference }
    | { entity: 'asset' }
  >,
) {
  if (props.entity === 'node')
    return (
      <NodeIcon
        color={props.color}
        shape={props.shape}
        customShapes={props.customShapes}
      />
    );
  if (props.entity === 'edge') {
    const style: CSSProperties & Record<`--${string}`, string | undefined> = {
      '--icon-tone-primary': protocolColor(props.color, { dark: true }),
      '--icon-tone-secondary': protocolColor(props.color),
    };
    return <Icon name="links" className="size-16" style={style} />;
  }
  return (
    <Icon
      name="menu-sociogram"
      className="size-16 [--icon-tone-primary:oklch(var(--cerulean-blue--dark))] [--icon-tone-secondary:oklch(var(--cerulean-blue))]"
    />
  );
}
