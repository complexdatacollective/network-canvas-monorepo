import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, relative } from 'node:path';

import { parseSync, type Plugin } from 'vite';

import {
  collectSourceFiles,
  messageTokens,
} from '@codaco/app-i18n/catalog-guards';

import {
  isAuthorizedSourceSaveRequest,
  readJsonBody,
} from '../protocol-source-authoring';
import {
  WORDING_ENDPOINT,
  type WordingMessage,
  type WordingSaveRequest,
  type WordingSaveResponse,
} from './protocol';

type SourceMessage = Readonly<{
  id: string;
  defaultMessage: string;
  description: string;
  /** Where the expression of the default message starts and ends in the file. */
  start: number;
  end: number;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The string that an expression always has: a literal, or literals joined with `+`. */
const staticString = (node: unknown): string | undefined => {
  if (!isRecord(node)) return undefined;
  if (node.type === 'Literal') {
    return typeof node.value === 'string' ? node.value : undefined;
  }
  if (node.type === 'TemplateLiteral' && Array.isArray(node.quasis)) {
    const [only, ...others]: unknown[] = node.quasis;
    if (others.length > 0 || !isRecord(only) || !isRecord(only.value)) {
      return undefined;
    }
    return typeof only.value.cooked === 'string'
      ? only.value.cooked
      : undefined;
  }
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const left = staticString(node.left);
    const right = staticString(node.right);
    return left === undefined || right === undefined ? undefined : left + right;
  }
  return undefined;
};

/** The messages that a source file defines, in the order it defines them. */
const messagesIn = (file: string, code: string): SourceMessage[] => {
  const found: SourceMessage[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (!isRecord(node)) return;
    if (node.type === 'ObjectExpression' && Array.isArray(node.properties)) {
      const values = new Map<unknown, unknown>();
      for (const property of node.properties as unknown[]) {
        if (!isRecord(property) || !isRecord(property.key)) continue;
        values.set(property.key.name ?? property.key.value, property.value);
      }
      const id = staticString(values.get('id'));
      const expression = values.get('defaultMessage');
      const defaultMessage = staticString(expression);
      if (
        id !== undefined &&
        defaultMessage !== undefined &&
        isRecord(expression) &&
        typeof expression.start === 'number' &&
        typeof expression.end === 'number'
      ) {
        found.push({
          id,
          defaultMessage,
          description: staticString(values.get('description')) ?? '',
          start: expression.start,
          end: expression.end,
        });
      }
    }
    for (const value of Object.values(node)) visit(value);
  };
  visit(parseSync(file, code).program);
  return found;
};

/** Formats code as the repository does, before it reaches the file. */
const formatted = (repoRoot: string, file: string, code: string) =>
  new Promise<string>((resolve, reject) => {
    const child = execFile(
      join(repoRoot, 'node_modules/.bin/oxfmt'),
      ['--stdin-filepath', relative(repoRoot, file)],
      { cwd: repoRoot, maxBuffer: 32 * 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          reject(new Error('The formatter failed.', { cause: error }));
        } else {
          resolve(stdout);
        }
      },
    );
    child.stdin?.end(code);
  });

const parseSaveRequest = (body: unknown): WordingSaveRequest => {
  if (
    !isRecord(body) ||
    typeof body.id !== 'string' ||
    typeof body.previous !== 'string' ||
    typeof body.wording !== 'string' ||
    (body.language !== 'en' && body.language !== 'en-GB')
  ) {
    throw new Error('The request to save is not valid.');
  }
  return {
    id: body.id,
    language: body.language,
    previous: body.previous,
    wording: body.wording,
  };
};

const checkWording = (english: string, wording: string): void => {
  if (wording.trim() === '') throw new Error('Write some wording.');
  let tokens: readonly string[];
  try {
    tokens = messageTokens(wording);
  } catch (error) {
    throw new Error(
      `This message cannot be read. Check its braces and tags. (${error instanceof Error ? error.message : String(error)})`,
      { cause: error },
    );
  }
  const expected = messageTokens(english);
  const missing = expected.filter((token) => !tokens.includes(token));
  const added = tokens.filter((token) => !expected.includes(token));
  if (missing.length + added.length === 0) return;
  throw new Error(
    [
      missing.length > 0 && `Keep these: ${missing.join('  ')}`,
      added.length > 0 && `The code does not supply these: ${added.join('  ')}`,
    ]
      .filter(Boolean)
      .join('\n'),
  );
};

const britishFile = (root: string) => join(root, 'locales/en-GB.json');

const readBritish = (root: string): Record<string, unknown> => {
  if (!existsSync(britishFile(root))) return {};
  const catalog: unknown = JSON.parse(readFileSync(britishFile(root), 'utf8'));
  return isRecord(catalog) ? catalog : {};
};

