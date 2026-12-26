/**
 * The page's side of the wording editor (see `plugin.ts`), which the dev
 * server adds to the page ahead of the app.
 *
 * It is drawn with its own elements rather than Fresco UI's, because it has to
 * work on top of any dialog, menu or tooltip of the app without closing it:
 * the panel is a native modal dialog, which makes the page behind it inert, and
 * what it contains is in a frame, so no key or click reaches the app.
 */
import { createRoot } from 'react-dom/client';

import { stringsAt, type FoundString } from './findStrings';
import { Panel, type PanelChoice } from './Panel';
import {
  WORDING_ENDPOINT,
  type WordingMessage,
  type WordingSaveRequest,
  type WordingSaveResponse,
} from './protocol';
import { recordFormattedMessages } from './recordedMessages';

const HEADERS = {
  'Content-Type': 'application/json',
  'x-architect-protocol-source-authoring': 'true',
};

const PANEL_STYLES = `
  * { box-sizing: border-box; }
  body { margin: 0; color: #1f1c4d; background: #fff; font: 15px/1.5 system-ui, sans-serif; }
  main { padding: 20px 24px; }
  h1 { margin: 0 0 12px; font-size: 20px; }
  code { font: 12px/1.5 ui-monospace, monospace; overflow-wrap: anywhere; }
  label { display: block; margin-top: 12px; font-weight: 600; }
  textarea { display: block; width: 100%; margin-top: 4px; padding: 8px 10px; border: 1px solid #8a88a8; border-radius: 8px; font: inherit; font-weight: 400; resize: vertical; }
  fieldset { max-height: 200px; margin: 0 0 16px; overflow: auto; border: 1px solid #cbcadb; border-radius: 8px; }
  [data-part="choice"] { display: flex; gap: 8px; align-items: flex-start; margin: 6px 0; font-weight: 400; }
  [data-part="choice"] input { margin-top: 6px; }
  [data-part="where"] { display: flex; gap: 12px; align-items: center; justify-content: space-between; margin: 0; }
  [data-part="note"] { color: #5b5980; font-size: 13px; }
  [data-part="error"] { padding: 8px 10px; border-radius: 8px; background: #fde8ec; color: #8f0d2b; white-space: pre-wrap; }
  [data-part="actions"] { display: flex; gap: 8px; justify-content: flex-end; margin: 16px 0 0; }
  button { flex-shrink: 0; padding: 8px 16px; border: 1px solid #8a88a8; border-radius: 999px; color: inherit; background: #fff; font: inherit; font-weight: 600; cursor: pointer; }
  button:disabled { opacity: 0.5; cursor: not-allowed; }
  [data-part="primary"] { border-color: #1f1c4d; color: #fff; background: #1f1c4d; }
  :focus-visible { outline: 3px solid #f5a623; outline-offset: 1px; }
`;

const BLOCKED_EVENTS = [
  'pointerdown',
  'mousedown',
  'pointerup',
  'mouseup',
  'click',
  'dblclick',
  'touchstart',
  'touchend',
] as const;

let on = false;
let panelOpen = false;
let messages = new Map<string, WordingMessage>();
let found: FoundString[] = [];

const fileOf = (id: string) => messages.get(id)?.file;

