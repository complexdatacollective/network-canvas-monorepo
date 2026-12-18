import '@codaco/tailwind-config/fonts/inclusive-sans.css';
import '@codaco/tailwind-config/fonts/nunito.css';
import '@codaco/tailwind-config/fonts/readex-pro.css';
import {
  UNSUPPORTED_BROWSER_PAGE_LANGUAGE_ATTRIBUTE,
  UNSUPPORTED_BROWSER_SCRIPT,
} from '@codaco/shared-consts';
import NotFoundContent from '~/components/NotFound/NotFoundContent';
import { ThemeProvider } from '~/components/Providers/theme-provider';

export default function NotFound() {
  return (
    <html lang="en">
      <head>
        <script
          id="unsupported-browser"
          {...{ [UNSUPPORTED_BROWSER_PAGE_LANGUAGE_ATTRIBUTE]: '' }}
        >
          {UNSUPPORTED_BROWSER_SCRIPT}
        </script>
      </head>
      <ThemeProvider
        attribute="data-theme"
        enableSystem
        enableColorScheme
        storageKey="nc-docs-site"
      >
        <body className="flex h-screen items-center justify-center">
          <NotFoundContent />
        </body>
      </ThemeProvider>
    </html>
  );
}