const createWordingSource = (repoRoot: string) => {
  const parsed = new Map<
    string,
    { modified: number; messages: SourceMessage[]; code: string }
  >();

  const read = (file: string) => {
    const modified = statSync(file).mtimeMs;
    const known = parsed.get(file);
    if (known?.modified === modified) return known;
    const code = readFileSync(file, 'utf8');
    const entry = {
      modified,
      code,
      messages: code.includes('defaultMessage') ? messagesIn(file, code) : [],
    };
    parsed.set(file, entry);
    return entry;
  };

  /** Architect's own source, and that of each package that ships messages. */
  const roots = () => [
    join(repoRoot, 'apps/architect/src'),
    ...readdirSync(join(repoRoot, 'packages'))
      .map((name) => join(repoRoot, 'packages', name, 'src'))
      .filter((root) => existsSync(join(root, 'locales/en.json'))),
  ];

  const list = (): WordingMessage[] =>
    roots().flatMap((root) => {
      const british = readBritish(root);
      return collectSourceFiles(root).flatMap((path) => {
        const { code, messages } = read(path);
        return messages.map(({ id, defaultMessage, description, start }) => {
          const before = code.slice(0, start).split('\n');
          const override = british[id];
          return {
            id,
            file: relative(repoRoot, path),
            path,
            line: before.length,
            column: (before.at(-1)?.length ?? 0) + 1,
            defaultMessage,
            description,
            ...(typeof override === 'string' && { british: override }),
          };
        });
      });
    });

  const save = async (request: WordingSaveRequest): Promise<string> => {
    for (const root of roots()) {
      for (const path of collectSourceFiles(root)) {
        const { code, messages } = read(path);
        const message = messages.find(({ id }) => id === request.id);
        if (message === undefined) continue;
        checkWording(message.defaultMessage, request.wording);

        const british = request.language === 'en-GB';
        const catalog = british ? readBritish(root) : {};
        const current = british ? catalog[request.id] : message.defaultMessage;
        if (current !== request.previous) {
          throw new Error(
            'This wording has changed since you opened it. Close this window and open it again.',
          );
        }
        const target = british ? britishFile(root) : path;
        // Written once, already formatted, so that the page updates once.
        const content = await formatted(
          repoRoot,
          target,
          british
            ? JSON.stringify(
                { ...catalog, [request.id]: request.wording },
                null,
                2,
              )
            : `${code.slice(0, message.start)}${JSON.stringify(request.wording)}${code.slice(message.end)}`,
        );
        if (!british && readFileSync(path, 'utf8') !== code) {
          throw new Error('The file has just changed. Save again.');
        }
        await writeFile(target, content);
        return relative(repoRoot, target);
      }
    }
    throw new Error(`No file defines the message ${request.id}.`);
  };

  return { list, save };
};

const sendJson = (
  response: ServerResponse,
  statusCode: number,
  body: unknown,
) => {
  response.statusCode = statusCode;
  response.setHeader('Content-Type', 'application/json');
  response.end(JSON.stringify(body));
};

/**
 * The wording editor: in the dev server only, Alt+Shift+W turns on a mode in
 * which pointing at a string shows the file that defines it, and clicking the
 * string edits it there. It adds its own script to the page, so a build of the
 * app contains no part of it.
 */
export const createWordingEditorPlugin = ({
  repoRoot,
}: {
  repoRoot: string;
}): Plugin => {
  const source = createWordingSource(repoRoot);

  const handle = async (request: IncomingMessage, response: ServerResponse) => {
    if (!isAuthorizedSourceSaveRequest(request)) {
      sendJson(response, 403, {
        ok: false,
        error: 'The request is not authorized.',
      } satisfies WordingSaveResponse);
      return;
    }
    try {
      if (request.method === 'GET') {
        sendJson(response, 200, source.list());
        return;
      }
      const file = await source.save(
        parseSaveRequest(await readJsonBody(request)),
      );
      sendJson(response, 200, {
        ok: true,
        file,
      } satisfies WordingSaveResponse);
    } catch (error) {
      sendJson(response, 400, {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      } satisfies WordingSaveResponse);
    }
  };

  return {
    name: 'architect-wording-editor',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(WORDING_ENDPOINT, (request, response) => {
        void handle(request, response);
      });
    },
    // At the end of the head: after React's refresh preamble, which it needs,
    // and before the app's own script, so that it sees every message.
    transformIndexHtml: () => [
      {
        tag: 'script',
        attrs: {
          type: 'module',
          src: '/scripts/wording-editor/client.tsx',
        },
        injectTo: 'head',
      },
    ],
  };
};
