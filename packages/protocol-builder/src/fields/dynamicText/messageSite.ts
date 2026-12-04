import type {
  DynamicValueConditions,
  DynamicValueSiteState,
} from '../../localization/useDynamicValueSite.ts';

/**
 * What a text's editor knows about where the text sits: what it can show
 * there, and the conditions its logic can test.
 */
export type DynamicMessageSite = Readonly<{
  context: DynamicValueSiteState['context'];
  /**
   * The conditions the text can test, and what their rules may be about.
   * Without `set` they are read, to say what each “If” tests, and never
   * written.
   */
  conditions?: Omit<DynamicValueConditions, 'set'> &
    Readonly<{ set?: DynamicValueConditions['set'] }>;
  /**
   * Whether the text may show the value named `valueName`; absent, it may
   * show everything that the site offers. The text of a codebook definition
   * leaves out the Label and the dynamic attributes that would show it
   * (`CodebookTextField`).
   */
  mayShow?: ((valueName: string) => boolean) | undefined;
}>;
