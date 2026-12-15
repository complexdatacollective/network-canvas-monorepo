'use client';

import { useDirection } from '@base-ui/react/direction-provider';
import { MousePointer2, Redo2, Undo2, Unlink, Waypoints } from 'lucide-react';
import { motion } from 'motion/react';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSelector, useStore } from 'react-redux';
import { v4 as uuid } from 'uuid';

import { commonMessages } from '@codaco/app-i18n/common';
import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import type { FormSubmissionResult } from '@codaco/fresco-ui/form/store/types';
import SubmitButton from '@codaco/fresco-ui/form/SubmitButton';
import { springs } from '@codaco/fresco-ui/motion';
import Node from '@codaco/fresco-ui/Node';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import {
  SegmentedToolbar,
  ToolbarGroup,
  ToolbarIconButton,
  ToolbarSeparator,
  ToolbarToggleGroup,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { formShownFields } from '@codaco/network-query';
import type {
  FramingId,
  PedigreeRelationshipKind,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  isFamilyPedigreeStageMetadata,
  type NcEdge,
  type NcNode,
  type VariableValue,
  VariableValueSchema,
  readOwnProperty,
  writeOwnProperty,
} from '@codaco/shared-consts';

import PassphraseOverlay from '../../components/PassphraseOverlay';
import PromptCard from '../../components/PromptCard';
import { usePrompts } from '../../components/Prompts/usePrompts';
import { StageChrome, useStageToolbarZone } from '../../components/StageChrome';
import { NO_SOURCES } from '../../content/shownBlocks';
import { useCurrentStep } from '../../contexts/CurrentStepContext';
import {
  useDynamicValueSources,
  withDynamicValueEntities,
} from '../../dynamicValues/DynamicValueScope';
import type { LabelNode } from '../../dynamicValues/FormDynamicValues';
import type { DynamicText } from '../../dynamicValues/resolveDynamicText';
import { settleLockedLogic } from '../../forms/lockedLogic';
import { useFormDocument } from '../../forms/useFormDocument';
import {
  writeFailureMessage,
  writeSubmissionResult,
} from '../../forms/writeSubmissionResult';
import useBeforeNext from '../../hooks/useBeforeNext';
import { useCustomShapeSvgs } from '../../hooks/useCustomShapeSvgs';
import { useNodeMeasurement } from '../../hooks/useNodeMeasurement';
import useReadyForNextStage from '../../hooks/useReadyForNextStage';
import { useStageSelector } from '../../hooks/useStageSelector';
import { runtimeMessages } from '../../i18n/runtimeMessages';
import { useResolveLocalizedString } from '../../localization/ProtocolLocalizationProvider';
import { useContentFormat } from '../../localization/useContentFormat';
import { useStageWording } from '../../localization/useStageWording';
import {
  getActiveSession,
  getEdgeColorForType,
  getNetworkEdges,
  getNetworkNodes,
  getNodeColorSelector,
  getStageMetadata,
} from '../../selectors/session';
import { applyEntityAttributePatch } from '../../store/entityAttributePatch';
import { getCodebook, getStages } from '../../store/modules/protocol';
import {
  addEdge,
  addNode,
  addNodesAndEdges,
  deleteEdge,
  deleteNode,
  restoreNetwork,
  updateEdge,
  updateNode,
  updateStageMetadata,
} from '../../store/modules/session';
import { type RootState, useAppDispatch } from '../../store/store';
import { useInterviewToast } from '../../toast/useInterviewToast';
import type { Direction, StageProps } from '../../types';
import { usePassphrase } from '../Anonymisation/usePassphrase';
import { isLockedWithoutKey } from '../Anonymisation/useProtectedFormValues';
import { interfaceMessages } from '../messages';
import {
  createUndoStore,
  type UndoCommand,
  useUndoStore,
} from '../NetworkComposer/useUndoStore';
import { pedigreeFraming } from '../pedigree-common/framing';
import {
  participantsFamily,
  type FamilyChange,
  peopleCutOff,
  peopleCutOffByChange,
  planRemovePerson,
} from '../pedigree-common/membership';
import {
  focusNeighbourInDirection,
  PedigreeViewport,
  ToolTip,
  usePedigreeZoomButtons,
  zoomForKey,
} from '../pedigree-common/PedigreeCanvas';
import {
  symbolOutlinesOf,
  symbolShapesOf,
} from '../pedigree-common/symbolShapes';
import {
  answersContradictedBy,
  type CompletenessItem,
  recommendationsCover,
  recommendationsShown,
  type ShownRecommendations,
  evaluateCompleteness,
  RELATIVES_NOT_RECORDED,
  relativesToAskAbout,
} from './completeness';
import AddRelativeMenu from './components/AddRelativeMenu';
import CompletenessTracker from './components/CompletenessTracker';
import ConnectMenu, {
  type ConnectPair,
  describeConnection,
} from './components/ConnectMenu';
import ConnectorPreview from './components/ConnectorPreview';
import FramingControl from './components/FramingControl';
import PersonDrawer from './components/PersonDrawer';
import PersonForm, {
  type PersonDraft,
  type PersonFormMode,
  type PersonFormResult,
} from './components/PersonForm';
import PersonNode from './components/PersonNode';
import { useDecryptedNames } from './encryptedNames';
import {
  changeBetween,
  type FamilyHistoryPoint,
  restoreSide,
} from './familyHistory';
import {
  distinctNames,
  generateLabels,
  participantLabel,
  labelEveryone,
  labelOfNoKind,
  labelWrites,
  withoutSoftHyphens,
} from './generatedLabels';
import { formatRelativeTerm } from './kinship';
import { messages } from './messages';
import {
  areConnected,
  areLinked,
  type Connection,
  isStandIn,
  missingDetailsFor,
  type PedigreeConfig,
  pedigreeConfigFromStage,
  planAdditionUnder,
  planConnection,
  connectionUpdates,
  type PlannedLink,
  type PlannedTwin,
  planStandIns,
  type StandInChanges,
  nameFingerprint,
  nominationAppliesTo,
  nominationsWithdrawnBy,
  readFamily,
  type Family,
  type Person,
  type Relation,
  TWIN_KIND_BY_ZYGOSITY,
} from './model';
import { ownedOptionLabels } from './options';
import PedigreeLayout from './pedigree-layout/components/PedigreeLayout';
import { FAMILY_PEDIGREE_GAPS } from './pedigree-layout/layoutDimensions';
import type { PedigreeLink } from './pedigree-layout/types';
import { pedigreeLinksOf } from './pedigreeLinks';
import {
  completenessWordingFrom,
  PedigreeWordsProvider,
  showPiped,
  usePedigreeWordsOf,
} from './pedigreeWords';
import { relationshipWrites } from './relationshipToParticipant';
import { reproductiveRolesOf } from './reproductiveRoles';
import {
  readSharedFamilyRecord,
  type SharedFamilyRecord,
  sharedRecordWrites,
  stepsSharingFamily,
} from './sharedRecord';
import { usePanZoom, type View } from './usePanZoom';

/**
 * What selecting a person does: open their details (with their add menu on
 * hover or focus), or pick them as one of two people to connect, or to
 * disconnect.
 */
// The toolbar rises in a moment after the stage appears, and the choice of
// words, when the participant has it to make, opens once the toolbar is in.
const TOOLBAR_ENTRANCE_DELAY = 300;
const FRAMING_OPEN_DELAY = 1200;

type Tool = 'pointer' | 'connect' | 'disconnect';
const TOOLS: readonly string[] = ['pointer', 'connect', 'disconnect'];
const isTool = (value: unknown): value is Tool =>
  typeof value === 'string' && TOOLS.includes(value);

type PanelState = {
  open: boolean;
  /** Changes for every opening, so the form starts fresh. */
  key: string;
  mode: PersonFormMode;
  /** Opened from the list of what is still needed to add the person's
   * siblings or children: answering that they have some goes on to adding
   * one. */
  addAfterwards?: 'sibling' | 'child';
} | null;

/** How long the mouse rests on someone before their add menu opens. */
const HOVER_OPEN_DELAY = 200;

/** A person in the family, or the add menu drawn over the canvas for them. */
const PERSON_OR_MENU = '[data-testid="pedigree-person"], [data-add-menu]';

/** The person an element in the family, or in their add menu, belongs to. */
const personIdAt = (target: Element) => {
  const holder = target.closest<HTMLElement>(PERSON_OR_MENU);
  return holder?.dataset.personId ?? holder?.dataset.addMenu;
};

/** The buttons of the add menu shown around a person's symbol, if any. */
const menuItemsOf = (symbol: HTMLElement) => {
  const personId = personIdAt(symbol);
  return [
    ...symbol.ownerDocument.querySelectorAll<HTMLElement>('[data-add-menu]'),
  ]
    .filter((menu) => menu.dataset.addMenu === personId)
    .flatMap((menu) => [
      ...menu.querySelectorAll<HTMLElement>('[data-add-menu-item]'),
    ]);
};

/** The attributes recording a link. Whether a parent carried the
 * pregnancy is left unrecorded while not known, told apart from "No". */
const linkAttributesFor = (config: PedigreeConfig, link: PlannedLink) => ({
  [config.kindAttribute]: [link.kind],
  ...(link.kind === 'partner'
    ? { [config.currentPartnerAttribute]: link.isCurrentPartner ?? true }
    : link.isGestationalCarrier === undefined
      ? {}
      : { [config.gestationalCarrierAttribute]: link.isGestationalCarrier }),
});

/** The attributes recording twins: their zygosity, as the relationship
 * kind. */
const twinAttributesFor = (config: PedigreeConfig, twin: PlannedTwin) => ({
  [config.kindAttribute]: [TWIN_KIND_BY_ZYGOSITY[twin.zygosity]],
});

/** Everything to create to add a relative, under the panel's ids. */
const planAddition = (
  family: Family,
  config: PedigreeConfig,
  anchorId: string,
  ids: readonly string[],
  details: PersonDraft['details'],
  request: PersonDraft['request'],
) =>
  planAdditionUnder(ids, {
    family,
    anchorId,
    details,
    request,
    sexAttribute: config.sexAssignedAtBirthAttribute,
  });

/** Whether keeping the stand-in rule changes anything. */
const changesAnything = (changes: StandInChanges) =>
  changes.people.length > 0 ||
  changes.links.length > 0 ||
  changes.updatedPeople.length > 0 ||
  changes.changedTwins.length > 0 ||
  changes.removedLinkIds.length > 0 ||
  changes.removedPersonIds.length > 0;

const FamilyPedigree = ({ stage }: StageProps<'FamilyPedigree'>) => {
  const intl = useAppIntl();
  const contentFormat = useContentFormat();
  const stageWording = useStageWording(stage);
  const words = usePedigreeWordsOf(stageWording);
  const { wording, text, piped } = words;
  const dispatch = useAppDispatch();
  const { currentStep, displayedStep } = useCurrentStep();
  const store = useStore<RootState>();
  const { confirm } = useDialog();
  const { showToast } = useInterviewToast();
  const formId = useId();

  const config = useMemo(() => pedigreeConfigFromStage(stage), [stage]);
  // The researcher's fields that the person form asks in the language shown,
  // and its document there. A field that only another language's document
  // places is not asked: its stored answer is neither shown nor changed, so
  // it is no reason to ask for the passphrase.
  const { reading: formDocument, fields: formFields } = useFormDocument(
    stage.form,
  );

  // The stage's first prompt builds the family. Each prompt after it asks who
  // in the family something applies to: selecting a person marks them, and
  // selecting them again unmarks them. The family itself cannot be changed
  // while one is showing.
  const { prompt } = usePrompts();
  const nomination = stage.nominationPrompts?.find(
    (candidate) => candidate.id === prompt.id,
  );
  const isNominated = (person: Person) =>
    nomination !== undefined &&
    readOwnProperty(person.attributes, nomination.attribute) === true;
  // A prompt limited to one sex at birth leaves out people recorded as the
  // other; anyone whose sex at birth is not known either way can be chosen.
  const canNominate = (person: Person) =>
    nominationAppliesTo(
      nomination?.onlyForSexAssignedAtBirth,
      person.sexAssignedAtBirth,
    );
  // Someone nominated whom the prompt no longer applies to (their sex at
  // birth was changed elsewhere in the interview) can still be deselected.
  const canSelect = (person: Person) =>
    canNominate(person) || isNominated(person);

  // The stage's own record: the framing the participant chose, when the
  // stage leaves it to them.
  const stageMetadata = useStageSelector(getStageMetadata);
  const pedigreeMetadata = isFamilyPedigreeStageMetadata(stageMetadata)
    ? stageMetadata
    : undefined;
  // The family's record, which every stage drawing the same family keeps
  // (`stepsSharingFamily`): who holds a label saved as their name because
  // they were left unnamed, and the stand-ins a stage generated — only they
  // are ever treated as stand-ins (`isStandIn`). A stand-in or a label
  // another stage gave is one here too.
  const stages = useSelector(getStages);
  const sharingSteps = useMemo(
    () => stepsSharingFamily(stages, currentStep),
    [stages, currentStep],
  );
  const allStageMetadata = useSelector(
    (state: RootState) => getActiveSession(state)?.stageMetadata,
  );
  const sharedRecord = useMemo(
    () => readSharedFamilyRecord(allStageMetadata, sharingSteps),
    [allStageMetadata, sharingSteps],
  );
  const generatedLabels = sharedRecord.generatedLabels;
  const standInIds = useMemo(
    () => new Set(sharedRecord.standIns),
    [sharedRecord],
  );
  // The records as stored now, which a handler may have changed since this
  // render, so that each write keeps what the others wrote.
  const storedPedigreeMetadata = () => {
    const stored = getStageMetadata(store.getState(), currentStep);
    return isFamilyPedigreeStageMetadata(stored) ? stored : undefined;
  };
  const writePedigreeMetadata = (
    patch: Partial<NonNullable<typeof pedigreeMetadata>>,
  ) =>
    dispatch(
      updateStageMetadata({
        currentStep,
        metadata: { ...storedPedigreeMetadata(), ...patch },
      }),
    );
  const storedSharedRecord = () =>
    readSharedFamilyRecord(
      getActiveSession(store.getState())?.stageMetadata,
      sharingSteps,
    );
  // Written to every stage drawing the family, so they all keep one record.
  const writeSharedRecord = (patch: Partial<SharedFamilyRecord>) => {
    for (const { step, metadata } of sharedRecordWrites(
      getActiveSession(store.getState())?.stageMetadata,
      sharingSteps,
      patch,
    )) {
      dispatch(updateStageMetadata({ currentStep: step, metadata }));
    }
  };

  // Undo and redo. Each change the participant makes to the family is one
  // step, however many people and relationships it writes: adding someone
  // (with any parents or stand-ins the addition draws), saving their
  // details, removing them (with anyone removed with them), connecting or
  // disconnecting two people, answering from the list of what is still
  // needed, or selecting someone for a prompt. Undoing a step puts back only
  // what that change wrote (`familyHistory`). The history is the prompt's:
  // moving on to another prompt or stage saves everyone's labels, and starts
  // it afresh.
  const [history, setHistory] = useState(() => ({
    promptId: prompt.id,
    store: createUndoStore(),
  }));
  if (history.promptId !== prompt.id) {
    setHistory({ promptId: prompt.id, store: createUndoStore() });
  }
  const undoStore = history.store;
  const canUndo = useUndoStore(
    undoStore,
    (state) => state.past.length > 0 || state.recording > 0,
  );
  const canRedo = useUndoStore(undoStore, (state) => state.future.length > 0);
  const historyPoint = (): FamilyHistoryPoint => {
    const session = getActiveSession(store.getState());
    return {
      nodes: session.network.nodes,
      edges: session.network.edges,
      stageMetadata: session.stageMetadata,
    };
  };
  // Makes a change to the family as one step of its history, resolving to
  // what the change resolves to. A change that writes nothing (one the
  // session refuses outright) is no step.
  const recordChange = <T,>(change: () => Promise<T>) =>
    new Promise<T>((resolve, reject) => {
      undoStore
        .getState()
        .record(async (): Promise<UndoCommand | null> => {
          const before = historyPoint();
          const outcome = await change();
          resolve(outcome);
          const step = changeBetween(before, historyPoint());
          if (!step) return null;
          return {
            label: 'Change the family',
            undo: () => {
              dispatch(
                restoreNetwork(restoreSide(historyPoint(), step, 'before')),
              );
            },
            redo: () => {
              dispatch(
                restoreNetwork(restoreSide(historyPoint(), step, 'after')),
              );
            },
          };
        })
        .catch(reject);
    });

  const nodes = useStageSelector(getNetworkNodes);
  const edges = useStageSelector(getNetworkEdges);
  const codebook = useSelector(getCodebook);

  // When the study encrypts the name attribute, names are written with the
  // interview's key and decrypted with it to be shown. Until the passphrase
  // is entered, people are shown by labels, and nobody can be added: the
  // participant is asked for it, as other stages with encrypted names ask.
  // Someone already in the family can still be edited, with each protected
  // answer locked.
  const { unlocked, passphraseChosen, requirePassphrase } = usePassphrase();
  const personVariables = useMemo(
    () => codebook.node?.[config.personType]?.variables ?? {},
    [codebook, config.personType],
  );
  // Every attribute the stage writes from what the participant types — the
  // name and the researcher's own fields — that the study encrypts. Adding
  // someone writes them, so it waits for the passphrase.
  const encryptedAttributes = useMemo(
    () =>
      [
        config.nameAttribute,
        ...formFields.map((field) => field.variable),
      ].filter(
        (variable) =>
          readOwnProperty(personVariables, variable)?.encrypted === true,
      ),
    [personVariables, config.nameAttribute, formFields],
  );
  const encryptDetails = encryptedAttributes.length > 0;
  const encryptNames = encryptedAttributes.includes(config.nameAttribute);
  // Names that cannot be read yet are shown as labels.
  const namesLocked = encryptNames && !unlocked;
  // Nobody can be added, connected or disconnected.
  const detailsLocked = encryptDetails && !unlocked;
  // When the stage leaves the wording to the participant, the question is
  // asked, and held open, until they answer it (below). While it is held
  // open the family cannot be used: no one's panel opens and no one can be
  // added or connected, so nothing competes with the question. Opened again
  // once answered, it closes as any popover does.
  const framingUnanswered =
    stage.framing === 'participantPreference' &&
    pedigreeMetadata?.framing === undefined;
  const [framingOpen, setFramingOpenState] = useState(false);
  const wordingForced = framingUnanswered && framingOpen;
  // The question opens by itself a moment after the stage loads (below), but
  // only if nothing has opened it, or answered it, before then: once it has
  // been opened it never opens again uninvited.
  const askFramingOnLoad = useRef(framingUnanswered);
  const setFramingOpen = useCallback((open: boolean) => {
    askFramingOnLoad.current = false;
    setFramingOpenState(open);
  }, []);
  useEffect(() => {
    if (encryptDetails) requirePassphrase();
  }, [encryptDetails, requirePassphrase]);
  // Whether a new passphrase is being chosen is fixed when the dialog opens,
  // so accepting one does not change the dialog while it closes.
  const [passphraseDialog, setPassphraseDialog] = useState({
    show: false,
    choosing: false,
  });
  const closePassphraseDialog = useCallback(
    () => setPassphraseDialog((current) => ({ ...current, show: false })),
    [],
  );
  const decryption = useDecryptedNames({
    nodes,
    nameAttribute: config.nameAttribute,
    variables: personVariables,
  });
  const decryptedNames = decryption.names;

  // Someone who still holds the label the stage saved for them is unnamed.
  // Only the participant's family is drawn: other stages can add people of
  // the same type who are not family, and they are never shown or changed
  // here.
  const family = useMemo(
    () =>
      participantsFamily(
        readFamily(
          nodes,
          edges,
          config,
          generatedLabels,
          decryptedNames,
          standInIds,
        ),
      ),
    [nodes, edges, config, generatedLabels, decryptedNames, standInIds],
  );

  // The person being added is drawn in the family from the moment the panel
  // opens, as the form stands, and only recorded when the participant adds
  // them. `shown` is the family drawn; everything else reads `family`.
  const [draft, setDraft] = useState<
    (PersonDraft & { anchorId: string; ids: readonly string[] }) | null
  >(null);
  const shown = useMemo(() => {
    if (!draft) return family;
    const plan = planAddition(
      family,
      config,
      draft.anchorId,
      draft.ids,
      draft.details,
      draft.request,
    );
    // While the addition is being recorded, part of it is already real. It
    // is looked for in the network rather than in the family: someone
    // recorded before the link that joins them to the family is not in it
    // yet.
    const recordedIds = new Set(
      nodes.map((node) => node[entityPrimaryKeyProperty]),
    );
    const draftNodes: NcNode[] = plan.people
      .filter((person) => !recordedIds.has(person.id))
      .map((person) => ({
        [entityPrimaryKeyProperty]: person.id,
        type: config.personType,
        [entityAttributesProperty]: person.details,
      }));
    // A stand-in whose place the addition fills gives way, one whose sex
    // at birth follows from it changes, and identical twins whose genetic
    // parents it makes differ are not known to be identical, as they will be
    // once it is recorded.
    const removedLinks = new Set(plan.removedLinkIds ?? []);
    const removedPeople = new Set(plan.removedPersonIds ?? []);
    const updated = new Map(
      (plan.updatedPeople ?? []).map((person) => [person.id, person]),
    );
    const keptNodes = nodes
      .filter((node) => !removedPeople.has(node[entityPrimaryKeyProperty]))
      .map((node) => {
        const update = updated.get(node[entityPrimaryKeyProperty]);
        if (!update) return node;
        const attributes = {
          ...node[entityAttributesProperty],
          ...update.details,
        };
        for (const attribute of update.unset ?? []) {
          delete attributes[attribute];
        }
        return { ...node, [entityAttributesProperty]: attributes };
      });
    const changedTwins = new Map(
      (plan.changedTwins ?? []).map((twin) => [twin.linkId, twin.zygosity]),
    );
    // The twins a new sibling joins were carried by whoever carried them; a
    // new parent who carried the anchor replaces whoever was recorded as
    // having, and a biological parent a new genetic parent takes the place
    // of is the kind of parent the participant said instead.
    const recarried = new Map(
      (plan.carrierUpdates ?? []).map((update) => [update.linkId, update]),
    );
    const keptEdges = edges
      .filter((edge) => !removedLinks.has(edge[entityPrimaryKeyProperty]))
      .map((edge) => {
        const linkId = edge[entityPrimaryKeyProperty];
        const update = recarried.get(linkId);
        if (update) {
          const {
            [config.gestationalCarrierAttribute]: _recorded,
            ...attributes
          } = edge[entityAttributesProperty];
          const carries = update.isGestationalCarrier;
          return {
            ...edge,
            [entityAttributesProperty]: {
              ...attributes,
              [config.kindAttribute]: [update.kind],
              ...(carries === undefined
                ? {}
                : { [config.gestationalCarrierAttribute]: carries }),
            },
          };
        }
        const zygosity = changedTwins.get(linkId);
        return zygosity
          ? {
              ...edge,
              [entityAttributesProperty]: {
                ...edge[entityAttributesProperty],
                [config.kindAttribute]: [TWIN_KIND_BY_ZYGOSITY[zygosity]],
              },
            }
          : edge;
      });
    const draftEdges: NcEdge[] = plan.links
      .filter(
        (link) =>
          !edges.some(
            (existing) =>
              existing.type === config.relationshipType &&
              existing.from === link.source &&
              existing.to === link.target,
          ),
      )
      .map((link, index) => ({
        [entityPrimaryKeyProperty]: `draft-${index}`,
        type: config.relationshipType,
        from: link.source,
        to: link.target,
        [entityAttributesProperty]: linkAttributesFor(config, link),
      }));
    const draftTwinEdges: NcEdge[] = (plan.twins ?? []).map((twin, index) => ({
      [entityPrimaryKeyProperty]: `draft-twin-${index}`,
      type: config.relationshipType,
      from: twin.source,
      to: twin.target,
      [entityAttributesProperty]: twinAttributesFor(config, twin),
    }));
    return participantsFamily(
      readFamily(
        [...keptNodes, ...draftNodes],
        [...keptEdges, ...draftEdges, ...draftTwinEdges],
        config,
        generatedLabels,
        decryptedNames,
        standInIds,
      ),
    );
  }, [
    draft,
    family,
    nodes,
    edges,
    config,
    generatedLabels,
    decryptedNames,
    standInIds,
  ]);
  const nodeColor = useStageSelector(getNodeColorSelector);
  // Connectors, and the preview of a new one, take the codebook's colour for
  // the relationship type ('edge-color-seq-N' is the CSS variable --edge-N).
  const edgeColorSelector = useMemo(
    () => getEdgeColorForType(config.relationshipType),
    [config.relationshipType],
  );
  const edgeColorName = useSelector(edgeColorSelector);
  const edgeColor = `var(--edge-${edgeColorName.replace('edge-color-seq-', '')})`;
  // A person's symbol is the person type's shape in the codebook, which the
  // researcher may map to one of their attributes, such as gender identity
  // or sex assigned at birth.
  const personDefinition = codebook.node?.[config.personType];
  const shapeSvgs = useCustomShapeSvgs();

  // The gender identity question offers the attribute's own options, with
  // the labels the researcher gave them.
  const genderIdentityAttribute = config.genderIdentity?.attribute;
  const resolve = useResolveLocalizedString();
  const genderIdentityOptions = useMemo(() => {
    if (genderIdentityAttribute === undefined) return [];
    const definition =
      codebook.node?.[config.personType]?.variables?.[genderIdentityAttribute];
    return definition?.type === 'categorical'
      ? definition.options.map((option) => ({
          value: option.value,
          label: resolve(option.label).text,
        }))
      : [];
  }, [codebook, config.personType, genderIdentityAttribute, resolve]);

  // The answers about sex assigned at birth and the kinds of parent, labelled
  // as the codebook labels them.
  const optionLabels = useMemo(
    () => ownedOptionLabels(codebook, config, (value) => resolve(value).text),
    [codebook, config, resolve],
  );

  // The researcher's fields a person must answer: those whose attribute the
  // codebook marks required, among the fields that the person's form shows
  // in the participant's language. A field that logic hides for this person
  // (by their answers, or by whether they are the participant) is not
  // missing, and is shown as the person form shows it: an answer to a
  // hidden field never shows another (`formShownFields`). Nor is a field
  // inside logic that reads an answer that is locked until the passphrase is
  // entered (the name or the answer to a field, when it is encrypted text,
  // as the person form locks it): the person form shows such a field as a
  // locked answer (`settleLockedLogic`).
  const dynamicValueSources = useDynamicValueSources();
  const settledFormDocument = useMemo(
    () =>
      formDocument === undefined
        ? undefined
        : settleLockedLogic(
            formDocument,
            {
              role: 'node',
              variables: personVariables,
              conditions: dynamicValueSources?.conditions,
              functions: dynamicValueSources?.functions,
            },
            unlocked
              ? []
              : [
                  config.nameAttribute,
                  ...formFields.map((field) => field.variable),
                ].filter((variable) =>
                  isLockedWithoutKey(
                    readOwnProperty(personVariables, variable),
                  ),
                ),
          ),
    [
      formDocument,
      formFields,
      config.nameAttribute,
      personVariables,
      dynamicValueSources,
      unlocked,
    ],
  );
  const requiredFormVariables = useCallback(
    (person: Person): readonly string[] => {
      if (settledFormDocument === undefined) return [];
      const variables = codebook.node?.[config.personType]?.variables ?? {};
      const shownIds = new Set(
        formShownFields(
          settledFormDocument.reading,
          withDynamicValueEntities(dynamicValueSources ?? NO_SOURCES, {
            attributes: { node: person.attributes },
            ids: { node: person.id },
            participants: { node: person.isEgo },
          }),
          'node',
        ).shown,
      );
      return formFields
        .filter(
          (field) =>
            shownIds.has(field.id) &&
            !settledFormDocument.undecided.has(field.id),
        )
        .map((field) => field.variable)
        .filter((variable) => {
          const definition = variables[variable];
          return (
            definition !== undefined &&
            'validation' in definition &&
            definition.validation?.required === true
          );
        });
    },
    [
      settledFormDocument,
      formFields,
      codebook,
      config.personType,
      dynamicValueSources,
    ],
  );

  // The participant is always on the canvas: create them on first visit.
  const creatingEgo = useRef(false);
  useEffect(() => {
    if (family.egoId || creatingEgo.current) return;
    creatingEgo.current = true;
    void dispatch(
      addNode({
        type: config.personType,
        attributeData: { [config.egoAttribute]: true },
        modelData: { [entityPrimaryKeyProperty]: uuid() },
        currentStep,
      }),
    );
  }, [family.egoId, dispatch, config, currentStep]);

  // The add menu and the details panel are separate. The menu shows around
  // the person the mouse is over, or else the person keyboard focus is on (or
  // in their menu); the selected person has their details open in the panel.
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  // The person the family's single tab stop returns to.
  const [lastFocusedId, setLastFocusedId] = useState<string | null>(null);
  // On a first visit — the participant alone on the canvas — the add menu is
  // showing around them from the outset. Checked once, in the render that
  // first has the participant.
  const [initialFocusChecked, setInitialFocusChecked] = useState(false);
  if (family.egoId && !initialFocusChecked) {
    setInitialFocusChecked(true);
    if (family.people.length === 1) setFocusedId(family.egoId);
  }

  const [panel, setPanel] = useState<PanelState>(null);
  // "Yes — I'll add them" to whether someone has siblings or children is not
  // recorded in the network, so it is kept here for the visit, by person, and
  // their panel opens on it again.
  const [saidYes, setSaidYes] = useState<
    ReadonlyMap<string, Partial<Record<'siblings' | 'children', boolean>>>
  >(new Map());
  // The person whose details are open, or who is being added.
  const selectedId = !panel?.open
    ? null
    : panel.mode.kind === 'edit'
      ? panel.mode.person.id
      : (panel.mode.ids[0] ?? null);

  // The connect tool links two people already shown, and the disconnect tool
  // takes such a link away: the first person selected waits (`linkingId`)
  // for the second, and then a menu asks how the pair are related, or a
  // confirmation whether to remove their connection.
  const [tool, setTool] = useState<Tool>('pointer');
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [chosenPair, setChosenPair] = useState<ConnectPair | null>(null);
  // Why the last selection was refused, shown in place of the instruction.
  const [connectNotice, setConnectNotice] = useState<DynamicText | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  // The panel is on the end edge of the screen, as `PersonDrawer` places it.
  const panelOnTheLeft = useDirection() === 'rtl';
  const [stepNavigation, setStepNavigation] = useState<HTMLElement | null>(
    null,
  );
  // Where a person's add menu is drawn, over everything else on the stage.
  const [menuLayer, setMenuLayer] = useState<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const clearAreaRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const toolbarZone = useStageToolbarZone();
  // How far in from each edge of the canvas the interview's rows of
  // controls, the prompt and the tools leave it clear.
  const clearInsets = useCallback(() => {
    const canvas = viewportRef.current?.getBoundingClientRect();
    const clear = clearAreaRef.current?.getBoundingClientRect();
    if (!canvas || !clear) return { top: 0, bottom: 32, left: 32, right: 32 };
    const promptBottom =
      promptRef.current?.firstElementChild?.getBoundingClientRect().bottom ?? 0;
    // The tools are on the start edge, opposite the panel, and the family is
    // kept as far from the end edge, so that it is centred on the screen.
    // Measured by their layout, not where they are drawn, as they grow in
    // when the stage loads.
    const tools = toolsRef.current;
    const besideTools = tools
      ? (panelOnTheLeft
          ? (tools.offsetParent?.clientWidth ?? 0) - tools.offsetLeft
          : tools.offsetLeft + tools.offsetWidth) + 16
      : 32;
    return {
      top: Math.max(clear.top, promptBottom + 16) - canvas.top,
      bottom: canvas.bottom - clear.bottom,
      left: besideTools,
      right: besideTools,
    };
  }, [panelOnTheLeft]);
  // Some of the family always stays in the clear part of the canvas.
  const panZoom = usePanZoom({ viewportRef, contentRef, clearInsets });
  // The whole family in the middle of the canvas, clear of the prompt above
  // and the toolbar below, as large as it fits up to its natural size (people
  // are never drawn larger unless the participant zooms in), and out no
  // further than the zoom buttons go: a family too large even for that is
  // still centred, and the rest of it is reached by panning. This is the
  // view the stage opens on, and the view it goes back to whenever the
  // participant asks for it, moves to another prompt, or finishes adding or
  // editing someone; where they had dragged or zoomed it to is not kept.
  // Until they move it again, it keeps the family framed as the layout
  // changes (`framedView`).
  const framedView = useRef<View | null>(null);
  const showWholeFamily = useCallback(
    ({ animated = true }: { animated?: boolean } = {}) => {
      const layout = contentRef.current?.firstElementChild;
      if (!(layout instanceof HTMLElement)) return;
      framedView.current =
        panZoom.fitToView(layout, clearInsets(), { animated }) ?? null;
    },
    [panZoom, clearInsets],
  );
  // Whether the view is still where Show the whole family last put it.
  const stillFramed = useCallback(() => {
    const framed = framedView.current;
    const headed = panZoom.headed();
    return (
      framed !== null &&
      Math.abs(headed.x - framed.x) < 0.5 &&
      Math.abs(headed.y - framed.y) < 0.5 &&
      Math.abs(headed.scale - framed.scale) < 0.001
    );
  }, [panZoom]);
  // The interview's rows of controls are measured after the stage first
  // renders and grow with what they show, and the prompt changes size with
  // its text and when it is minimised: a family still framed is framed
  // afresh in the part of the canvas they leave clear. Not while the panel
  // is open, which brings the person in it into view instead.
  useEffect(() => {
    const area = clearAreaRef.current;
    const card = promptRef.current?.firstElementChild;
    if (!area) return undefined;
    const observer = new ResizeObserver(() => {
      if (!drawerRef.current && stillFramed()) showWholeFamily();
    });
    observer.observe(area);
    if (card) observer.observe(card);
    return () => observer.disconnect();
  }, [stillFramed, showWholeFamily]);
  const zoomButtons = usePedigreeZoomButtons({
    panZoom,
    onShowWholeFamily: () => showWholeFamily(),
  });

  // No menu while the panel is open: it would offer to add to someone else
  // mid-way through describing this person. Nor while connecting or
  // disconnecting people, nor while the family waits for the passphrase or
  // for the wording to be chosen.
  const menuPersonId =
    panel?.open ||
    tool !== 'pointer' ||
    nomination ||
    detailsLocked ||
    wordingForced
      ? null
      : (hoveredId ?? focusedId);
  const menuPerson = menuPersonId ? family.byId.get(menuPersonId) : undefined;
  // What the live region says, kept to the prompt it was said on, so moving
  // to another prompt leaves nothing behind for a screen reader to find.
  const [spoken, setSpoken] = useState({ text: '', promptId: prompt.id });
  const setAnnouncement = useCallback(
    (said: string) => setSpoken({ text: said, promptId: prompt.id }),
    [prompt.id],
  );
  const announcement = spoken.promptId === prompt.id ? spoken.text : '';

  // Each person's symbol element, as handlers and effects read it, and as
  // rendering reads it (the connect tool's line and menu are drawn from the
  // people they join).
  const nodeRefs = useRef(new Map<string, HTMLButtonElement>());
  const [nodeElements, setNodeElements] = useState<
    ReadonlyMap<string, HTMLButtonElement>
  >(() => new Map());
  const registerNode = useCallback(
    (personId: string, element: HTMLButtonElement | null) => {
      if (element) nodeRefs.current.set(personId, element);
      else nodeRefs.current.delete(personId);
      setNodeElements((current) => {
        if (
          element ? current.get(personId) === element : !current.has(personId)
        ) {
          return current;
        }
        const next = new Map(current);
        if (element) next.set(personId, element);
        else next.delete(personId);
        return next;
      });
    },
    [],
  );

  // A person is shown by name, or by how they are related to the participant
  // when their name is not known, in the words of the stage's framing. A
  // stage may leave the framing to the participant, who can change it from
  // the toolbar at any time. The choice is open when the stage loads until
  // they have made it, and until then the words that assume no gender are
  // used.
  const chosenFraming = pedigreeMetadata?.framing;
  const framingSetting = stage.framing ?? 'gendered';
  const participantFraming = framingSetting === 'participantPreference';
  // Opened a moment after the stage loads, once the toolbar is in, so the
  // participant sees the rest of the interface first.
  useEffect(() => {
    if (!askFramingOnLoad.current) return undefined;
    const timer = setTimeout(() => {
      if (askFramingOnLoad.current) setFramingOpen(true);
    }, FRAMING_OPEN_DELAY);
    return () => clearTimeout(timer);
  }, [setFramingOpen]);
  const reduceMotion = usePrefersReducedMotion();
  const framing = pedigreeFraming(framingSetting, chosenFraming);
  // A choice renames everyone shown by a label, so it is announced.
  const chooseFraming = (chosen: FramingId) => {
    askFramingOnLoad.current = false;
    writePedigreeMetadata({ framing: chosen });
    setAnnouncement(
      chosen === 'gamete'
        ? 'Family members are now described with words like egg parent, sperm parent and sibling.'
        : 'Family members are now described with words like mother, father, sister and brother.',
    );
  };
  // Everyone the participant has not named is shown by the label that will
  // be saved as their name when they leave, worked out afresh from the family
  // as it stands, so the canvas and the stages after it always agree.
  // The person being added is not called by a kind of parent, child or
  // sibling the participant has not chosen.
  const labels = useMemo(() => {
    const everyone = labelEveryone(shown, framing, contentFormat, words);
    const [draftId] = draft?.ids ?? [];
    const drafted = draftId === undefined ? undefined : shown.byId.get(draftId);
    const anchor = draft && shown.byId.get(draft.anchorId);
    if (
      draft?.kindUnanswered &&
      draft.request.relation !== 'partner' &&
      drafted?.name === undefined &&
      draftId !== undefined &&
      anchor
    ) {
      everyone.set(
        draftId,
        labelOfNoKind(
          draft.request.relation,
          anchor,
          everyone.get(anchor.id) ?? '',
          words,
        ),
      );
    }
    return everyone;
  }, [shown, framing, contentFormat, words, draft]);
  // Each person's symbol shows their label. Everywhere else they are named in
  // words that tell them apart from anyone whose label matches theirs, as
  // only words can there: the panel's title, announcements, hints and
  // confirmations, and what a screen reader reads out for their symbol. A
  // name the participant typed is never altered or added to: two relatives
  // given the same name are both called by it, exactly as typed.
  const names = useMemo(
    () => distinctNames(shown, labels, contentFormat, words),
    [shown, labels, contentFormat, words],
  );
  // Without the places a kinship word may break inside a symbol: outside
  // one, a name wraps between words like any other text.
  const displayName = useCallback(
    (personId: string) =>
      withoutSoftHyphens(
        names.get(personId) ?? formatRelativeTerm('other', words),
      ),
    [names, words],
  );

  // What the panel's questions call the relative they ask about wherever
  // they show the node's label: the label the pedigree draws on them, as
  // the panel's answers leave them, without the soft hyphens the canvas
  // breaks long words at, as the label is saved when the participant leaves.
  // A relative being added is drawn as the answers stand (`draft`), so they
  // are called as the canvas draws them. One being edited is drawn as saved
  // until the answers are, so their label is worked out from the family
  // with the panel's name, gender identity and sex assigned at birth in
  // place of those stored: clearing their name calls them by how they are
  // related, and a new sex at birth changes that word as saving it will.
  // Once the Name question holds an answer, that answer is their name, as
  // saving makes it: a name typed for someone whose label was saved is
  // theirs, even in the same words, and a blank one leaves them unnamed
  // rather than named by what is stored. Only those three answers change
  // the label, so it is worked out again only when one of them does.
  const panelLabelMode = panel?.mode;
  // Cancel takes the relative being added off the canvas while the panel is
  // still closing, so their last label is kept for its questions until then.
  const addingId =
    panelLabelMode?.kind === 'add' ? panelLabelMode.ids[0] : undefined;
  const addingDrawn = addingId === undefined ? undefined : labels.get(addingId);
  const [lastAdding, setLastAdding] = useState<{
    id: string;
    label: string;
  } | null>(null);
  if (
    addingId !== undefined &&
    addingDrawn !== undefined &&
    (lastAdding?.id !== addingId || lastAdding.label !== addingDrawn)
  ) {
    setLastAdding({ id: addingId, label: addingDrawn });
  }
  const addingLabel =
    addingDrawn ??
    (lastAdding !== null && lastAdding.id === addingId
      ? lastAdding.label
      : formatRelativeTerm('other', words));
  const labelPanelNode = useMemo((): LabelNode | undefined => {
    if (panelLabelMode === undefined) return undefined;
    if (panelLabelMode.kind === 'add') {
      const label = withoutSoftHyphens(addingLabel);
      return () => label;
    }
    // The participant is "You", as the canvas calls them.
    const editedId = panelLabelMode.person.id;
    const labelling = [
      config.nameAttribute,
      ...(config.genderIdentity ? [config.genderIdentity.attribute] : []),
      config.sexAssignedAtBirthAttribute,
    ];
    const othersGeneratedLabels = Object.fromEntries(
      Object.entries(generatedLabels).filter(
        ([personId]) => personId !== editedId,
      ),
    );
    const othersDecryptedNames = new Map(
      [...decryptedNames].filter(([personId]) => personId !== editedId),
    );
    let last: { key: string; label: string } | undefined;
    return (attributes, answered) => {
      const values = labelling.map((attribute) =>
        readOwnProperty(attributes, attribute),
      );
      const nameAnswered =
        readOwnProperty(answered, config.nameAttribute) === true;
      const typedName = values[0];
      const named =
        nameAnswered &&
        typeof typedName === 'string' &&
        typedName.trim() !== '';
      // A missing answer and any value are kept apart in the key.
      const key = JSON.stringify([
        nameAnswered,
        ...values.map((value) => (value === undefined ? [] : [value])),
      ]);
      if (last?.key === key) return last.label;
      const set: Record<string, VariableValue> = {};
      const unset: string[] = [];
      for (const [index, attribute] of labelling.entries()) {
        const value = VariableValueSchema.safeParse(values[index]);
        if (value.success) writeOwnProperty(set, attribute, value.data);
        else unset.push(attribute);
      }
      const edited = participantsFamily(
        readFamily(
          nodes.map((node) =>
            node[entityPrimaryKeyProperty] === editedId
              ? {
                  ...node,
                  [entityAttributesProperty]: applyEntityAttributePatch(
                    node[entityAttributesProperty],
                    undefined,
                    { set, unset },
                  ).attributes,
                }
              : node,
          ),
          edges,
          config,
          named ? othersGeneratedLabels : generatedLabels,
          nameAnswered ? othersDecryptedNames : decryptedNames,
          standInIds,
        ),
      );
      const label = withoutSoftHyphens(
        labelEveryone(edited, framing, contentFormat, words).get(editedId) ??
          formatRelativeTerm('other', words),
      );
      last = { key, label };
      return label;
    };
  }, [
    panelLabelMode,
    addingLabel,
    words,
    config,
    nodes,
    edges,
    generatedLabels,
    decryptedNames,
    standInIds,
    framing,
    contentFormat,
  ]);

  // Announce an addition once the new person is in the family, so they can be
  // described by how they are related when they have no name. Checked during
  // render, so it is said with the render that shows them.
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  if (justAddedId && family.byId.has(justAddedId)) {
    setJustAddedId(null);
    setAnnouncement(`${displayName(justAddedId)} added to your family.`);
  }

  // Announce a connection once it is in the family, in the words people have
  // now, which it may have changed for someone unnamed.
  const [justConnected, setJustConnected] = useState<Connection | null>(null);
  if (justConnected) {
    const [a, b] =
      justConnected.kind === 'partner'
        ? [justConnected.firstId, justConnected.secondId]
        : [justConnected.parentId, justConnected.childId];
    if (areConnected(family, a, b)) {
      setJustConnected(null);
      setAnnouncement(
        describeConnection(
          justConnected,
          words,
          family,
          displayName,
          optionLabels.parentKind,
        ),
      );
    }
  }

  const links: PedigreeLink[] = useMemo(() => pedigreeLinksOf(shown), [shown]);
  const nodeIds = useMemo(
    () => shown.people.map((person) => person.id),
    [shown.people],
  );
  const nodeNames = useMemo(
    () => new Map(shown.people.map((person) => [person.id, person.name ?? ''])),
    [shown.people],
  );
  // The shape each person's symbol is drawn with, and its outline, so that
  // lines meet the symbols' edges.
  const symbolShapes = useMemo(
    () => symbolShapesOf(shown.people, personDefinition, shapeSvgs),
    [shown.people, personDefinition, shapeSvgs],
  );
  const nodeShapes = useMemo(
    () => symbolOutlinesOf(symbolShapes),
    [symbolShapes],
  );

  const { nodeWidth, nodeHeight, measurementContainer } = useNodeMeasurement({
    component: <Node size="sm" />,
  });

  // The stage opens as Show the whole family frames it, once the
  // participant's symbol is laid out, and goes back to it on every prompt.
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current) return;
    if (!family.egoId || nodeWidth === 0) return;
    if (!nodeRefs.current.has(family.egoId)) return;
    fitted.current = true;
    showWholeFamily({ animated: false });
  });
  const framedPromptId = useRef(prompt.id);
  useEffect(() => {
    if (framedPromptId.current === prompt.id) return;
    framedPromptId.current = prompt.id;
    showWholeFamily();
  }, [prompt.id, showWholeFamily]);

  // Adding someone can move everyone else in the layout. While the family
  // is framed as Show the whole family frames it, it is framed afresh.
  // Otherwise the person in question (the one selected, focused, or else the
  // participant) stays where they are on screen, and the family moves around
  // them.
  const heldPosition = useRef<{
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  useLayoutEffect(() => {
    const id = selectedId ?? focusedId ?? family.egoId;
    const element = id ? nodeRefs.current.get(id) : undefined;
    const layout = contentRef.current?.firstElementChild;
    if (!id || !element || !(layout instanceof HTMLElement)) {
      heldPosition.current = null;
      return;
    }
    const previous = heldPosition.current;
    const now = {
      id,
      ...panZoom.contentPositionOf(element),
      width: layout.offsetWidth,
      height: layout.offsetHeight,
    };
    heldPosition.current = now;
    if (previous?.id !== id) return;
    if (!stillFramed()) {
      framedView.current = null;
      panZoom.holdInPlace(element, previous);
      return;
    }
    const moved =
      Math.abs(previous.x - now.x) >= 0.5 ||
      Math.abs(previous.y - now.y) >= 0.5 ||
      previous.width !== now.width ||
      previous.height !== now.height;
    if (moved) showWholeFamily();
  });

  // The person selected moves to the middle of the part of the screen the
  // side panel leaves uncovered, clear of the prompt and the toolbar, with
  // their partners and children, and the person the panel was opened from,
  // around them: what is centred is the box holding them all, the family
  // zooming out if they do not all fit. Someone being added, and the panel
  // itself, are drawn a moment after the panel opens, so this waits for
  // both. The family as drawn is read when the panel opens, so answering
  // its questions does not move the view.
  const closeFamilyOf = useEffectEvent((personId: string) =>
    shown.links.flatMap((link) => {
      if (link.kind === 'partner') {
        if (link.source === personId) return [link.target];
        if (link.target === personId) return [link.source];
        return [];
      }
      return link.source === personId ? [link.target] : [];
    }),
  );
  const panelAnchorId = !panel?.open
    ? null
    : panel.mode.kind === 'add'
      ? panel.mode.anchor.id
      : panel.mode.person.id;
  useEffect(() => {
    if (!selectedId) return undefined;
    let frame = 0;
    let framesLeft = 30;
    const centre = () => {
      const element = nodeRefs.current.get(selectedId);
      const drawer = drawerRef.current;
      if ((!element || !drawer) && framesLeft-- > 0) {
        frame = requestAnimationFrame(centre);
        return;
      }
      if (!element) return;
      const closeFamily = [panelAnchorId, ...closeFamilyOf(selectedId)]
        .map((id) => (id ? nodeRefs.current.get(id) : undefined))
        .filter(
          (other): other is HTMLButtonElement =>
            other !== undefined && other !== element,
        );
      // The panel covers the end of the screen: its right, or its left in a
      // right-to-left interview. The person is centred in what it leaves
      // uncovered. The panel is measured by the place it slides into, not by
      // where it is drawn, because it is still sliding in.
      const sheet = drawer?.parentElement?.getBoundingClientRect();
      const covered = !sheet
        ? 0
        : panelOnTheLeft
          ? sheet.right
          : window.innerWidth - sheet.left;
      const canvas = viewportRef.current?.getBoundingClientRect();
      const visible = panelOnTheLeft
        ? { left: covered }
        : { right: window.innerWidth - covered };
      const roomBeside = panelOnTheLeft
        ? (canvas?.right ?? window.innerWidth) - covered
        : window.innerWidth - covered - (canvas?.left ?? 0);
      // A panel as wide as the screen leaves nothing beside it, so the
      // person is centred on the whole canvas.
      panZoom.centreOn([element, ...new Set(closeFamily)], {
        visible: roomBeside > 160 ? visible : undefined,
        insets: clearInsets(),
      });
    };
    frame = requestAnimationFrame(centre);
    return () => cancelAnimationFrame(frame);
  }, [selectedId, panelAnchorId, panZoom, clearInsets, panelOnTheLeft]);

  // Closing the panel, once someone is added or edited (or the panel is
  // cancelled), shows the whole family again.
  const panelWasOpen = useRef(false);
  useEffect(() => {
    if (selectedId) {
      panelWasOpen.current = true;
      return;
    }
    if (!panelWasOpen.current) return;
    panelWasOpen.current = false;
    showWholeFamily();
  }, [selectedId, showWholeFamily]);

  // An add menu opened from the keyboard, or by a tap, is brought into the
  // clear part of the canvas with its person. (One shown by the mouse
  // stays put, under the pointer.)
  // Only when the menu opens, or moves to someone else.
  const menuFromFocus = menuPersonId !== null && menuPersonId === focusedId;
  const revealedMenuId = useRef<string | null>(null);
  // Brings someone, and their add menu when it shows, into the clear part of
  // the canvas.
  const reveal = useCallback(
    (element: HTMLElement) => {
      panZoom.bringIntoView([element, ...menuItemsOf(element)], clearInsets());
    },
    [panZoom, clearInsets],
  );
  // Waits for the opening framing: the menu can show from the first render,
  // before the stage is framed, and is brought into view only once the
  // family is. Run after every commit (the check against the menu last
  // revealed keeps it to an opening or a move), so in the commit that frames
  // the stage it runs after the framing effect, which is declared above.
  useEffect(() => {
    if (!fitted.current) return;
    const id = menuFromFocus ? menuPersonId : null;
    if (id === revealedMenuId.current) return;
    revealedMenuId.current = id;
    const element = id ? nodeRefs.current.get(id) : undefined;
    if (!id || !element) return;
    reveal(element);
  });

  // Anything that could write what the study encrypts waits for the
  // passphrase, and asks for it instead, saying why.
  const passphraseNotice = runtimeMessages.protectedAnswersLocked;
  const askForPassphrase = () => {
    requirePassphrase();
    setAnnouncement(intl.formatMessage(passphraseNotice));
    setPassphraseDialog({ show: true, choosing: !passphraseChosen });
  };

  const openAddPanel = (relation: Relation, anchor: Person) => {
    if (detailsLocked) {
      askForPassphrase();
      return;
    }
    // No panel opens before the wording is chosen: the question comes first.
    if (framingUnanswered) {
      setFramingOpen(true);
      return;
    }
    // The new person, then the unnamed parents and stand-ins the addition
    // may need, fixed so the people drawn while the form is filled in are
    // the ones added.
    const ids = Array.from({ length: 8 }, () => uuid());
    setPanel({
      open: true,
      key: uuid(),
      mode: { kind: 'add', relation, anchor, ids },
    });
  };

  const openAdd = (relation: Relation) => {
    if (menuPerson) openAddPanel(relation, menuPerson);
  };

  // How far the family is from what the researcher requires (or recommends)
  // before the participant continues.
  const completeness = stage.completeness;
  const completenessWording = useMemo(
    () => completenessWordingFrom(stageWording),
    [stageWording],
  );
  // The name question, and the hint beneath it.
  const nameField = useMemo(
    () => ({
      prompt: stageWording.text('nodeConfiguration', 'nameField', 'prompt'),
      hint: stageWording.text('nodeConfiguration', 'nameField', 'hint'),
    }),
    [stageWording],
  );
  const progress = useMemo(
    () =>
      completeness
        ? evaluateCompleteness(
            family,
            completeness.scope,
            (person) =>
              missingDetailsFor(
                person,
                requiredFormVariables(person),
                config.genderIdentity !== undefined,
              ).length > 0,
          )
        : null,
    [family, completeness, requiredFormVariables, config],
  );
  const [trackerOpen, setTrackerOpen] = useState(false);

  // Reaching a nomination prompt puts away whatever was under way in
  // building the family, in the render that reaches it. Seeded `false`, so a
  // stage that opens on a nomination prompt puts it away too.
  const nominating = nomination !== undefined;
  const [wasNominating, setWasNominating] = useState(false);
  if (nominating !== wasNominating) {
    setWasNominating(nominating);
    if (nominating) {
      setDraft(null);
      setPanel((current) => (current ? { ...current, open: false } : null));
      setTool('pointer');
      setLinkingId(null);
      setChosenPair(null);
      setConnectNotice(null);
      setHoveredId(null);
      setFocusedId(null);
      setTrackerOpen(false);
    }
  }

  // A complete checklist tells the interview the stage is ready, which marks
  // the Next button.
  const { updateReady } = useReadyForNextStage();
  const checklistComplete =
    progress !== null &&
    progress.items.length === 0 &&
    !(participantFraming && chosenFraming === undefined);
  useEffect(() => {
    updateReady(checklistComplete);
  }, [updateReady, checklistComplete]);

  // Next is held back, with the list of what is still needed shown, until
  // the family is complete. A recommendation lets the participant through on
  // pressing Next again, but only past what that list showed them: once the
  // family changes so that something new is recommended, the next press
  // shows the list again. Answering or adding what was listed only shortens
  // it, and lets them through.
  // (Pressing Next closes the list, as a press outside it, before this runs;
  // so a recommendation remembers what it has shown instead.)
  const shownBeforeNext = useRef<ShownRecommendations>(new Set());
  const completeEnoughToLeave = (direction: Direction) => {
    if (direction !== 'forwards' || !progress || !completeness) return true;
    // Only the family's own prompt asks for it to be complete.
    if (nomination) return true;
    if (progress.items.length === 0) return true;
    if (
      completeness.enforcement === 'recommended' &&
      recommendationsCover(shownBeforeNext.current, progress.items)
    ) {
      return true;
    }
    shownBeforeNext.current = recommendationsShown(progress.items);
    setTrackerOpen(true);
    return false;
  };

  // When the stage records each person's relationship to the participant, it
  // is worked out afresh from the family whenever the participant leaves, in
  // whichever direction, as the labels are: written for everyone connected
  // to the participant, named or not, and cleared from anyone who holds one
  // but is no longer connected. The participant has none. It is not typed
  // input, and only text attributes can be encrypted, so it never waits for
  // the passphrase.
  const saveRelationships = async () => {
    const attribute = config.relationshipToParticipantAttribute;
    if (!attribute) return;
    await Promise.all(
      relationshipWrites(nodes, family, config, attribute).map((write) =>
        dispatch(
          updateNode({
            nodeId: write.personId,
            attributePatch:
              write.relationship === undefined
                ? { set: {}, unset: [attribute] }
                : { set: { [attribute]: [write.relationship] }, unset: [] },
            currentStep,
          }),
        ),
      ),
    );
  };

  // Everyone the participant left unnamed is given a label as their name, in
  // the participant's language and choice of words, so they can be recognised
  // in the rest of the interview. The participant's own node is given "You",
  // unless it already holds a name. The labels are saved whenever the
  // participant moves on — to another prompt or out of the stage, forwards,
  // back, or to another stage — before the next stage reads the family.
  //
  // The stage's metadata records who holds a generated label, by the
  // fingerprint of the value written (ciphertext, when the name attribute is
  // encrypted), so that on a return visit those people are unnamed again and
  // are given fresh labels when the participant leaves, while a name written
  // since on another stage no longer matches and is never overwritten.
  //
  // An encrypted label is written with the interview's key. Without it,
  // going on waits for the participant to enter the passphrase; going back
  // leaves the labels to be saved when they next leave. When no passphrase
  // can ever put the key in force, they are never saved.
  //
  // A label the session refuses keeps the participant on the stage, told why,
  // and those written before it are still recorded as labels, so trying
  // again writes only what is left.
  const saveGeneratedLabels = async (direction: Direction) => {
    // Every encrypted name is decrypted first, so that no label repeats a
    // typed name still being decrypted.
    const decrypted = unlocked ? await decryption.decryptAll(nodes) : undefined;
    const current = decrypted
      ? participantsFamily(
          readFamily(
            nodes,
            edges,
            config,
            generatedLabels,
            decrypted,
            standInIds,
          ),
        )
      : family;
    // The participant's node is saved as "You", as the canvas shows them,
    // unless it already holds a name.
    const saved = new Map([
      ...participantLabel(current, words),
      ...generateLabels(current, framing, contentFormat, words),
    ]);
    const { held, toWrite } = labelWrites(
      current,
      saved,
      config.nameAttribute,
      decrypted ?? decryptedNames,
    );
    if (toWrite.size > 0 && namesLocked) {
      if (direction === 'backwards') return true;
      askForPassphrase();
      return false;
    }
    // A Map, not an object literal, so that a person whose id is
    // `__proto__` is recorded like any other.
    const record = new Map<string, string>();
    for (const [personId, stored] of held) {
      record.set(personId, nameFingerprint(stored));
    }
    let refused: MessageDescriptor | undefined;
    for (const [personId, label] of toWrite) {
      const result = await dispatch(
        updateNode({
          nodeId: personId,
          attributePatch: {
            set: { [config.nameAttribute]: label },
            unset: [],
          },
          currentStep,
        }),
      );
      refused = writeFailureMessage(result);
      if (refused) break;
      // The value as stored, which encryption may have turned to ciphertext.
      const written = updateNode.fulfilled.match(result)
        ? readOwnProperty(
            result.payload.attributePatch.set,
            config.nameAttribute,
          )
        : undefined;
      if (written !== undefined) record.set(personId, nameFingerprint(written));
    }
    writeSharedRecord({ generatedLabels: Object.fromEntries(record) });
    if (refused) {
      showToast({
        description: intl.formatMessage(refused),
        variant: 'destructive',
        anchor: direction === 'backwards' ? 'backward' : 'forward',
      });
      return false;
    }
    return true;
  };

  // The stage is not left while an answer it requires is missing: the
  // completeness requirement (above), and, when the participant chooses the
  // wording, their choice, which the saved labels are written in. Going on
  // without it opens the choice again. Going back is not held up, and saves
  // no labels: they are saved in the chosen words when the participant
  // next leaves.
  useBeforeNext(async (direction) => {
    if (framingUnanswered) {
      if (direction === 'forwards') {
        setFramingOpen(true);
        return false;
      }
      await saveRelationships();
      return true;
    }
    if (!completeEnoughToLeave(direction)) return false;
    await saveRelationships();
    return saveGeneratedLabels(direction);
  });

  // Each item in the list leads to where it is resolved: adding the missing
  // parent, or the person's details, which ask about their siblings and
  // children.
  // Answering from the list that a person has no siblings or children
  // records it as the details panel's question would. "Don't know" is
  // answered in the panel.
  const handleTrackerAnswer = async (item: CompletenessItem) => {
    const attribute = config.relativesNotRecordedAttribute;
    const person = family.byId.get(item.personId);
    if (!attribute || !person) return;
    if (item.kind !== 'siblings' && item.kind !== 'children') return;
    const group = RELATIVES_NOT_RECORDED[item.kind];
    const recorded = person.relativesNotRecorded.filter(
      (value) => value !== group.none && value !== group.unknown,
    );
    await recordChange(() =>
      dispatch(
        updateNode({
          nodeId: person.id,
          attributePatch: {
            set: { [attribute]: [...recorded, group.none] },
            unset: [],
          },
          currentStep,
        }),
      ),
    );
    const relatives =
      item.kind === 'siblings' ? 'brothers or sisters' : 'children';
    setAnnouncement(
      person.isEgo
        ? `Recorded that you have no biological ${relatives}.`
        : `Recorded that ${displayName(person.id)} has no biological ${relatives}.`,
    );
  };

  const handleTrackerItem = (item: CompletenessItem) => {
    const person = family.byId.get(item.personId);
    if (!person) return;
    chooseTool('pointer');
    if (item.kind === 'parents') {
      openAddPanel('parent', person);
    } else {
      openEdit(
        person.id,
        item.kind === 'siblings'
          ? 'sibling'
          : item.kind === 'children'
            ? 'child'
            : undefined,
      );
    }
  };

  // Editing opens while the passphrase is not in force too: the form shows
  // each answer it protects as a locked field, and the other answers can be
  // changed (see `PersonForm`).
  const openEdit = (personId: string, addAfterwards?: 'sibling' | 'child') => {
    if (framingUnanswered) {
      setFramingOpen(true);
      return;
    }
    const person = family.byId.get(personId);
    if (!person) return;
    setPanel({
      open: true,
      key: uuid(),
      mode: { kind: 'edit', person },
      ...(addAfterwards ? { addAfterwards } : {}),
    });
  };

  const closePanel = () =>
    setPanel((current) => (current ? { ...current, open: false } : null));

  // Cancelling (or dismissing the panel) takes away the person being added.
  const cancelPanel = () => {
    setDraft(null);
    closePanel();
  };

  const handleDraftChange = (next: PersonDraft) => {
    if (!panel?.open || panel.mode.kind !== 'add') return;
    setDraft({
      ...next,
      anchorId: panel.mode.anchor.id,
      ids: panel.mode.ids,
    });
  };

  // Keyboard focus shows the menu; focus from a click (or returned there by
  // the panel after a click) does not, so for a mouse user the menu follows
  // the pointer alone. Browsers differ in whether focus a script moves (the
  // panel returning it) is :focus-visible, so the input last used decides
  // that, alike in every browser.
  const lastInput = useRef<'pointer' | 'keyboard' | null>(null);
  useEffect(() => {
    const pointer = () => {
      lastInput.current = 'pointer';
    };
    const keyboard = () => {
      lastInput.current = 'keyboard';
    };
    document.addEventListener('pointerdown', pointer, true);
    document.addEventListener('keydown', keyboard, true);
    return () => {
      document.removeEventListener('pointerdown', pointer, true);
      document.removeEventListener('keydown', keyboard, true);
    };
  }, []);
  const handleFocusPerson = (personId: string, event: React.FocusEvent) => {
    setLastFocusedId(personId);
    if (
      lastInput.current !== 'pointer' &&
      event.target instanceof Element &&
      event.target.matches(':focus-visible')
    ) {
      setFocusedId(personId);
      // The canvas does not scroll; keyboard focus pans to the person, clear
      // of the prompt and the toolbar.
      const element = nodeRefs.current.get(personId);
      if (element) reveal(element);
    }
  };

  // The mouse shows a person's menu while it is over them. Coming to rest on
  // someone waits a moment, so the pointer crossing the family on its way
  // elsewhere does not open menus as it goes; once a menu shows, moving to
  // someone else moves it at once. Leaving waits a moment too, so the
  // pointer can cross the gap between the person and a button.
  const hoverEnterTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pendingHoverId = useRef<string | null>(null);
  const hoverLeaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(hoverEnterTimer.current);
      clearTimeout(hoverLeaveTimer.current);
    },
    [],
  );
  const cancelHoverEnter = () => {
    clearTimeout(hoverEnterTimer.current);
    hoverEnterTimer.current = undefined;
    pendingHoverId.current = null;
  };
  const cancelHoverLeave = () => {
    clearTimeout(hoverLeaveTimer.current);
    hoverLeaveTimer.current = undefined;
  };
  const handlePersonPointerEnter = (
    personId: string,
    event: React.PointerEvent,
  ) => {
    if (event.pointerType !== 'mouse') return;
    cancelHoverLeave();
    // The connector line, and a menu already showing (for the mouse, the
    // keyboard or a first visit), follow at once.
    if (tool !== 'pointer' || menuPersonId !== null) {
      cancelHoverEnter();
      setHoveredId(personId);
      return;
    }
    if (pendingHoverId.current === personId) return;
    cancelHoverEnter();
    pendingHoverId.current = personId;
    hoverEnterTimer.current = setTimeout(() => {
      hoverEnterTimer.current = undefined;
      pendingHoverId.current = null;
      setHoveredId(personId);
    }, HOVER_OPEN_DELAY);
  };
  const handlePersonPointerLeave = (event: React.PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    cancelHoverEnter();
    cancelHoverLeave();
    // The connector line lets go of a person at once; the add menu waits.
    if (tool !== 'pointer') setHoveredId(null);
    else {
      hoverLeaveTimer.current = setTimeout(() => {
        hoverLeaveTimer.current = undefined;
        setHoveredId(null);
      }, 300);
    }
  };
  // Browsers differ in telling a person the pointer has left them: none does
  // when the element under the pointer goes (the menu button that opened the
  // panel), and Firefox does not when the page moves under a still pointer.
  // So where the pointer moves decides it alike in every browser: over a
  // person, it is over them; anywhere else on the stage (the panel
  // included), it has left whoever it was over, as leaving them does.
  const handleStagePointerMove = (event: React.PointerEvent) => {
    // A drag (the canvas panned, a button held) is not hovering.
    if (event.pointerType !== 'mouse' || event.buttons !== 0) return;
    const over =
      event.target instanceof Element ? personIdAt(event.target) : undefined;
    if (over) {
      if (over !== hoveredId || hoverLeaveTimer.current !== undefined) {
        handlePersonPointerEnter(over, event);
      }
    } else if (pendingHoverId.current !== null) {
      cancelHoverEnter();
    } else if (hoveredId !== null && hoverLeaveTimer.current === undefined) {
      handlePersonPointerLeave(event);
    }
  };

  // A touch screen has no hover, so a tap leaves the person's menu showing
  // once their details panel closes.
  const lastPointerType = useRef<string | null>(null);

  // Selecting a person (click, tap, Enter or Space) opens their details. The
  // panel returns focus to them when it closes.
  const handleActivate = (personId: string) => {
    // Without the passphrase, selecting still opens a person's details, but
    // nominating, connecting and disconnecting wait for it.
    if (detailsLocked && (nomination || tool !== 'pointer')) {
      setLastFocusedId(personId);
      askForPassphrase();
      return;
    }
    // Before the wording is chosen, selecting someone asks for it instead.
    if (framingUnanswered) {
      setFramingOpen(true);
      return;
    }
    if (nomination) {
      setLastFocusedId(personId);
      const person = family.byId.get(personId);
      if (!person) return;
      if (!canSelect(person)) return;
      const { attribute } = nomination;
      const nominated = isNominated(person);
      void recordChange(() =>
        dispatch(
          updateNode({
            nodeId: personId,
            attributePatch: { set: { [attribute]: !nominated }, unset: [] },
            currentStep,
          }),
        ),
      );
      return;
    }
    if (tool !== 'pointer') {
      handlePairSelect(personId);
      return;
    }
    setLastFocusedId(personId);
    if (lastPointerType.current === 'touch') setFocusedId(personId);
    lastPointerType.current = null;
    openEdit(personId);
  };

  // Roving focus: the family is a single tab stop, and the arrow keys move
  // between people by where they sit in the tree.
  // Someone a nomination prompt cannot apply to is reached with the arrow
  // keys, to hear why, but is never the tab stop.
  const tabStopId = [
    lastFocusedId,
    family.egoId,
    ...family.people.map((person) => person.id),
  ].find((id) => {
    const person = id ? family.byId.get(id) : undefined;
    return person !== undefined && (!nomination || canSelect(person));
  });

  const handleNodeKeyDown = (
    personId: string,
    event: React.KeyboardEvent<HTMLButtonElement>,
  ) => {
    focusNeighbourInDirection(nodeRefs.current, personId, event);
  };

  // Clicking anywhere on the stage but a person hides the add menu. The side
  // panel is portalled out of the stage's DOM, so its clicks (which still
  // bubble here through React) are ignored.
  const handleStagePointerDown = (event: React.PointerEvent) => {
    const { target, currentTarget } = event;
    // For a mouse, the menu follows the pointer alone: a press anywhere lets
    // go of the menu keyboard focus (or a first visit) showed, so it does not
    // come back each time the pointer leaves a person.
    if (event.pointerType === 'mouse') setFocusedId(null);
    if (
      target instanceof Element &&
      currentTarget.contains(target) &&
      !target.closest(PERSON_OR_MENU)
    ) {
      setFocusedId(null);
      setHoveredId(null);
      setLinkingId(null);
      setConnectNotice(null);
      if (linkingId) setAnnouncement('');
    }
  };

  // Focus leaving the family for the rest of the page (Tab past the canvas)
  // hides the add menu. Focus moving into the side panel keeps it for when
  // the panel closes; focus moving to nothing (a click on a non-focusable
  // area) is left to the pointer handler above.
  const handleCanvasBlur = (event: React.FocusEvent) => {
    const next = event.relatedTarget;
    if (
      next instanceof Element &&
      !event.currentTarget.contains(next) &&
      !next.closest('[data-testid="pedigree-person-panel"]')
    ) {
      setFocusedId(null);
    }
  };

  const linkAttributes = (link: PlannedLink) => linkAttributesFor(config, link);

  const linkEdge = (link: PlannedLink) => ({
    from: link.source,
    to: link.target,
    type: config.relationshipType,
    attributeData: linkAttributes(link),
  });

  const twinEdge = (twin: PlannedTwin) => ({
    from: twin.source,
    to: twin.target,
    type: config.relationshipType,
    attributeData: twinAttributesFor(config, twin),
  });

  // Records a parent or partner link again: its kind, and whether the parent
  // carried the pregnancy or the partners are together. A carrier not known
  // any more leaves nothing recorded.
  const writeLinkUpdate = (update: {
    linkId: string;
    kind: PedigreeRelationshipKind;
    isGestationalCarrier: boolean | undefined;
    isCurrentPartner?: boolean;
  }) =>
    dispatch(
      updateEdge({
        edgeId: update.linkId,
        attributePatch: {
          set: {
            [config.kindAttribute]: [update.kind],
            ...(update.kind === 'partner'
              ? {
                  [config.currentPartnerAttribute]:
                    update.isCurrentPartner ?? true,
                }
              : update.isGestationalCarrier === undefined
                ? {}
                : {
                    [config.gestationalCarrierAttribute]:
                      update.isGestationalCarrier,
                  }),
          },
          unset:
            update.kind !== 'partner' &&
            update.isGestationalCarrier === undefined
              ? [config.gestationalCarrierAttribute]
              : [],
        },
      }),
    );

  // Links rewritten before a refused write, put back as the family recorded
  // them.
  const restoreLinks = async (linkIds: readonly string[]) => {
    for (const linkId of linkIds) {
      const recorded = family.links.find((link) => link.id === linkId);
      if (!recorded) continue;
      await writeLinkUpdate({
        linkId,
        kind: recorded.kind,
        isGestationalCarrier: recorded.isGestationalCarrier,
        isCurrentPartner: recorded.isCurrentPartner,
      });
    }
  };

  const addLink = (link: PlannedLink) =>
    dispatch(addEdge({ ...linkEdge(link), currentStep })).unwrap();

  // An answer that someone has no siblings or children, or that the
  // participant doesn't know, is withdrawn once the family records one: read
  // from the family as stored after each change to it, so whoever the change
  // gives a sibling or child — not only the person it was made to — loses an
  // answer it contradicts.
  const withdrawContradictedAnswers = async () => {
    const notRecordedAttribute = config.relativesNotRecordedAttribute;
    if (!notRecordedAttribute) return;
    const state = store.getState();
    const latest = participantsFamily(
      readFamily(
        getNetworkNodes(state, displayedStep),
        getNetworkEdges(state, displayedStep),
        config,
      ),
    );
    for (const [personId, kept] of answersContradictedBy(latest)) {
      await dispatch(
        updateNode({
          nodeId: personId,
          attributePatch: {
            set: { [notRecordedAttribute]: kept },
            unset: [],
          },
          currentStep,
        }),
      );
    }
  };

  // The family as stored now, with the stand-ins recorded now (`marked`, or
  // else the family's record, `storedSharedRecord`).
  const latestFamily = (
    marked: ReadonlySet<string> = new Set(storedSharedRecord().standIns),
  ) => {
    const state = store.getState();
    return participantsFamily(
      readFamily(
        getNetworkNodes(state, displayedStep),
        getNetworkEdges(state, displayedStep),
        config,
        generatedLabels,
        decryptedNames,
        marked,
      ),
    );
  };

  // Records the stand-ins `added` as the stage's, and takes off its record
  // anyone no longer a stand-in: someone removed, or named, described or
  // related further, who is someone in their own right from then on.
  const recordStandIns = (added: readonly string[] = []) => {
    const marked = new Set([...storedSharedRecord().standIns, ...added]);
    const latest = latestFamily(marked);
    writeSharedRecord({
      standIns: [...marked].filter((id) => isStandIn(latest, id)),
    });
  };

  // The stand-in rule (`planStandIns`), kept after every change to the
  // family, read as stored: anyone a change leaves with one genetic parent
  // is given a stand-in for the other, a stand-in whose place a genetic
  // parent fills gives way, a stand-in's sex at birth follows the other
  // genetic parent's, and identical twins whose genetic parents now differ
  // are not known to be identical. Resolves to the write the session
  // refused, if one was. `family` is the family as this render read it,
  // before the change: the genetic ties the change recorded tell who took a
  // stand-in's place.
  const keepStandInRule = async () =>
    applyStandIns(
      planStandIns(
        latestFamily(),
        uuid,
        config.sexAssignedAtBirthAttribute,
        family,
      ),
    );

  // Writes what keeping the stand-in rule changes, stopping at the first
  // write the session refuses, which it resolves to. Stand-ins are taken
  // away only once every other change is stored, so a refusal leaves no one
  // without the parent they stood in for. Asked again of the family after
  // the next change, the rule writes only what is left.
  const applyStandIns = async ({
    people: standIns = [],
    links: standInLinks = [],
    updatedPeople = [],
    changedTwins = [],
    removedLinkIds = [],
    removedPersonIds = [],
  }: Partial<StandInChanges>) => {
    if (standIns.length > 0 || standInLinks.length > 0) {
      const added = await dispatch(
        addNodesAndEdges({
          nodes: standIns.map((person) => ({
            type: config.personType,
            attributeData: person.details,
            modelData: { [entityPrimaryKeyProperty]: person.id },
          })),
          edges: standInLinks.map(linkEdge),
          currentStep,
        }),
      );
      if (writeFailureMessage(added)) return added;
      recordStandIns(standIns.map((person) => person.id));
    }
    for (const person of updatedPeople) {
      const updated = await dispatch(
        updateNode({
          nodeId: person.id,
          attributePatch: { set: person.details, unset: person.unset ?? [] },
          currentStep,
        }),
      );
      if (writeFailureMessage(updated)) return updated;
    }
    for (const { linkId, zygosity } of changedTwins) {
      const redescribed = await dispatch(
        updateEdge({
          edgeId: linkId,
          attributePatch: {
            set: { [config.kindAttribute]: [TWIN_KIND_BY_ZYGOSITY[zygosity]] },
            unset: [],
          },
        }),
      );
      if (writeFailureMessage(redescribed)) return redescribed;
    }
    for (const linkId of removedLinkIds) dispatch(deleteEdge(linkId));
    for (const personId of removedPersonIds) dispatch(deleteNode(personId));
    recordStandIns();
    return undefined;
  };

  // A stand-in the session refused to write after a change made on the
  // canvas (no panel is open to keep): the participant is told why, and the
  // rule is kept again after their next change.
  const reportRefusedStandIn = (
    refused: Awaited<ReturnType<typeof keepStandInRule>>,
  ) => {
    const message = refused ? writeFailureMessage(refused) : undefined;
    if (!message) return;
    showToast({
      description: intl.formatMessage(message),
      variant: 'destructive',
      anchor: 'forward',
    });
  };

  // A family read on opening the stage that does not keep the stand-in rule
  // (one saved before this version, or changed by another stage) is brought
  // into line once, as after any change, so the participant sees it as it
  // will be saved and the saved family matches one made here: stand-ins are
  // added, give way, and take the sex at birth that follows, in one piece.
  const standInsChecked = useRef(false);
  const addMissingStandIns = useEffectEvent(async () => {
    // No change led here: the family is read as it was left.
    const changes = planStandIns(
      latestFamily(),
      uuid,
      config.sexAssignedAtBirthAttribute,
      undefined,
    );
    if (!changesAnything(changes)) return;
    reportRefusedStandIn(await applyStandIns(changes));
  });
  useEffect(() => {
    if (!family.egoId || standInsChecked.current) return;
    standInsChecked.current = true;
    void addMissingStandIns();
  }, [family.egoId]);

  // The panel closes once what the participant entered is stored, with
  // everything it changes in the family (twins, stand-ins, and stand-ins
  // giving way). A write the session refuses (a protected answer whose key
  // went, say) keeps it open with their answers and says why, so they can
  // save again.
  const submitPanel = async (
    result: PersonFormResult,
  ): Promise<FormSubmissionResult> => {
    if (!panel) return { success: true };
    const { mode } = panel;
    // Without the key (it went while the panel was open) a new person's
    // details could not be saved, so the panel stays open until the
    // passphrase is entered. An edit saves without it: the form leaves out
    // every answer that the key protects.
    if (detailsLocked && mode.kind === 'add') {
      askForPassphrase();
      return { success: false };
    }
    const typedName = readOwnProperty(result.set, config.nameAttribute);

    if (mode.kind === 'edit') {
      // A change of sex at birth withdraws the person from every prompt
      // limited to the other sex, so no nomination stands for someone the
      // prompt excludes.
      const sexAttribute = config.sexAssignedAtBirthAttribute;
      const sexValue = readOwnProperty(result.set, sexAttribute);
      const sexAssignedAtBirth = Array.isArray(sexValue)
        ? String(sexValue[0])
        : result.unset.includes(sexAttribute)
          ? undefined
          : mode.person.sexAssignedAtBirth;
      // Nothing is saved that would leave someone outside the family: a twin
      // link unticked, or a stand-in giving way to a parent re-described as
      // genetic, that is their only connection to the participant.
      const editCutOff = cutOffNotice({
        linkKinds: new Map(
          (result.linkUpdates ?? []).map((update) => [
            update.linkId,
            update.kind,
          ]),
        ),
        sexes: new Map([
          [mode.person.id, sexAssignedAtBirth],
          ...(result.clearedSexIds ?? []).map((id) => [id, undefined] as const),
        ]),
        twins: result.twinChanges?.added,
        removedLinkIds: result.twinChanges?.removedLinkIds,
      });
      if (editCutOff) {
        return { success: false, formErrors: [editCutOff] };
      }
      const set = { ...result.set };
      for (const attribute of nominationsWithdrawnBy(
        stage.nominationPrompts ?? [],
        mode.person.attributes,
        sexAssignedAtBirth,
      )) {
        writeOwnProperty(set, attribute, false);
      }
      const updated = await dispatch(
        updateNode({
          nodeId: mode.person.id,
          attributePatch: {
            set,
            unset: result.unset.filter(
              (variable) => !Object.hasOwn(set, variable),
            ),
          },
          currentStep,
        }),
      );
      if (writeFailureMessage(updated)) return writeSubmissionResult(updated);
      // A genetic parent beside them recorded with the sex at birth they
      // were just given has theirs cleared, to be answered again: the newest
      // answer wins (`sexAnswerGivesWay`). Nobody whose sex at birth is not
      // known is withdrawn from a prompt limited to one sex.
      for (const personId of result.clearedSexIds ?? []) {
        const cleared = await dispatch(
          updateNode({
            nodeId: personId,
            attributePatch: { set: {}, unset: [sexAttribute] },
            currentStep,
          }),
        );
        if (writeFailureMessage(cleared)) {
          return writeSubmissionResult(cleared);
        }
      }
      // A sex at birth the participant chose for a stand-in, rather than the
      // one that followed from the other genetic parent, is something they
      // told about them: they are someone in their own right from then on,
      // so the stand-in rule neither changes it nor has them give way.
      if (
        sexAssignedAtBirth !== mode.person.sexAssignedAtBirth &&
        isStandIn(family, mode.person.id)
      ) {
        writeSharedRecord({
          standIns: storedSharedRecord().standIns.filter(
            (id) => id !== mode.person.id,
          ),
        });
      }
      // A name typed for someone whose label was saved is theirs now, even
      // when it is the same words.
      if (
        typeof typedName === 'string' &&
        typedName.trim() !== '' &&
        Object.hasOwn(generatedLabels, mode.person.id)
      ) {
        writeSharedRecord({
          generatedLabels: Object.fromEntries(
            Object.entries(storedSharedRecord().generatedLabels).filter(
              ([personId]) => personId !== mode.person.id,
            ),
          ),
        });
      }

      // The person's links and their twins' carriers are saved together or
      // not at all: a refusal, of them or of the twin changes after them,
      // puts back the links already rewritten, so no twin is left carried by
      // someone else.
      const relinkedIds: string[] = [];
      for (const update of result.linkUpdates ?? []) {
        const relinked = await writeLinkUpdate(update);
        if (writeFailureMessage(relinked)) {
          await restoreLinks(relinkedIds);
          return writeSubmissionResult(relinked);
        }
        relinkedIds.push(update.linkId);
      }
      // Twins answered identical are given the same biological parents and
      // donors (`identicalParentLinks`); a stand-in in the place of one of
      // them gives way below (`keepStandInRule`).
      const addedParentEdgeIds: string[] = [];
      for (const link of result.identicalParentLinks ?? []) {
        const added = await dispatch(
          addEdge({ ...linkEdge(link), currentStep }),
        );
        if (writeFailureMessage(added)) {
          for (const edgeId of addedParentEdgeIds) dispatch(deleteEdge(edgeId));
          await restoreLinks(relinkedIds);
          return writeSubmissionResult(added);
        }
        if (addEdge.fulfilled.match(added)) {
          addedParentEdgeIds.push(added.payload.edgeId);
        }
      }
      // Twins answered, re-described or no longer twins. Saving again after a
      // refusal writes only what is left: the form reads the twins from the
      // family as stored.
      const twinChanges = result.twinChanges;
      if (twinChanges) {
        for (const twin of twinChanges.added) {
          const twinned = await dispatch(
            addEdge({ ...twinEdge(twin), currentStep }),
          );
          if (writeFailureMessage(twinned)) {
            await restoreLinks(relinkedIds);
            return writeSubmissionResult(twinned);
          }
        }
        for (const { linkId, zygosity } of twinChanges.changed) {
          const redescribed = await dispatch(
            updateEdge({
              edgeId: linkId,
              attributePatch: {
                set: {
                  [config.kindAttribute]: [TWIN_KIND_BY_ZYGOSITY[zygosity]],
                },
                unset: [],
              },
            }),
          );
          if (writeFailureMessage(redescribed)) {
            await restoreLinks(relinkedIds);
            return writeSubmissionResult(redescribed);
          }
        }
        for (const linkId of twinChanges.removedLinkIds) {
          dispatch(deleteEdge(linkId));
        }
      }
      // A parent re-described, or a parent's sex at birth changed, may leave
      // someone needing a stand-in, or let one give way.
      const refusedStandIn = await keepStandInRule();
      if (refusedStandIn) return writeSubmissionResult(refusedStandIn);
      closePanel();
      // A parent re-described as biological gives the person siblings, and
      // the parent a child.
      await withdrawContradictedAnswers();
      const answers = result.relativesAnswers ?? {};
      if (Object.keys(answers).length > 0) {
        setSaidYes((current) =>
          new Map(current).set(mode.person.id, {
            ...current.get(mode.person.id),
            ...Object.fromEntries(
              Object.entries(answers).map(([group, answer]) => [
                group,
                answer === 'yes',
              ]),
            ),
          }),
        );
      }
      setAnnouncement('Details saved.');
      // Said to have the siblings or children the list asked for, the
      // participant goes on to adding one, to the person as the family now
      // stores them, with the answers just saved.
      const addAfterwards = panel.addAfterwards;
      if (
        addAfterwards &&
        answers[addAfterwards === 'sibling' ? 'siblings' : 'children'] === 'yes'
      ) {
        const person = latestFamily().byId.get(mode.person.id);
        if (person) openAddPanel(addAfterwards, person);
      }
      return { success: true };
    }

    if (!result.request) {
      closePanel();
      setDraft(null);
      return { success: true };
    }
    const plan = planAddition(
      family,
      config,
      mode.anchor.id,
      mode.ids,
      result.set,
      result.request,
    );
    const newPersonId = plan.people[0]?.id ?? '';
    // Nor is an addition that makes a stand-in give way where they were
    // someone's only connection to the participant.
    const addCutOff = cutOffNotice({
      people: plan.people,
      links: plan.links,
      twins: plan.twins,
      removedLinkIds: plan.removedLinkIds,
      removedPersonIds: plan.removedPersonIds,
    });
    if (addCutOff) return { success: false, formErrors: [addCutOff] };
    // Everyone the addition draws, and how they are related, is saved as one
    // change, or not at all, so nothing observing the session sees part of
    // it.
    const added = await dispatch(
      addNodesAndEdges({
        nodes: plan.people.map((person) => ({
          type: config.personType,
          attributeData: person.details,
          modelData: { [entityPrimaryKeyProperty]: person.id },
          // What the participant typed is written encrypted where the study
          // encrypts it.
          useEncryption: encryptDetails,
        })),
        edges: [
          ...plan.links.map(linkEdge),
          ...(plan.twins ?? []).map(twinEdge),
        ],
        currentStep,
      }),
    );
    if (writeFailureMessage(added)) return writeSubmissionResult(added);
    recordStandIns(plan.standInIds);
    // A stand-in whose place the addition fills gives way, and identical
    // twins whose genetic parents it makes differ are not known to be
    // identical (`planStandIns`).
    const refusedGiveWay = await applyStandIns({
      updatedPeople: plan.updatedPeople,
      changedTwins: plan.changedTwins,
      removedLinkIds: plan.removedLinkIds,
      removedPersonIds: plan.removedPersonIds,
    });
    // The new sibling's twins were carried by whoever carried them. A
    // refusal puts back the twins' carriers already recorded again, with the
    // addition taken back below.
    let refusedCarrier: Awaited<ReturnType<typeof writeLinkUpdate>> | undefined;
    const recarriedLinkIds: string[] = [];
    for (const update of refusedGiveWay ? [] : (plan.carrierUpdates ?? [])) {
      const recarried = await writeLinkUpdate(update);
      if (writeFailureMessage(recarried)) {
        refusedCarrier = recarried;
        break;
      }
      recarriedLinkIds.push(update.linkId);
    }
    if (refusedCarrier) await restoreLinks(recarriedLinkIds);
    const refused = refusedGiveWay ?? refusedCarrier;
    if (refused) {
      // The addition is taken back with it, so it is still saved as one
      // change or not at all, and saving again adds everyone once. A
      // stand-in whose sex at birth already followed the addition keeps it
      // until then.
      if (addNodesAndEdges.fulfilled.match(added)) {
        for (const edge of added.payload.edges) {
          dispatch(deleteEdge(edge.edgeId));
        }
      }
      for (const person of plan.people) dispatch(deleteNode(person.id));
      recordStandIns();
      return writeSubmissionResult(refused);
    }
    closePanel();
    await withdrawContradictedAnswers();
    // Recorded: the people drawn are now the family's own.
    setDraft(null);
    setJustAddedId(newPersonId);
    return { success: true };
  };

  // Whatever the panel saves is one step of the family's history.
  const handleSubmit = (result: PersonFormResult) =>
    recordChange(() => submitPanel(result));

  // Ending connecting or disconnecting, however it ends, takes back what it
  // last said.
  const chooseTool = (next: Tool) => {
    setTool(next);
    setLinkingId(null);
    setConnectNotice(null);
    setChosenPair(null);
    setHoveredId(null);
    setFocusedId(null);
    setAnnouncement('');
  };

  const isYou = (id: string) => family.byId.get(id)?.isEgo === true;

  // Two people in a sentence, the participant first, as "you and …".
  const pairArgs = (a: string, b: string) => {
    const [first, second] = isYou(b) ? [b, a] : [a, b];
    return {
      firstIsYou: isYou(first),
      first: displayName(first),
      second: displayName(second),
    };
  };

  // People named together, as a list each of whose names is a value.
  const listOfNames = (ids: readonly string[]) =>
    ids.map((id) => displayName(id));

  // Why a change made in the panel is refused, as a form error, when it
  // would leave someone outside the participant's family
  // (`peopleCutOffByChange`); undefined when it leaves nobody out.
  const cutOffNotice = (change: FamilyChange) => {
    const cutOff = peopleCutOffByChange(
      family,
      change,
      config.sexAssignedAtBirthAttribute,
    );
    return cutOff.length === 0
      ? undefined
      : piped(wording.changeWouldCutOff, {
          count: cutOff.length,
          names: listOfNames(cutOff),
        }).text;
  };

  // The links between two people, in either direction.
  const linksBetween = (a: string, b: string) =>
    family.links
      .filter(
        (link) =>
          (link.source === a && link.target === b) ||
          (link.source === b && link.target === a),
      )
      .map((link) => link.id);

  const refuse = (notice: DynamicText) => {
    setConnectNotice(notice);
    setAnnouncement(notice.text);
  };

  const handlePairSelect = (personId: string) => {
    setLastFocusedId(personId);
    setConnectNotice(null);
    if (chosenPair) return;
    if (!linkingId) {
      setLinkingId(personId);
      const [verb, preposition] =
        tool === 'connect' ? ['connect', 'to'] : ['disconnect', 'from'];
      setAnnouncement(
        family.byId.get(personId)?.isEgo
          ? `Now select the person to ${verb} ${preposition} you.`
          : `Now select the person to ${verb} ${preposition} ${displayName(personId)}.`,
      );
      return;
    }
    if (linkingId === personId) {
      // Selecting the first person again lets them go.
      setLinkingId(null);
      setAnnouncement('');
      return;
    }
    // A pair has one link at most, so the people the tool cannot pair with
    // the first person are unavailable (see `pairUnavailable`).
    // Only the participant's family is drawn, so a connection that is the
    // only link between the participant and someone cannot be removed: they
    // would vanish from the tree. The participant connects them another way
    // first.
    if (tool === 'disconnect') {
      const cutOff = peopleCutOff(family, {
        linkIds: linksBetween(linkingId, personId),
      });
      // A stand-in's connection is not replaced by connecting anyone else:
      // they give way to the parent they stand in for, once added.
      const standInId = [linkingId, personId].find((id) =>
        isStandIn(family, id),
      );
      const childId = standInId === linkingId ? personId : linkingId;
      if (cutOff.length > 0) {
        refuse(
          standInId === undefined
            ? piped(wording.disconnectWouldCutOff, {
                count: cutOff.length,
                names: listOfNames(cutOff),
              })
            : piped(wording.disconnectStandIn, {
                childIsYou: family.byId.get(childId)?.isEgo === true,
                child: displayName(childId),
                standIn: displayName(standInId),
              }),
        );
        return;
      }
    }
    // The menu, or the confirmation, asks its own question now, so the
    // instruction to select someone is taken back.
    setAnnouncement('');
    setChosenPair({ firstId: linkingId, secondId: personId });
    if (tool === 'disconnect') void handleDisconnect(linkingId, personId);
  };

  const endConnecting = () => {
    setChosenPair(null);
    setLinkingId(null);
    setAnnouncement('');
  };

  // Undo and redo wait while a person's details are open (their answers are
  // not the family's yet), and while nothing in the family can be changed.
  const historyLocked = !!panel?.open || detailsLocked || wordingForced;
  // A pair half chosen to connect or disconnect is let go: the family it was
  // chosen in is not the one shown any more.
  const travel = async (direction: 'undo' | 'redo') => {
    if (historyLocked) return;
    endConnecting();
    setConnectNotice(null);
    await undoStore.getState()[direction]();
    setAnnouncement(direction === 'undo' ? 'Change undone.' : 'Change redone.');
  };
  // Ctrl+Z (⌘Z) undoes, and Ctrl+Shift+Z (⌘⇧Z) or Ctrl+Y redoes, anywhere on
  // the stage but in a text field, which keeps its own undo.
  const handleHistoryKeyDown = (event: React.KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey) return;
    if (!(event.metaKey || event.ctrlKey)) return;
    const key = event.key.toLowerCase();
    const direction =
      key === 'z'
        ? event.shiftKey
          ? 'redo'
          : 'undo'
        : key === 'y'
          ? 'redo'
          : null;
    if (!direction) return;
    const { target } = event;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    ) {
      return;
    }
    event.preventDefault();
    if (direction === 'undo' ? canUndo : canRedo) void travel(direction);
  };

  const handleConnect = async (connection: Connection) => {
    endConnecting();
    const link = planConnection(
      connection,
      family,
      config.sexAssignedAtBirthAttribute,
    );
    // A connection that makes a stand-in give way where they were someone's
    // only connection to the participant is refused, as a disconnection
    // that would leave them out is.
    // The newest answer wins: the biological parent a genetic kind takes
    // the place of is recorded as the kind of parent the participant said,
    // and whoever carried the child as not known to have, once someone else
    // is said to have carried them.
    const updates = connectionUpdates(connection, family);
    const cutOff = peopleCutOffByChange(
      family,
      {
        links: [link],
        linkKinds: new Map(
          updates.map((update) => [update.linkId, update.kind]),
        ),
      },
      config.sexAssignedAtBirthAttribute,
    );
    if (cutOff.length > 0) {
      refuse(
        piped(wording.changeWouldCutOff, {
          count: cutOff.length,
          names: listOfNames(cutOff),
        }),
      );
      return;
    }
    await recordChange(async () => {
      const relinkedIds: string[] = [];
      for (const update of updates) {
        const relinked = await writeLinkUpdate(update);
        if (writeFailureMessage(relinked)) {
          await restoreLinks(relinkedIds);
          reportRefusedStandIn(relinked);
          return;
        }
        relinkedIds.push(update.linkId);
      }
      await addLink(link);
      reportRefusedStandIn(await keepStandInRule());
      await withdrawContradictedAnswers();
    });
    setJustConnected(connection);
  };

  const handleDisconnect = async (firstId: string, secondId: string) => {
    const args = pairArgs(firstId, secondId);
    let removed = false;
    await confirm({
      title: showPiped(piped(wording.disconnectConfirmTitle, args)),
      description: text(wording.disconnectConfirmDescription),
      confirmLabel: intl.formatMessage(commonMessages.delete),
      intent: 'destructive',
      onConfirm: () => {
        removed = true;
      },
    });
    endConnecting();
    if (removed) {
      // A genetic parent disconnected leaves a stand-in in their place.
      await recordChange(async () => {
        for (const linkId of linksBetween(firstId, secondId)) {
          dispatch(deleteEdge(linkId));
        }
        reportRefusedStandIn(await keepStandInRule());
      });
      setAnnouncement(
        args.firstIsYou
          ? `The connection between you and ${args.second} was removed.`
          : `The connection between ${args.first} and ${args.second} was removed.`,
      );
    }
  };

  // Removing someone who is the only link between the participant and other
  // people removes those people too: only the participant's family is drawn,
  // so they would otherwise vanish from the tree while staying in the
  // interview. The confirmation names them.
  const handleRemove = async (personId: string) => {
    const name = displayName(personId);
    const { cutOffIds, linkIds } = planRemovePerson(family, personId);
    const removedIds = [personId, ...cutOffIds];
    // Focus goes on to someone who stays: a relative of the person removed,
    // or else the participant.
    const survivorId =
      family.links
        .flatMap((link) =>
          link.source === personId
            ? [link.target]
            : link.target === personId
              ? [link.source]
              : [],
        )
        .find((id) => !removedIds.includes(id)) ?? family.egoId;
    // Close the panel first: its focus trap would otherwise hold focus away
    // from the confirmation.
    closePanel();
    let removed = false;
    await confirm({
      title: showPiped(piped(wording.removeConfirmTitle, { name })),
      description: showPiped(
        piped(wording.removeConfirmDescription, {
          hasOthers: cutOffIds.length !== 0,
          count: cutOffIds.length,
          names: listOfNames(cutOffIds),
        }),
      ),
      confirmLabel: intl.formatMessage(commonMessages.delete),
      intent: 'destructive',
      // The dialog was opened from the person removed: once they are gone,
      // focus goes on to someone who stays; when nothing was removed, back
      // to them.
      finalFocus: () => {
        const returnTo = removed ? survivorId : personId;
        return returnTo ? (nodeRefs.current.get(returnTo) ?? null) : null;
      },
      onConfirm: () => {
        if (survivorId) setLastFocusedId(survivorId);
        removed = true;
        if (focusedId !== null && removedIds.includes(focusedId)) {
          setFocusedId(null);
        }
        setAnnouncement(
          cutOffIds.length === 0
            ? `${name} removed from your family.`
            : `${name} and ${cutOffIds.length === 1 ? 'one other person' : `${cutOffIds.length} other people`} removed from your family.`,
        );
      },
    });
    if (!removed) return;
    await recordChange(async () => {
      for (const linkId of linkIds) dispatch(deleteEdge(linkId));
      for (const id of removedIds) dispatch(deleteNode(id));
      // Removing a parent who tells half siblings apart leaves an unnamed
      // stand-in in their place, so the half-sibling answer is never lost
      // (ruling 22).
      reportRefusedStandIn(await keepStandInRule());
    });
  };

  // Escape in the add menu returns focus to its person; Escape on the person
  // hides the menu.
  // (+ and − zoom, in `PedigreeViewport` and the toolbar's area.)
  const handleCanvasKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape' && linkingId) {
      event.preventDefault();
      setLinkingId(null);
      setConnectNotice(null);
      setAnnouncement('');
      return;
    }
    if (event.key !== 'Escape' || !focusedId) return;
    event.preventDefault();
    const node = nodeRefs.current.get(focusedId);
    if (node && document.activeElement !== node) node.focus();
    else setFocusedId(null);
  };

  const panelTitle = (() => {
    if (!panel) return undefined;
    const { mode } = panel;
    const subject = mode.kind === 'add' ? mode.anchor : mode.person;
    return showPiped(
      piped(wording.panelTitle, {
        relation: mode.kind === 'edit' ? 'edit' : mode.relation,
        isYou: subject.isEgo,
        name: displayName(subject.id),
      }),
    );
  })();

  const editedPerson = panel?.mode.kind === 'edit' ? panel.mode.person : null;

  const panelMode = panel?.mode;
  const panelSubject =
    panelMode?.kind === 'add'
      ? panelMode.anchor
      : panelMode?.kind === 'edit'
        ? panelMode.person
        : undefined;
  const returnFocusId = panelSubject?.id ?? tabStopId;

  // The preview line runs from the first person selected to the second once
  // chosen, or else to the person the mouse or keyboard focus is on.
  const connectorFrom = linkingId
    ? (nodeElements.get(linkingId) ?? null)
    : null;
  // Once the first person is chosen, the people the tool cannot pair them
  // with are unavailable: connecting, anyone already related to them, twins
  // included; disconnecting, anyone without a line to them (a twin link is
  // no line the disconnect tool removes: twins are siblings, joined through
  // their parents, and are told apart in the person form). The first person
  // stays available, to let them go.
  const pairUnavailable = (id: string) =>
    linkingId !== null &&
    id !== linkingId &&
    (tool === 'disconnect'
      ? !areLinked(family, linkingId, id)
      : areConnected(family, linkingId, id));
  // Connecting, someone already connected to the first person is not a
  // target, and the line keeps following the mouse past them; disconnecting,
  // only they are.
  const isConnectTarget = (id: string | null): id is string =>
    id !== null &&
    linkingId !== null &&
    !pairUnavailable(id) &&
    id !== linkingId;
  const connectorTargetId =
    chosenPair?.secondId ??
    [hoveredId, focusedId].find(isConnectTarget) ??
    null;
  const connectorTo = connectorTargetId
    ? (nodeElements.get(connectorTargetId) ?? null)
    : null;

  return (
    // The canvas fills the whole stage, edge to edge, without the padding
    // other stages have; the prompt and the tools float over it.
    <PedigreeWordsProvider value={words}>
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- delegated: hover, menu dismissal and the undo/redo shortcut catch events from the people and controls inside, which keep their own semantics. */}
      <div
        ref={stageRef}
        className="relative flex h-full w-full flex-col"
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onKeyDown={handleHistoryKeyDown}
      >
        {/* The part of the stage the interview's rows of controls leave
            clear, measured to keep the family in it. */}
        <div
          ref={clearAreaRef}
          aria-hidden
          className="pointer-events-none invisible absolute inset-x-0 top-(--interview-top-row,0px) bottom-(--interview-bottom-row-full,0px)"
        />
        {/* The prompt is minimised while the panel is open, so the two do
            not overlap, and comes back as it was when the panel closes. */}
        <div ref={promptRef} className="contents">
          <PromptCard dragConstraints={stageRef} minimised={panel?.open} />
        </div>
        {measurementContainer}
        <div className="relative flex min-h-0 w-full flex-1 flex-col">
          {/* Drag to pan, wheel or pinch to zoom. */}
          <PedigreeViewport
            viewportRef={viewportRef}
            contentRef={contentRef}
            panZoom={panZoom}
            onKeyDown={handleCanvasKeyDown}
            onBlur={handleCanvasBlur}
            // Zooming from the keyboard keeps the person focused, and their
            // add menu, in the clear part of the canvas.
            zoomFocus={(target) => {
              const personId = personIdAt(target);
              const element = personId
                ? nodeRefs.current.get(personId)
                : undefined;
              return element
                ? {
                    elements: [element, ...menuItemsOf(element)],
                    insets: clearInsets(),
                  }
                : undefined;
            }}
            foreground={
              <div
                ref={setMenuLayer}
                className="pointer-events-none absolute inset-0 z-30"
              />
            }
            overlay={
              connectorFrom &&
              tool === 'connect' && (
                <ConnectorPreview
                  container={viewportRef}
                  transform={panZoom}
                  from={connectorFrom}
                  to={connectorTo}
                  color={edgeColor}
                />
              )
            }
          >
            <PedigreeLayout
              nodeIds={nodeIds}
              edgeColor={edgeColor}
              links={links}
              nodeNames={nodeNames}
              nodeShapes={nodeShapes}
              nodeWidth={nodeWidth}
              nodeHeight={nodeHeight}
              rowGapRatio={FAMILY_PEDIGREE_GAPS.rowGapRatio}
              columnGapRatio={FAMILY_PEDIGREE_GAPS.columnGapRatio}
              renderNode={(personId) => {
                const person = shown.byId.get(personId);
                if (!person) return null;
                const hasMenu = personId === menuPersonId;
                return (
                  <PersonNode
                    person={person}
                    label={
                      labels.get(personId) ?? formatRelativeTerm('other', words)
                    }
                    accessibleName={displayName(personId)}
                    color={nodeColor}
                    shape={symbolShapes.get(personId) ?? 'circle'}
                    selected={
                      nomination ? isNominated(person) : personId === selectedId
                    }
                    // Someone a nomination prompt leaves out stays reachable,
                    // shown unavailable.
                    disabled={
                      wordingForced ||
                      (!nomination && pairUnavailable(personId))
                    }
                    unavailable={!!nomination && !canSelect(person)}
                    linking={
                      tool !== 'pointer' &&
                      (personId === linkingId || personId === connectorTargetId)
                    }
                    // The person being added has not been asked yet.
                    hasMissingDetails={
                      !nomination &&
                      family.byId.has(personId) &&
                      missingDetailsFor(
                        person,
                        requiredFormVariables(person),
                        config.genderIdentity !== undefined,
                      ).length > 0
                    }
                    adopted={shown.links.some(
                      (link) =>
                        link.kind === 'adoptive' && link.target === personId,
                    )}
                    reproductiveRoles={reproductiveRolesOf(
                      shown.links,
                      personId,
                    )}

                    onActivate={() => handleActivate(personId)}
                    tabIndex={personId === tabStopId ? 0 : -1}
                    onFocus={(event) => handleFocusPerson(personId, event)}
                    onKeyDown={(event) => handleNodeKeyDown(personId, event)}
                    onPointerEnter={(event) =>
                      handlePersonPointerEnter(personId, event)
                    }
                    onPointerLeave={handlePersonPointerLeave}
                    onPointerDown={(event) => {
                      lastPointerType.current = event.pointerType;
                    }}
                    onNodeElement={registerNode}
                  >
                    {hasMenu && (
                      <AddRelativeMenu
                        personId={personId}
                        layer={menuLayer}
                        anchor={
                          nodeElements
                            .get(personId)
                            ?.closest<HTMLElement>(
                              '[data-testid="pedigree-person"]',
                            ) ?? null
                        }
                        isYou={person.isEgo}
                        name={displayName(personId)}
                        onAdd={openAdd}
                        scale={panZoom.scale}
                      />
                    )}
                  </PersonNode>
                );
              }}
            />
          </PedigreeViewport>
          {/* The family's tools, on the start edge, grow into place when the
              stage first loads. */}
          {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- delegated: + and − zoom while focus is on any of the toolbar's own buttons. */}
          <motion.div
            ref={toolsRef}
            onKeyDown={(event) => zoomForKey(event, panZoom)}
            className="absolute inset-s-4 top-1/2 z-20 -translate-y-1/2"
            initial={reduceMotion ? false : { scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            // A heavy spring that lands with a slight rebound; the fade does
            // not bounce.
            transition={{
              scale: {
                ...springs.heavy,
                delay: TOOLBAR_ENTRANCE_DELAY / 1000,
              },
              opacity: {
                duration: 0.25,
                delay: TOOLBAR_ENTRANCE_DELAY / 1000,
              },
            }}
          >
            <SegmentedToolbar
              aria-label="Family tree tools"
              orientation="vertical"
              size="lg"
            >
              {/* Answering a nomination prompt, selecting is all there is. */}
              {!nomination && (
                <ToolbarToggleGroup
                  aria-label="What clicking a person does"
                  disabled={detailsLocked || wordingForced}
                  value={[tool]}
                  onValueChange={(value) => {
                    const next = value[0];
                    if (isTool(next)) chooseTool(next);
                  }}
                >
                  <ToolbarIconButton
                    value="pointer"
                    aria-label={intl.formatMessage(messages.pointerTool)}
                    tooltip={
                      <ToolTip
                        name={intl.formatMessage(messages.pointerTool)}
                        description={intl.formatMessage(
                          messages.pointerToolDescription,
                        )}
                      />
                    }
                    icon={<MousePointer2 />}
                    data-testid="pedigree-tool-pointer"
                  />
                  <ToolbarIconButton
                    value="connect"
                    aria-label={intl.formatMessage(messages.connectTool)}
                    tooltip={
                      <ToolTip
                        name={intl.formatMessage(messages.connectTool)}
                        description={intl.formatMessage(
                          messages.connectToolDescription,
                        )}
                      />
                    }
                    icon={<Waypoints />}
                    data-testid="pedigree-tool-connect"
                  />
                  <ToolbarIconButton
                    value="disconnect"
                    aria-label={intl.formatMessage(messages.disconnectTool)}
                    tooltip={
                      <ToolTip
                        name={intl.formatMessage(messages.disconnectTool)}
                        description={intl.formatMessage(
                          messages.disconnectToolDescription,
                        )}
                      />
                    }
                    icon={<Unlink />}
                    data-testid="pedigree-tool-disconnect"
                  />
                </ToolbarToggleGroup>
              )}
              {!nomination && participantFraming && <ToolbarSeparator />}
              {participantFraming && (
                <FramingControl
                  value={chosenFraming}
                  onChange={chooseFraming}
                  open={framingOpen}
                  onOpenChange={setFramingOpen}
                />
              )}
              {(!nomination || participantFraming) && <ToolbarSeparator />}
              <ToolbarGroup aria-label="History tools" disabled={historyLocked}>
                <ToolbarIconButton
                  aria-label={intl.formatMessage(interfaceMessages.undo)}
                  tooltip={
                    <ToolTip
                      name={intl.formatMessage(interfaceMessages.undo)}
                      description={intl.formatMessage(messages.undoDescription)}
                    />
                  }
                  icon={<Undo2 />}
                  disabled={!canUndo}
                  onClick={() => void travel('undo')}
                  data-testid="pedigree-undo"
                />
                <ToolbarIconButton
                  aria-label={intl.formatMessage(interfaceMessages.redo)}
                  tooltip={
                    <ToolTip
                      name={intl.formatMessage(interfaceMessages.redo)}
                      description={intl.formatMessage(messages.redoDescription)}
                    />
                  }
                  icon={<Redo2 />}
                  disabled={!canRedo}
                  onClick={() => void travel('redo')}
                  data-testid="pedigree-redo"
                />
              </ToolbarGroup>
            </SegmentedToolbar>
          </motion.div>
          <StageChrome zone={toolbarZone}>
            {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- delegated: + and − zoom while focus is on any of the toolbar's own buttons. */}
            <div onKeyDown={(event) => zoomForKey(event, panZoom)}>
              <SegmentedToolbar aria-label="View controls" size="lg">
                {zoomButtons}
              </SegmentedToolbar>
            </div>
          </StageChrome>
          <StageChrome zone="bottomCentre">
            {/* Once a pair is picked, the menu or the confirmation asks its
                own question, so the hint asks for no one else. */}
            {tool !== 'pointer' && !chosenPair && (
              <motion.p
                key="connect-hint"
                className="control-glass rounded-full px-4 py-2 text-sm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                data-testid="pedigree-connect-hint"
              >
                {showPiped(connectNotice ?? undefined) ??
                  intl.formatMessage(
                    tool === 'connect'
                      ? messages.connectHint
                      : messages.disconnectHint,
                  )}
              </motion.p>
            )}
          </StageChrome>
          <StageChrome zone="cluster">
            {progress && completeness && !nomination && (
              <CompletenessTracker
                key="completeness"
                progress={progress}
                completeness={{
                  enforcement: completeness.enforcement,
                  ...completenessWording,
                }}
                open={trackerOpen}
                onOpenChange={setTrackerOpen}
                family={family}
                displayName={displayName}
                onItemSelect={handleTrackerItem}
                onItemAnswer={
                  config.relativesNotRecordedAttribute
                    ? (item) => void handleTrackerAnswer(item)
                    : undefined
                }
              />
            )}
          </StageChrome>
        </div>
        <ConnectMenu
          pair={tool === 'connect' ? chosenPair : null}
          family={family}
          displayName={displayName}
          parentKindLabels={optionLabels.parentKind}
          sexLabels={optionLabels.sexAssignedAtBirth}
          anchor={
            chosenPair ? (nodeElements.get(chosenPair.secondId) ?? null) : null
          }
          onConnect={(connection) => void handleConnect(connection)}
          onClose={endConnecting}
        />
        <div aria-live="polite" className="sr-only" lang="en">
          {announcement}
        </div>
        <PassphraseOverlay
          show={passphraseDialog.show}
          choosing={passphraseDialog.choosing}
          onAccepted={closePassphraseDialog}
          onClose={closePassphraseDialog}
        />
        <PersonDrawer
          popupRef={drawerRef}
          open={panel?.open ?? false}
          formKey={panel?.key ?? 'closed'}
          onClose={cancelPanel}
          // A panel opened again before the last one finished closing (going
          // on to add a relative just said to exist) is kept.
          onClosed={() =>
            setPanel((current) => (current?.open ? current : null))
          }
          returnFocus={() =>
            returnFocusId ? (nodeRefs.current.get(returnFocusId) ?? null) : null
          }
          title={panelTitle}
          footer={
            <>
              {/* A stand-in is never removed: the stand-in rule would put one
                back in their place. */}
              {editedPerson &&
                !editedPerson.isEgo &&
                !isStandIn(family, editedPerson.id) && (
                  <Button
                    type="button"
                    variant="text"
                    color="destructive"
                    className="me-auto"
                    onClick={() => void handleRemove(editedPerson.id)}
                  >
                    <AppMessage message={commonMessages.delete} />
                  </Button>
                )}
              {/* While adding, Cancel sits apart from the step buttons. */}
              <Button
                type="button"
                variant="text"
                className={panel?.mode.kind === 'add' ? 'me-auto' : undefined}
                onClick={cancelPanel}
              >
                <AppMessage message={commonMessages.cancel} />
              </Button>
              {/* A new person is described a group of questions at a time,
                  and their form puts its own step buttons here, ending with
                  Save. */}
              {panel?.mode.kind === 'add' ? (
                <span ref={setStepNavigation} className="contents" />
              ) : (
                <SubmitButton form={formId}>
                  <AppMessage message={commonMessages.save} />
                </SubmitButton>
              )}
            </>
          }
        >
          {panel && (
            <PersonForm
              key={panel.key}
              formId={formId}
              mode={panel.mode}
              family={family}
              config={config}
              framing={framing}
              genderIdentityOptions={genderIdentityOptions}
              optionLabels={optionLabels}
              form={stage.form}
              generatedLabels={generatedLabels}
              decryptedNames={decryptedNames}
              displayName={displayName}
              nameField={nameField}
              askAbout={
                panel.mode.kind === 'edit' && progress && completeness
                  ? {
                      ...relativesToAskAbout(
                        family,
                        progress,
                        panel.mode.person.id,
                      ),
                      required: completeness.enforcement === 'required',
                      answeredYes: saidYes.get(panel.mode.person.id),
                      questions: {
                        siblings:
                          completenessWording.itemText.siblings.question,
                        children:
                          completenessWording.itemText.children.question,
                      },
                    }
                  : undefined
              }
              labelNode={labelPanelNode}
              stepNavigation={stepNavigation}
              onDraftChange={handleDraftChange}
              onSubmit={handleSubmit}
            />
          )}
        </PersonDrawer>
      </div>
    </PedigreeWordsProvider>
  );
};

export default FamilyPedigree;
