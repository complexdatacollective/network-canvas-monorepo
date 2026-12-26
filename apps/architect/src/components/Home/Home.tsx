import {
  BookOpen,
  CodeXml,
  FilePlus,
  FolderOpen,
  Upload,
  Users,
} from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { ErrorCode, type FileRejection, useDropzone } from 'react-dropzone';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import type { ChoiceDialog } from '@codaco/fresco-ui/dialogs/DialogProvider';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { usePageActive } from '@codaco/fresco-ui/pageActivity';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { documentationLinks } from '@codaco/protocol-builder/display/documentationLinks';
import { useBaseLanguageOffer } from '@codaco/protocol-builder/languages/useBaseLanguageOffer';
import NewProtocolDialog from '@codaco/protocol-builder/protocolFile/NewProtocolDialog';
import type {
  CurrentProtocol,
  LocaleTag,
  ExtractedAsset,
} from '@codaco/protocol-validation';
import { COMMUNITY_FORUM_URL } from '@codaco/shared-consts';
import AppUpdatePill from '~/components/AppUpdate/AppUpdatePill';
import NavLink from '~/components/ProjectNav/NavLink';
import NavShell from '~/components/ProjectNav/NavShell';
import { showProtocolOpenResultDialog } from '~/components/protocolOpenDialogs';
import {
  confirmLegacyProtocolUpgrade,
  openInLegacyArchitect,
  openLegacyLibraryProtocol,
  openNetcanvasFile,
} from '~/components/protocolOpenFlow';
import { routeFocusTargetProps } from '~/components/RouteFocus';
import { useAppDispatch } from '~/ducks/hooks';
import {
  createNetcanvas,
  openBundledTemplate,
  openLibraryProtocol,
  type ProtocolOpenResult,
} from '~/ducks/modules/userActions/userActions';
import { formatConfig } from '~/i18n/formatConfig';
import {
  BUNDLED_TEMPLATES,
  type BundledTemplate,
  type ProtocolSourceRef,
} from '~/templates';
import { loadSampleAssets, sampleProtocol } from '~/templates/sample-protocol';
import {
  describeImportFailure,
  getImportFailureKind,
} from '~/utils/importFailure';
import { reportError } from '~/utils/reportError';

import LibraryPanel from './LibraryPanel';
import ProtocolLoadingOverlay from './ProtocolLoadingOverlay';
import { TIMELINE_SCRIPT } from './timelineScript';
import TransitMap from './TransitMap';

// Rich-text tag renderers live at module scope so they keep one identity across
// renders (an inline arrow returning JSX is a component defined during render).
const renderActionSpan = (chunks: ReactNode[]) => (
  <span className="text-action">{chunks}</span>
);

const renderCode = (chunks: ReactNode[]) => (
  <code className="code">{chunks}</code>
);

const configMessages = defineMessages({
  docs: {
    id: 'architect.home.home.config.docs',
    defaultMessage: 'Docs',
    description:
      'Link in the top navigation bar of the start screen that opens the Network Canvas documentation website in a new tab.',
  },
  community: {
    id: 'architect.home.home.config.community',
    defaultMessage: 'Community',
    description:
      'Link in the top navigation bar of the start screen that opens the Network Canvas community forum in a new tab.',
  },
});
const messages = defineMessages({
  protocolImportError: {
    id: 'architect.home.home.protocolImportError',
    defaultMessage: 'Protocol Import Error',
    description:
      'Title of the error dialog shown when opening a bundled template or sample protocol from the start screen fails.',
  },
  nameYourProtocol: {
    id: 'architect.home.home.nameYourProtocol',
    defaultMessage: 'Name your protocol',
    description:
      'Title of the dialog on the start screen that asks the researcher to name the new protocol made from a chosen template or sample protocol.',
  },
  welcomeToArchitect: {
    id: 'architect.home.home.welcomeToArchitect',
    defaultMessage: 'Welcome to <span>Architect</span>',
    description:
      'Main heading of the start screen. span wraps the product name Architect, which is shown in an accent colour and is not translated.',
  },
  architectIsTheProtocolDesignerFor: {
    id: 'architect.home.home.architectIsTheProtocolDesignerFor',
    defaultMessage:
      'Architect is the protocol designer for Network Canvas. Compose name generators, capture ordinal and categorical data, map connections, and explore narratives.',
    description:
      'Introductory paragraph under the main heading of the start screen, describing what Architect is for.',
  },
  createANewProtocol: {
    id: 'architect.home.home.createANewProtocol',
    defaultMessage: 'Create a new protocol',
    description:
      'Button on the start screen that opens the dialog for creating a new, empty protocol.',
  },
  openExistingProtocol: {
    id: 'architect.home.home.openExistingProtocol',
    defaultMessage: 'Open existing protocol',
    description:
      "Button on the start screen that opens the computer's file picker to choose a protocol file (.netcanvas) to open.",
  },
  orDropANetcanvasFileAnywhere: {
    id: 'architect.home.home.orDropANetcanvasFileAnywhere',
    defaultMessage:
      'Or drop a <code>.netcanvas</code> file anywhere on this page',
    description:
      'Hint under the start-screen buttons: a protocol file can also be dragged onto the page to open it. code wraps the file extension .netcanvas, which is not translated.',
  },
});

