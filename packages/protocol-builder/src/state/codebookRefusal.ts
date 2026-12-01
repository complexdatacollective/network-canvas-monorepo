/**
 * Why a codebook save did not happen, in the terms the contract answers in.
 *
 * `held` covers all three ways a lock stands in the way — the acquire came
 * back read-only, the submit was refused because the lock had gone, a refactor
 * could not take every section it writes — because a researcher is told who is
 * editing rather than which of the three it was. A section id is an internal
 * address and is never shown, so unnamed holders are all that is left to say.
 *
 * `sectionGone` and `subjectGone` are one fact seen from two surfaces: the
 * type a codebook editor is open on has been deleted, and the type a STAGE
 * collects into has. What to do about it differs — there is no codebook editor
 * to close on a stage row — so each says its own sentence.
 */
export type CodebookRefusal =
  | Readonly<{ kind: 'held'; holders?: readonly string[] }>
  /** Something the host cannot rewrite still names what was to be deleted. */
  | Readonly<{ kind: 'referencesRemain'; references: number }>
  | Readonly<{ kind: 'invalidShape' }>
  /** A Family Pedigree draws the edge type, which must stay undirected. */
  | Readonly<{ kind: 'edgeTypeBoundToPedigree' }>
  /**
   * The edge type's allowed connections would leave these stages, named as
   * the researcher reads them, with no pair of nodes to connect.
   */
  | Readonly<{
      kind: 'endpointRulesLeaveStageWithoutWork';
      stages: readonly string[];
    }>
  /**
   * The edge type's allowed connections or direction would leave a prompt on
   * each of these One-to-Many Dyad Census stages with a focal node type that
   * it cannot connect to anything in the prompt's direction. `direction` says
   * what the researcher can change: an undirected type's prompts have no
   * direction, and a type that the change makes directed has prompts whose
   * edges go from the focal node until the change is saved.
   */
  | Readonly<{
      kind: 'endpointRulesLeaveFocalTypesUnworkable';
      stages: readonly string[];
      direction: 'undirected' | 'staysDirected' | 'madeDirected';
    }>
  /**
   * The host would not take the files imported while the editor was open.
   * `resourceId` names the file it stopped at, when the host said which.
   */
  | Readonly<{ kind: 'promotionFailed'; resourceId?: string }>
  | Readonly<{ kind: 'sectionGone' }>
  /** A collaborator created the section this change would have created. */
  | Readonly<{ kind: 'sectionCreatedElsewhere' }>
  | Readonly<{ kind: 'subjectGone' }>
  | Readonly<{ kind: 'protocolGone' }>
  | Readonly<{ kind: 'unreachable' }>
  | Readonly<{ kind: 'unexplained' }>;