const createOverlay = (styles: string): HTMLDivElement => {
  const element = document.createElement('div');
  element.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;display:none;direction:ltr;${styles}`;
  return element;
};

const outline = createOverlay(
  'border:2px solid #f5a623;border-radius:4px;background:rgb(245 166 35 / 0.15);',
);
const label = createOverlay(
  'max-width:min(560px,calc(100vw - 16px));padding:4px 8px;border-radius:6px;color:#fff;background:#1f1c4d;font:12px/1.5 ui-monospace,monospace;overflow-wrap:anywhere;',
);
const banner = createOverlay(
  'top:8px;left:50%;transform:translateX(-50%);padding:6px 14px;border-radius:999px;color:#fff;background:#1f1c4d;font:600 13px/1.5 system-ui,sans-serif;',
);
banner.setAttribute('role', 'status');

const BANNER = 'Click any text to edit its wording. Press Esc to finish.';

const NOTICE_MS = 5000;
let noticeTimer: number | undefined;

/** Shows the instructions, or a notice that gives way to them. */
const showBanner = (text: string) => {
  window.clearTimeout(noticeTimer);
  banner.textContent = text;
  banner.style.display = 'block';
  if (text !== BANNER) {
    noticeTimer = window.setTimeout(() => {
      banner.textContent = BANNER;
    }, NOTICE_MS);
  }
};

const hideOutline = () => {
  found = [];
  outline.style.display = 'none';
  label.style.display = 'none';
};

const drawOutline = (x: number, y: number) => {
  found = stringsAt(x, y, fileOf);
  const [first] = found;
  if (first === undefined) {
    hideOutline();
    return;
  }
  const rect = first.rect();
  Object.assign(outline.style, {
    display: 'block',
    left: `${rect.left - 4}px`,
    top: `${rect.top - 3}px`,
    width: `${rect.width + 8}px`,
    height: `${rect.height + 6}px`,
  });
  const ids = new Set(found.flatMap((string) => string.ids));
  const message = messages.get(first.ids[0] ?? '');
  const others = ids.size > 1 ? `  (+${ids.size - 1} more)` : '';
  label.textContent =
    message === undefined
      ? `${first.ids[0]}${others}`
      : `${message.file}:${message.line}${others}\n${message.id}`;
  label.style.whiteSpace = 'pre-wrap';
  label.style.display = 'block';
  const { width, height } = label.getBoundingClientRect();
  const below = rect.bottom + 8;
  label.style.top = `${below + height > window.innerHeight ? Math.max(8, rect.top - height - 8) : below}px`;
  label.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
};

const load = async () => {
  const response = await fetch(WORDING_ENDPOINT, { headers: HEADERS });
  if (!response.ok)
    throw new Error('The dev server did not list the messages.');
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- answered by plugin.ts, from the same declaration
  const list = (await response.json()) as WordingMessage[];
  messages = new Map(list.map((message) => [message.id, message]));
};

const save = async (
  request: WordingSaveRequest,
): Promise<WordingSaveResponse> => {
  const response = await fetch(WORDING_ENDPOINT, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify(request),
  });
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- answered by plugin.ts, from the same declaration
  return (await response.json()) as WordingSaveResponse;
};

/** Vite's dev server opens the file in the editor that is running. */
const open = ({ path, line, column }: WordingMessage) => {
  void fetch(
    `/__open-in-editor?file=${encodeURIComponent(`${path}:${line}:${column}`)}`,
  );
};

const openPanel = async (strings: readonly FoundString[]) => {
  panelOpen = true;
  hideOutline();
  // The files can have been edited elsewhere since the mode was turned on.
  await load();
  const choices = new Map<string, PanelChoice>();
  for (const { kind, ids } of strings) {
    for (const id of ids) {
      const message = messages.get(id);
      if (message !== undefined && !choices.has(id)) {
        choices.set(id, { kind, message });
      }
    }
  }
  if (choices.size === 0) {
    panelOpen = false;
    showBanner('No file that this tool can edit defines that text.');
    return;
  }

  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-label', 'Edit wording');
  dialog.style.cssText =
    'width:min(640px,calc(100vw - 32px));margin:auto;padding:0;overflow:hidden;border:0;border-radius:16px;box-shadow:0 20px 60px rgb(0 0 0 / 0.4);';
  const frame = document.createElement('iframe');
  frame.title = 'Edit wording';
  frame.style.cssText = 'display:block;width:100%;height:320px;border:0;';
  dialog.append(frame);
  document.body.append(dialog);
  dialog.showModal();

  const inside = frame.contentDocument;
  if (inside === null) throw new Error('The panel could not be drawn.');
  const styles = inside.createElement('style');
  styles.textContent = PANEL_STYLES;
  inside.head.append(styles);
  const container = inside.createElement('div');
  inside.body.append(container);
  const root = createRoot(container);

  const fit = new ResizeObserver(() => {
    frame.style.height = `${Math.min(container.scrollHeight, window.innerHeight - 64)}px`;
  });
  fit.observe(container);

  const close = () => {
    fit.disconnect();
    root.unmount();
    dialog.close();
    dialog.remove();
    panelOpen = false;
  };
  inside.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });

  root.render(
    <Panel
      choices={[...choices.values()]}
      save={save}
      open={open}
      onClose={close}
      onSaved={(files) => {
        close();
        showBanner(`Saved in ${files.join(' and ')}.`);
        load().catch(report);
      }}
    />,
  );
};

const report = (error: unknown) => {
  panelOpen = false;
  showBanner(error instanceof Error ? error.message : String(error));
};

const turn = (next: boolean) => {
  on = next;
  document.documentElement.style.cursor = on ? 'crosshair' : '';
  if (!on) {
    hideOutline();
    banner.style.display = 'none';
    return;
  }
  document.body.append(outline, label, banner);
  showBanner(BANNER);
  load().catch(report);
};

recordFormattedMessages();

window.addEventListener(
  'keydown',
  (event) => {
    if (panelOpen) return;
    const shortcut = event.altKey && event.shiftKey && event.code === 'KeyW';
    if (!shortcut && !(on && event.key === 'Escape')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    turn(shortcut ? !on : false);
  },
  { capture: true },
);

window.addEventListener(
  'pointermove',
  (event) => {
    if (on && !panelOpen) drawOutline(event.clientX, event.clientY);
  },
  { capture: true, passive: true },
);
window.addEventListener('scroll', hideOutline, {
  capture: true,
  passive: true,
});

for (const type of BLOCKED_EVENTS) {
  window.addEventListener(
    type,
    (event) => {
      if (!on) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (
        event instanceof PointerEvent &&
        type === 'pointerup' &&
        event.button === 0 &&
        !panelOpen
      ) {
        drawOutline(event.clientX, event.clientY);
        if (found.length > 0) openPanel(found).catch(report);
      }
    },
    { capture: true, passive: false },
  );
}
