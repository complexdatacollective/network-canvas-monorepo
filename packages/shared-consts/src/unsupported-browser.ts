/**
 * The minimum browser every Network Canvas web app runs in, and the page a
 * browser below it sees instead of the app.
 *
 * The floor is Chrome and Edge 119, Firefox 128 and Safari 16.4. The apps'
 * design tokens use relative colour syntax (`oklch(from … calc(l - x) c h)`),
 * Tailwind's utilities need `@property`, and the shared packages call
 * `Array.prototype.toSorted` and `String.prototype.isWellFormed` unguarded.
 * Below the floor the app either crashes into its error boundary or draws
 * without its colours, so each app runs {@link UNSUPPORTED_BROWSER_SCRIPT}
 * before its bundle: in a browser that lacks any of these features it stops
 * the page from loading further and shows {@link UNSUPPORTED_BROWSER_MESSAGES}.
 *
 * The script is ES5 in a classic script, so the browsers it is for can parse
 * and run it. Each app injects it as the first script in `<head>`: inline in
 * the Next.js apps, as a same-origin file in the Vite apps (whose CSP allows
 * only `'self'` scripts).
 */

type UnsupportedBrowserMessage = Readonly<{
  heading: string;
  body: string;
  dir?: 'rtl';
}>;

/**
 * Every language a Network Canvas app offers. en-GB reads the English, and a
 * browser asking for a language that is not here reads English too.
 */
export const UNSUPPORTED_BROWSER_MESSAGES = {
  'en': {
    heading: 'Your browser is out of date',
    body: 'Network Canvas works in recent versions of Chrome, Edge, Firefox and Safari. Update your browser, or open this page in one of those browsers.',
  },
  'ar': {
    heading: 'إصدار هذا المتصفح قديم',
    body: 'يعمل Network Canvas في الإصدارات الحديثة من Chrome وEdge وFirefox وSafari. يُرجى تحديث المتصفح أو فتح هذه الصفحة في أحد هذه المتصفحات.',
    dir: 'rtl',
  },
  'de': {
    heading: 'Ihr Browser ist veraltet',
    body: 'Network Canvas funktioniert in neueren Versionen von Chrome, Edge, Firefox und Safari. Aktualisieren Sie Ihren Browser oder öffnen Sie diese Seite in einem dieser Browser.',
  },
  'es': {
    heading: 'Tu navegador está desactualizado',
    body: 'Network Canvas funciona en las versiones recientes de Chrome, Edge, Firefox y Safari. Actualiza tu navegador o abre esta página en uno de ellos.',
  },
  'fr': {
    heading: 'Votre navigateur est obsolète',
    body: 'Network Canvas fonctionne dans les versions récentes de Chrome, Edge, Firefox et Safari. Mettez à jour votre navigateur ou ouvrez cette page dans l’un de ces navigateurs.',
  },
  'it': {
    heading: 'Il tuo browser non è aggiornato',
    body: 'Network Canvas funziona con le versioni recenti di Chrome, Edge, Firefox e Safari. Aggiorna il browser o apri questa pagina in uno di questi browser.',
  },
  'nl': {
    heading: 'Je browser is verouderd',
    body: 'Network Canvas werkt in recente versies van Chrome, Edge, Firefox en Safari. Werk je browser bij of open deze pagina in een van die browsers.',
  },
  'pt-BR': {
    heading: 'Seu navegador está desatualizado',
    body: 'O Network Canvas funciona em versões recentes do Chrome, Edge, Firefox e Safari. Atualize seu navegador ou abra esta página em um desses navegadores.',
  },
  'zh-Hans': {
    heading: '您的浏览器版本过旧',
    body: 'Network Canvas 可在较新版本的 Chrome、Edge、Firefox 和 Safari 中使用。请更新您的浏览器，或在上述浏览器之一中打开此页面。',
  },
  'zh-Hant': {
    heading: '您的瀏覽器版本過舊',
    body: 'Network Canvas 可在較新版本的 Chrome、Edge、Firefox 和 Safari 中使用。請更新您的瀏覽器，或在上述其中一種瀏覽器中開啟此頁面。',
  },
} as const satisfies Record<string, UnsupportedBrowserMessage>;

/**
 * Set on the `<script>` element of a page whose `<html lang>` is the reader's
 * own choice of language (a localized route, a negotiated locale), so the
 * message follows it rather than the browser's languages.
 */
export const UNSUPPORTED_BROWSER_PAGE_LANGUAGE_ATTRIBUTE = 'data-page-language';

