'use client';

import { Dna } from 'lucide-react';
import type { Ref } from 'react';

import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '@codaco/fresco-ui/DropdownMenu';
import {
  defineToolbarChild,
  ToolbarIconButton,
  ToolbarMenu,
} from '@codaco/fresco-ui/SegmentedToolbar';

type Disease = {
  id: string;
  label: string;
  color: string;
};

/** The control's words, from the stage's settings. */
export type ConditionControlWords = Readonly<{
  selectCondition: string;
}>;

type ConditionControlProps = {
  words: ConditionControlWords;
  diseases: Disease[];
  selectedDiseaseId: string | null;
  onSelect: (id: string | null) => void;
  /** The language of the button's name, when it differs from its toolbar's. */
  lang?: string;
  /** Forwarded to the toolbar button. */
  ref?: Ref<HTMLButtonElement>;
};

// Radio values: the choice of no condition, and each condition by its id
// behind a prefix, so no id can be mistaken for the choice of none.
const NO_CONDITION = 'none';
const conditionValue = (id: string) => `condition:${id}`;

function ColourDot({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      className="size-4 shrink-0 rounded-full"
      style={{ backgroundColor: color }}
    />
  );
}

/**
 * The condition the pedigree shows, in the stage's vertical toolbar. Its
 * button takes the chosen condition's colour and is named after it, in its
 * tooltip too; it opens a menu of every condition as radio items beside the
 * toolbar, and choosing one applies at once and closes the menu.
 */
function ConditionControl({
  words,
  diseases,
  selectedDiseaseId,
  onSelect,
  lang,
  ref,
}: ConditionControlProps) {
  const selected =
    selectedDiseaseId === null
      ? undefined
      : diseases.find((disease) => disease.id === selectedDiseaseId);

  return (
    <ToolbarMenu
      ref={ref}
      trigger={
        <ToolbarIconButton
          data-testid="narrative-pedigree-condition"
          lang={lang}
          aria-label={selected?.label ?? words.selectCondition}
          icon={<Dna />}
          className={selected ? 'text-white' : undefined}
          style={selected ? { backgroundColor: selected.color } : undefined}
        />
      }
      contentProps={{
        // A long list scrolls within the space beside the toolbar.
        className:
          'flex max-h-(--available-height) max-w-[calc(100vw-2rem)] flex-col',
      }}
    >
      <DropdownMenuRadioGroup
        className="-m-1 min-h-0 overflow-y-auto p-1"
        value={
          selectedDiseaseId === null
            ? NO_CONDITION
            : conditionValue(selectedDiseaseId)
        }
        onValueChange={(chosen: unknown) => {
          if (chosen === NO_CONDITION) {
            onSelect(null);
            return;
          }
          const disease = diseases.find(
            (candidate) => conditionValue(candidate.id) === chosen,
          );
          if (disease) onSelect(disease.id);
        }}
      >
        <DropdownMenuRadioItem value={NO_CONDITION} closeOnClick>
          <span className="flex items-center gap-2">
            <span aria-hidden className="size-4 shrink-0" />
            {words.selectCondition}
          </span>
        </DropdownMenuRadioItem>
        {diseases.map((disease) => (
          <DropdownMenuRadioItem
            key={disease.id}
            value={conditionValue(disease.id)}
            closeOnClick
          >
            <span className="flex items-center gap-2">
              <ColourDot color={disease.color} />
              {disease.label}
            </span>
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </ToolbarMenu>
  );
}

export default defineToolbarChild(ConditionControl);
