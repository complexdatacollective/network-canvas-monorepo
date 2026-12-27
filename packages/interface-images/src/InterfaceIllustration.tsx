import type { ComponentType } from 'react';

import type { ColorReference, StageType } from '@codaco/protocol-validation';

import { AlterEdgeForm } from './illustrations/AlterEdgeForm.tsx';
import { AlterForm } from './illustrations/AlterForm.tsx';
import { Anonymisation } from './illustrations/Anonymisation.tsx';
import { CategoricalBin } from './illustrations/CategoricalBin.tsx';
import { DyadCensus } from './illustrations/DyadCensus.tsx';
import { EgoForm } from './illustrations/EgoForm.tsx';
import { FamilyPedigree } from './illustrations/FamilyPedigree.tsx';
import { FinishSession } from './illustrations/FinishSession.tsx';
import { Geospatial } from './illustrations/Geospatial.tsx';
import { Information } from './illustrations/Information.tsx';
import {
  type CanvasIllustrationProps,
  color,
  FRAME,
} from './illustrations/kit.tsx';
import { LanguageChooser } from './illustrations/LanguageChooser.tsx';
import { NameGenerator } from './illustrations/NameGenerator.tsx';
import { NameGeneratorQuickAdd } from './illustrations/NameGeneratorQuickAdd.tsx';
import { NameGeneratorRoster } from './illustrations/NameGeneratorRoster.tsx';
import { Narrative } from './illustrations/Narrative.tsx';
import { NarrativePedigree } from './illustrations/NarrativePedigree.tsx';
import { NetworkComposer } from './illustrations/NetworkComposer.tsx';
import { OneToManyDyadCensus } from './illustrations/OneToManyDyadCensus.tsx';
import { OrdinalBin } from './illustrations/OrdinalBin.tsx';
import { Sociogram } from './illustrations/Sociogram.tsx';
import { TieStrengthCensus } from './illustrations/TieStrengthCensus.tsx';
import {
  COLOR_SLOTS,
  type IllustrationColors,
} from './illustrationSettings.ts';

const ILLUSTRATIONS: Record<
  StageType,
  ComponentType<CanvasIllustrationProps>
> = {
  AlterEdgeForm,
  AlterForm,
  Anonymisation,
  CategoricalBin,
  DyadCensus,
  EgoForm,
  FamilyPedigree,
  FinishSession,
  Geospatial,
  Information,
  LanguageChooser,
  NameGenerator,
  NameGeneratorQuickAdd,
  NameGeneratorRoster,
  Narrative,
  NarrativePedigree,
  NetworkComposer,
  OneToManyDyadCensus,
  OrdinalBin,
  Sociogram,
  TieStrengthCensus,
};

/** Whether there is an illustration for a stage type read from a protocol. */
export const isIllustratedInterface = (type: string): type is StageType =>
  Object.hasOwn(ILLUSTRATIONS, type);

/** `node-color-seq-3` is the third node colour of the theme, `--node-3`. */
const themeColor = (reference: ColorReference) =>
  `var(--${reference.replace('-color-seq-', '-')})`;

const slots = (
  name: 'node' | 'edge',
  colors: readonly ColorReference[] = [],
): [string, string][] =>
  Array.from({ length: COLOR_SLOTS }, (_, slot) => [
    `--illustration-${name}-${slot}`,
    themeColor(colors[slot % colors.length] ?? `${name}-color-seq-1`),
  ]);

const colorProperties = ({
  node,
  edge,
  ordinal = 'ord-color-seq-1',
  condition = 'node-color-seq-6',
  area = 'ord-color-seq-1',
}: IllustrationColors) =>
  Object.fromEntries([
    ...slots('node', node),
    ...slots('edge', edge),
    ['--illustration-ordinal', themeColor(ordinal)],
    ['--illustration-condition', themeColor(condition)],
    ['--illustration-area', themeColor(area)],
  ]);

type InterfaceIllustrationProps = CanvasIllustrationProps & {
  /** The interface to show. */
  type: StageType;
  /** The configured colours of a stage. Each one left out has a default. */
  colors?: IllustrationColors;
  /** Describes the illustration. Leave it out where it is decorative. */
  label?: string;
  className?: string;
};

/**
 * A stylised picture of an interview interface, four units wide for every
 * three units high.
 *
 * The interview theme is set on the drawing rather than on the `<svg>`, so that
 * `className` is read in the theme of the page around it.
 */
const InterfaceIllustration = ({
  type,
  colors = {},
  background,
  label,
  className,
}: InterfaceIllustrationProps) => {
  const Illustration = ILLUSTRATIONS[type];
  return (
    <svg
      viewBox={`${FRAME.x} ${FRAME.y} ${FRAME.width} ${FRAME.height}`}
      className={className}
      data-interface={type}
      {...(label === undefined
        ? { 'aria-hidden': true }
        : { 'role': 'img', 'aria-label': label })}
    >
      <g data-theme-interview="" style={colorProperties(colors)}>
        <rect {...FRAME} fill={color.background} />
        <Illustration background={background} />
      </g>
    </svg>
  );
};

export default InterfaceIllustration;