/** The id of the element the script shows the message in. */
export const UNSUPPORTED_BROWSER_ELEMENT_ID = 'nc-unsupported-browser';

/**
 * The colour test is the form the design tokens use: a browser that parses
 * plain relative colours but not `calc()` on their channels would still lose
 * every derived token.
 */
const SCRIPT_BODY = `
var d = document;
var pageFirst = !!(d.currentScript && d.currentScript.hasAttribute(pageLanguageAttribute));
var supported = false;
try {
  supported =
    typeof Array.prototype.toSorted === 'function' &&
    typeof String.prototype.isWellFormed === 'function' &&
    typeof window.CSS !== 'undefined' &&
    typeof CSS.registerProperty === 'function' &&
    CSS.supports('color', 'oklch(from red calc(l - 0.1) c h)');
} catch (e) {
  supported = false;
}
if (supported) return;
if (typeof window.stop === 'function') {
  window.stop();
} else if (d.execCommand) {
  d.execCommand('Stop');
}
function pick() {
  var browser = [].concat(navigator.languages || [], navigator.language || []);
  var page = d.documentElement.lang || [];
  var wanted = pageFirst ? [].concat(page, browser) : browser.concat(page);
  for (var i = 0; i < wanted.length; i++) {
    var tag = ('' + wanted[i]).toLowerCase();
    var base = tag.split('-')[0];
    if (base === 'zh') {
      return /hant|-tw|-hk|-mo/.test(tag) ? 'zh-Hant' : 'zh-Hans';
    }
    if (base === 'pt') return 'pt-BR';
    if (messages.hasOwnProperty(base)) return base;
  }
  return 'en';
}
var lang = pick();
var message = messages[lang];
var dir = message.dir || 'ltr';
var root = d.documentElement;
root.setAttribute('lang', lang);
root.setAttribute('dir', dir);
root.removeAttribute('class');
root.removeAttribute('style');
var style = d.createElement('style');
style.appendChild(d.createTextNode(
  'html,body{background:#fff!important;color:#1a1a1a!important;margin:0!important;padding:0!important;height:auto!important;overflow:visible!important}' +
  'body>:not(#' + id + '){display:none!important}' +
  '#' + id + '{display:block!important;box-sizing:border-box;max-width:40em;margin:0 auto;padding:4em 1.5em;font:1rem/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;text-align:start}' +
  '#' + id + ' h1{font-size:1.75em;line-height:1.25;font-weight:700;margin:0 0 .75em;color:#1a1a1a}' +
  '#' + id + ' p{font-size:1.125em;margin:0;color:#1a1a1a}'
));
var main = d.createElement('main');
main.id = id;
var heading = d.createElement('h1');
heading.appendChild(d.createTextNode(message.heading));
var text = d.createElement('p');
text.appendChild(d.createTextNode(message.body));
main.appendChild(heading);
main.appendChild(text);
function place() {
  if (style.parentNode !== (d.head || root)) (d.head || root).appendChild(style);
  var body = d.body;
  if (!body) {
    body = d.createElement('body');
    root.appendChild(body);
  }
  for (var n = body.childNodes.length - 1; n >= 0; n--) {
    if (body.childNodes[n] !== main) body.removeChild(body.childNodes[n]);
  }
  body.removeAttribute('class');
  body.removeAttribute('style');
  if (main.parentNode !== body) body.appendChild(main);
}
place();
if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', place);
if (typeof MutationObserver === 'function') {
  new MutationObserver(place).observe(root, { childList: true, subtree: true });
}
`;

// The script is inlined into HTML, where `</script>`, `<!--` or a line
// separator inside a JSON string would end or break it.
const UNSAFE_IN_INLINE_SCRIPT = /[<>/\u2028\u2029]/g;

function toScriptLiteral(value: unknown): string {
  return JSON.stringify(value).replace(
    UNSAFE_IN_INLINE_SCRIPT,
    (character) =>
      `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/**
 * The check and the message, as the source of a classic script. It must run
 * before the app's own scripts: as the first script in `<head>`.
 */
export const UNSUPPORTED_BROWSER_SCRIPT = `(function (messages, id, pageLanguageAttribute) {${SCRIPT_BODY}})(${toScriptLiteral(
  UNSUPPORTED_BROWSER_MESSAGES,
)}, ${toScriptLiteral(UNSUPPORTED_BROWSER_ELEMENT_ID)}, ${toScriptLiteral(
  UNSUPPORTED_BROWSER_PAGE_LANGUAGE_ATTRIBUTE,
)});`;
