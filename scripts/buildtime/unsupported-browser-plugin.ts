import type { Plugin } from 'vite';

import { UNSUPPORTED_BROWSER_SCRIPT } from '../../packages/shared-consts/src/unsupported-browser.ts';

const FILE_NAME = 'unsupported-browser.js';

/**
 * Runs the shared unsupported-browser check before a Vite app's bundle. The
 * apps' CSP allows only same-origin scripts, so the check is served as its
 * own file and loaded by a parser-blocking `<script>` at the start of
 * `<head>`, ahead of the module entry.
 */
export function createUnsupportedBrowserPlugin(): Plugin {
  let base = '/';

  return {
    name: 'network-canvas-unsupported-browser',
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== `${base}${FILE_NAME}`) {
          next();
          return;
        }
        response.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        response.end(UNSUPPORTED_BROWSER_SCRIPT);
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: FILE_NAME,
        source: UNSUPPORTED_BROWSER_SCRIPT,
      });
    },
    // After the page's meta tags (its CSP among them), before its first script.
    transformIndexHtml: {
      order: 'post',
      handler: (html) => {
        const tag = `<script src="${base}${FILE_NAME}"></script>\n    `;
        const firstScript = html.indexOf('<script');
        const at = firstScript === -1 ? html.indexOf('</head>') : firstScript;
        if (at === -1) {
          throw new Error(
            'unsupported-browser plugin: the page has no <script> or </head>',
          );
        }
        return html.slice(0, at) + tag + html.slice(at);
      },
    },
  };
}