const NAV_LINKS = [
  {
    href: documentationLinks.home,
    label: configMessages.docs,
    Icon: BookOpen,
  },
  {
    href: COMMUNITY_FORUM_URL,
    label: configMessages.community,
    Icon: Users,
  },
  {
    href: 'https://github.com/complexdatacollective',
    label: 'GitHub',
    Icon: CodeXml,
  },
];
const Home = () => {
  const intl = useAppIntl();
  const dispatch = useAppDispatch();
  const { openDialog } = useDialog();
  const offerBaseLanguage = useBaseLanguageOffer();
  const [isLoading, setIsLoading] = useState(false);
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState<{
    protocol: CurrentProtocol;
    defaultName: string;
    loadAssets?: () => Promise<ExtractedAsset[]>;
    sourceRef?: ProtocolSourceRef;
  } | null>(null);
  const [visibleCount, setVisibleCount] = useState(3);
  // The map gains a station every few seconds, forever, so it only grows while
  // the page is in front of the user. Out of sight the stations already moving
  // settle and nothing more is drawn.
  const pageActive = usePageActive();
  useEffect(() => {
    if (!pageActive) return undefined;
    const id = setInterval(() => setVisibleCount((c) => c + 1), 2400);
    return () => clearInterval(id);
  }, [pageActive]);
  // The loading overlay covers async work (dispatch, asset loading) only. It
  // must be dismissed before any dialog is awaited, otherwise the spinner
  // (rendered at a high z-index) paints over the dialog and blocks its buttons.
  const runAction = useCallback(
    async <T,>(action: () => Promise<T>): Promise<T> => {
      setIsLoading(true);
      try {
        return await action();
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );
  const handleCreate = useCallback(
    ({
      name,
      locales,
      defaultLocale,
    }: {
      name: string;
      locales: readonly LocaleTag[];
      defaultLocale: LocaleTag;
    }): Promise<void> => {
      setShowNewDialog(false);
      void (async () => {
        // Asked before the loading overlay, which would cover the question.
        const bases = await offerBaseLanguage(locales, [], defaultLocale);
        await runAction(async () => {
          await dispatch(
            createNetcanvas({
              name,
              localization: { defaultLocale, locales: [...locales, ...bases] },
            }),
          );
        });
      })();
      return Promise.resolve();
    },
    [dispatch, offerBaseLanguage, runAction],
  );
  const handleOpenLocalFile = useCallback(
    async (file: File) => {
      await openNetcanvasFile({ file, dispatch, openDialog, runAction });
    },
    [dispatch, openDialog, runAction],
  );
  const onDrop = (files: File[], fileRejections: readonly FileRejection[]) => {
    // With `multiple: false`, react-dropzone accepts the first file of a
    // multi-file drop and rejects the rest as too-many-files. Which file came
    // "first" is arbitrary to the researcher, so a multi-file drop opens nothing.
    const tooManyFilesCode: string = ErrorCode.TooManyFiles;
    if (
      fileRejections.some(({ errors }) =>
        errors.some(({ code }) => code === tooManyFilesCode),
      )
    ) {
      return;
    }
    const file = files[0];
    if (file) {
      void handleOpenLocalFile(file);
    }
  };
  const {
    getRootProps,
    getInputProps,
    isDragActive,
    open: openFileDialog,
  } = useDropzone({
    onDrop,
    accept: { 'application/octet-stream': ['.netcanvas'] },
    multiple: false,
    noClick: true,
    noKeyboard: true,
  });
  // Templates are named before opening, so the new library entry lands in
  // Recents under a user-chosen name. Selecting a template opens the naming
  // dialog; confirming it fetches and instantiates the protocol.
  const handleOpenSample = useCallback(() => {
    setPendingTemplate({
      protocol: sampleProtocol,
      loadAssets: loadSampleAssets,
      defaultName: 'Sample Protocol',
      sourceRef: { kind: 'sample', id: 'sample' },
    });
  }, []);
  // Dev-only. The dynamic import sits behind `import.meta.env.DEV` so the
  // Development protocol and its bundled assets (a ~24 MB video) are tree-shaken
  // out of the production build entirely.
  const handleOpenDevProtocol = useCallback(() => {
    if (import.meta.env.DEV) {
      void (async () => {
        const { developmentProtocol, loadDevelopmentAssets } =
          await import('~/templates/development-protocol');
        setPendingTemplate({
          protocol: developmentProtocol,
          loadAssets: loadDevelopmentAssets,
          defaultName: 'Development Protocol',
          sourceRef: { kind: 'development', id: 'development' },
        });
      })();
    }
  }, []);
  const handleOpenTemplate = useCallback((template: BundledTemplate) => {
    setPendingTemplate({
      protocol: template.protocol,
      loadAssets: template.loadAssets,
      defaultName: template.name,
      sourceRef: template.sourceRef,
    });
  }, []);
  const handleConfirmTemplate = useCallback(
    ({ name }: { name: string }): Promise<void> => {
      const template = pendingTemplate;
      setPendingTemplate(null);
      if (!template) return Promise.resolve();
      void (async () => {
        let result: ProtocolOpenResult;
        try {
          result = await runAction(async () => {
            const assets: ExtractedAsset[] | undefined = template.loadAssets
              ? await template.loadAssets()
              : undefined;
            return dispatch(
              openBundledTemplate({
                protocol: template.protocol,
                name,
                assets,
                sourceRef: template.sourceRef,
              }),
            ).unwrap();
          });
        } catch (error) {
          // Only report what Architect cannot describe. A storage failure is
          // reachable here and is a fact about the researcher's device, not a
          // defect; sending it to exception tracking buries the ones that are.
          if (getImportFailureKind(error) === null) {
            reportError(error);
          }
          // This branch is the template's own asset loading and the thunk's
          // rejection — never an archive — so the default talks about the
          // template. `describeImportFailure` still runs first because a
          // storage failure is reachable here and describes itself better.
          await showProtocolOpenResultDialog({
            result: {
              status: 'error',
              title: createMessageError(messages.protocolImportError),
              ...describeImportFailure(error, 'template'),
            },
            openDialog,
          });
          return;
        }
        await showProtocolOpenResultDialog({ result, openDialog });
      })();
      return Promise.resolve();
    },
    [dispatch, openDialog, pendingTemplate, runAction],
  );
  const handleOpenLibraryProtocol = useCallback(
    (id: string) => {
      void (async () => {
        const result = await runAction(() =>
          dispatch(openLibraryProtocol({ id })).unwrap(),
        );
        await showProtocolOpenResultDialog({ result, openDialog });
      })();
    },
    [dispatch, openDialog, runAction],
  );
  // Protocols listed from Architect 8's library. Each runs the shared open
  // flow, which shows its own dialogs outside `runAction`.
  const handleOpenLegacyProtocol = useCallback(
    (legacyId: string, finalFocus?: ChoiceDialog['finalFocus']) => {
      void openLegacyLibraryProtocol({
        legacyId,
        dispatch,
        openDialog,
        runAction,
        finalFocus,
      });
    },
    [dispatch, openDialog, runAction],
  );
  const handleUpgradeLegacyProtocol = useCallback(
    (legacyId: string, finalFocus?: ChoiceDialog['finalFocus']) => {
      void confirmLegacyProtocolUpgrade({
        legacyId,
        dispatch,
        openDialog,
        runAction,
        finalFocus,
      });
    },
    [dispatch, openDialog, runAction],
  );
  const handleOpenInLegacyArchitect = useCallback(
    (legacyId: string) => {
      void openInLegacyArchitect({ legacyId, dispatch, openDialog });
    },
    [dispatch, openDialog],
  );
  return (
    <>
      <ProtocolLoadingOverlay open={isLoading} />
      <NewProtocolDialog
        open={showNewDialog}
        onOpenChange={setShowNewDialog}
        onCreate={handleCreate}
      />
      <NewProtocolDialog
        open={pendingTemplate !== null}
        onOpenChange={(open) => {
          if (!open) setPendingTemplate(null);
        }}
        chooseLanguages={false}
        onCreate={handleConfirmTemplate}
        title={intl.formatMessage(messages.nameYourProtocol)}
        initialName={pendingTemplate?.defaultName}
      />

      <div
        {...getRootProps()}
        className="flex h-full min-w-0 flex-col overflow-x-hidden"
      >
        <input {...getInputProps()} aria-hidden="true" tabIndex={-1} />

        {/* Dropzone */}
        {isDragActive && (
          <div
            aria-hidden
            className="border-action bg-action/10 fixed inset-3 z-20 rounded-2xl border-4 border-dashed"
          />
        )}

        <NavShell
          items={formatConfig(NAV_LINKS, intl).map(({ href, label, Icon }) => (
            <NavLink
              key={href}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="relative inline-flex items-center gap-2">
                <Icon className="size-4 shrink-0" aria-hidden />
                {label}
              </span>
            </NavLink>
          ))}
          end={<AppUpdatePill />}
        />

        {/* Hero section. Below the tablet-landscape breakpoint the library
            fills the width of the window, so it ends above the toolbar with
            Feedback in it (`--architect-action-toolbar-reach`). From there up
            the toolbar is under the timeline beside it. */}

        <main className="laptop:px-0 max-tablet-landscape:pb-[calc(var(--architect-action-toolbar-reach,3.5rem)+0.75rem)] mx-auto mt-8 flex min-h-0 w-full max-w-7xl flex-1 flex-col overflow-x-hidden overflow-y-auto px-8 pb-8">
          <div className="tablet-landscape:flex-row laptop:gap-4 flex min-h-0 w-full min-w-0 flex-1 flex-col items-stretch gap-6">
            <div
              aria-hidden
              className="tablet-landscape:block desktop:w-1/2 pointer-events-none hidden h-full w-2/5 shrink-0"
            >
              <TransitMap
                stops={formatConfig(TIMELINE_SCRIPT, intl)}
                count={visibleCount}
              />
            </div>

            <div className="short:gap-3 laptop:gap-8 @container-size flex h-full min-w-0 flex-1 flex-col items-start justify-start gap-6 text-start">
              <div className="flex w-full flex-col items-start gap-8">
                <div className="flex w-full flex-col items-start gap-4">
                  <Heading
                    level="h1"
                    variant="display-heading"
                    margin="none"
                    className="leading-[0.92] font-black tracking-tight"
                    {...routeFocusTargetProps}
                  >
                    {intl.formatMessage(messages.welcomeToArchitect, {
                      span: renderActionSpan,
                    })}
                  </Heading>
                  <Paragraph
                    intent="lead"
                    emphasis="muted"
                    margin="none"
                    className="hidden max-w-xl [@container_(height>760px)]:block"
                  >
                    {intl.formatMessage(
                      messages.architectIsTheProtocolDesignerFor,
                    )}
                  </Paragraph>
                </div>

                <div className="flex w-full flex-col items-start gap-3 @min-md:flex-row @min-md:flex-nowrap">
                  <Button
                    color="primary"
                    onClick={() => setShowNewDialog(true)}
                    className="@min-xl:h-16 @min-xl:px-8 @min-xl:text-lg"
                  >
                    <FilePlus />
                    {intl.formatMessage(messages.createANewProtocol)}
                  </Button>
                  <Button
                    color="default"
                    variant="glass"
                    onClick={openFileDialog}
                    className="[--control-border-width:0px] @min-xl:h-16 @min-xl:px-8 @min-xl:text-lg"
                  >
                    <FolderOpen />
                    {intl.formatMessage(messages.openExistingProtocol)}
                  </Button>
                </div>

                <Paragraph className="hint my-0 hidden items-center gap-1.5 [@container_(height>760px)]:flex">
                  <Upload className="h-3.5 w-3.5" />
                  {intl.formatMessage(messages.orDropANetcanvasFileAnywhere, {
                    code: renderCode,
                  })}
                </Paragraph>
              </div>

              <LibraryPanel
                templates={BUNDLED_TEMPLATES}
                onOpenProtocol={handleOpenLibraryProtocol}
                onOpenLegacyProtocol={handleOpenLegacyProtocol}
                onUpgradeLegacyProtocol={handleUpgradeLegacyProtocol}
                onOpenInLegacyArchitect={handleOpenInLegacyArchitect}
                onOpenSample={handleOpenSample}
                onOpenDevProtocol={handleOpenDevProtocol}
                onOpenTemplate={handleOpenTemplate}
              />
            </div>
          </div>
        </main>
      </div>
    </>
  );
};
export default Home;
