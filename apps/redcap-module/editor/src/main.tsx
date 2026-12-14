import '@codaco/tailwind-config/fonts/inclusive-sans.css';
import '@codaco/tailwind-config/fonts/nunito.css';
import '@codaco/tailwind-config/fonts/readex-pro.css';
import './styles.css';
import { createRoot } from 'react-dom/client';

import { openRedcapEditor } from './host/client.ts';
import { call, parentHost } from './redcap/parentFrame.ts';
import App from './shell/App.tsx';

function showFatal(root: HTMLElement, message: string) {
  root.replaceChildren();
  const alert = document.createElement('p');
  alert.setAttribute('role', 'alert');
  alert.style.cssText = 'font:16px system-ui;padding:40px;color:#b00';
  alert.textContent = `The protocol editor could not start: ${message}`;
  root.append(alert);
}

async function boot(root: HTMLElement) {
  const { ctx } = parentHost();
  const editor = await openRedcapEditor({
    call,
    pid: ctx.pid,
    title: ctx.title,
  });
  createRoot(root).render(<App editor={editor} />);
}

const root = document.getElementById('root');
if (root !== null)
  boot(root).catch((error: unknown) => {
    // oxlint-disable-next-line no-console -- the page shows only the message; the stack is for whoever investigates
    console.error(error);
    showFatal(root, error instanceof Error ? error.message : String(error));
  });
