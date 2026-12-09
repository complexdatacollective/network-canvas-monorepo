// What the module page (pages/architect.php) gives the Architect frame.
export type ArchitectContext = {
  pid: number;
  title: string;
  user: string;
  csrf: string;
  urls: {
    home: string;
    designer: string;
    codebook: string;
    enterDraft: string;
    modifications: string;
    setup: string;
    dataEntry: string;
    dictionaryUpload: string;
    userRights: string;
    /** The published protocol as a .netcanvas file (pages/resource.php). */
    netcanvas: string;
  };
};

export type ParentHost = {
  ctx: ArchitectContext;
  ajax: (action: string, payload?: unknown) => Promise<unknown>;
};

declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- global augmentation
  interface Window {
    NC_ARCHITECT?: ParentHost;
    NC_ARCHITECT_STATE?: unknown;
    /** What opening Architect downloaded (resources): for the end-to-end checks. */
    NC_ARCHITECT_RESOURCES?: {
      files: number;
      bytes: number;
      kept: number;
      ms: number;
    };
  }
}

export function parentHost(): ParentHost {
  const host = window.parent?.NC_ARCHITECT;
  if (!host)
    throw new Error('Architect must be opened from the REDCap project menu.');
  return host;
}

export async function call<T>(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  let res: unknown;
  try {
    res = await parentHost().ajax(action, payload);
  } catch (error) {
    // REDCap answered with an HTML error page instead of the module's JSON
    // (for example, PHP refused a request larger than post_max_size).
    if (error instanceof SyntaxError)
      throw new Error(
        'REDCap returned an error page instead of an answer. Ask your REDCap administrator to check the server log.',
        { cause: error },
      );
    throw error;
  }
  if (
    res &&
    typeof res === 'object' &&
    'error' in res &&
    !('conflict' in res)
  ) {
    throw new Error(String((res as { error: unknown }).error));
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the module's own PHP action (ArchitectTrait.php) answers with the shape that each caller names
  return res as T;
}
