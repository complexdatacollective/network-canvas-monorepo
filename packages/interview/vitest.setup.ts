// jest-dom matchers (toBeInTheDocument, toHaveAttribute, etc.) for unit tests.
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';

// jsdom doesn't implement Element.scrollTo. fresco-ui's default
// onSubmitInvalid (focusFirstError) scrolls the first invalid field into view,
// so a missing shim surfaces as an unhandled error in any invalid-submit test.
function scrollTo() {
  // no-op
}
if (typeof Element.prototype.scrollTo !== 'function') {
  Element.prototype.scrollTo = scrollTo;
}

// jsdom doesn't implement ResizeObserver, which fresco-ui's ScrollArea (and so
// its DropdownMenu) uses. Nothing is laid out, so nothing is ever resized; a
// test that needs a size to be reported stubs its own.
class InertResizeObserver implements ResizeObserver {
  observe() {}

  unobserve() {}

  disconnect() {}
}
globalThis.ResizeObserver ??= InertResizeObserver;

// The Shell keeps the participant's language choice in the tab's
// sessionStorage, keyed by interview id. Many tests share an interview id, so
// a choice made in one must not carry into the next.
afterEach(() => {
  if (typeof window !== 'undefined') window.sessionStorage.clear();
});
