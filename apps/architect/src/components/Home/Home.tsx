import { FlaskConical } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ErrorCode, type FileRejection, useDropzone } from 'react-dropzone';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { ChoiceDialog } from '@codaco/fresco-ui/dialogs/DialogProvider';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { exitTween, reduced, springs } from '@codaco/fresco-ui/motion';
import { SITE_NAVIGATION_SKIP_TARGET_ID } from '@codaco/fresco-ui/navigation/SiteNavigation.constants';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { ToolbarButton } from '@codaco/fresco-ui/SegmentedToolbar';
import { useBaseLanguageOffer } from '@codaco/protocol-builder/languages/useBaseLanguageOffer';
import NewProtocolDialog from '@codaco/protocol-builder/protocolFile/NewProtocolDialog';
import type {
  CurrentProtocol,
  LocaleTag,
  ExtractedAsset,
} from '@codaco/protocol-validation';
import AppUpdatePill from '~/components/AppUpdate/AppUpdatePill';
import { useActionToolbar } from '~/components/ProjectNav/ActionToolbar';
import ArchitectSiteNavigation from '~/components/ProjectNav/ArchitectSiteNavigation';
import { showProtocolOpenResultDialog } from '~/components/protocolOpenDialogs';
import {
  confirmLegacyProtocolUpgrade,
  openInLegacyArchitect,
  openLegacyLibraryProtocol,
  openNetcanvasFile,
} from '~/components/protocolOpenFlow';
import { useAppDispatch } from '~/ducks/hooks';
import {
  createNetcanvas,
  openBundledTemplate,
  openLibraryProtocol,
  type ProtocolOpenResult,
} from '~/ducks/modules/userActions/userActions';
import ArchitectLocaleSwitcher from '~/i18n/ArchitectLocaleSwitcher';
import {
  BUNDLED_TEMPLATES,
  type BundledTemplate,
  type ProtocolSourceRef,
} from '~/templates';
import { loadSampleAssets, sampleProtocol } from '~/templates/sample-protocol';
import ColorThemeSwitcher from '~/theme/ColorThemeSwitcher';
import { cx } from '~/utils/cva';
import {
  describeImportFailure,
  getImportFailureKind,
} from '~/utils/importFailure';
import { reportError } from '~/utils/reportError';

import Cover from './cover/Cover';
import CreateStep from './cover/CreateStep';
import OpenStep from './cover/OpenStep';
import StartPage, { MEASURE } from './cover/StartPage';
import TemplatesStep from './cover/TemplatesStep';
import { useStartPlace } from './cover/useStartPlace';
import ProtocolInfoDialog from './library/ProtocolInfoDialog';
import { useProtocolRows } from './library/useProtocolRows';
import ProtocolLoadingOverlay from './ProtocolLoadingOverlay';
import { useStartScreenMotion } from './useStartScreenMotion';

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
});

/** The name of a protocol that is written in English. */
const DEVELOPMENT_PROTOCOL = 'Development Protocol';

const Home = () => {
  const headerRef = useRef<HTMLDivElement>(null);
  const intl = useAppIntl();
  const dispatch = useAppDispatch();
  const reduceMotion = usePrefersReducedMotion() ?? false;
  const { rise } = useStartScreenMotion();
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
  // Templates are named before opening, so the new protocol is saved
  // in the library under a user-chosen name. Selecting a template opens the naming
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
          defaultName: DEVELOPMENT_PROTOCOL,
          sourceRef: { kind: 'development', id: 'development' },
        });
      })();
    }
  }, []);
  // The page has no actions of its own beside Feedback.
  useActionToolbar(
    useMemo(
      () => ({
        rowClassName: MEASURE,
        developerActions: import.meta.env.DEV ? (
          <ToolbarButton
            key="development-protocol"
            icon={<FlaskConical />}
            collapsible
            onClick={handleOpenDevProtocol}
          >
            {DEVELOPMENT_PROTOCOL}
          </ToolbarButton>
        ) : undefined,
      }),
      [handleOpenDevProtocol],
    ),
  );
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
  const { rows, isLoaded, status, readAgain, infoDialog } = useProtocolRows({
    onOpenProtocol: handleOpenLibraryProtocol,
    onOpenLegacyProtocol: handleOpenLegacyProtocol,
    onUpgradeLegacyProtocol: handleUpgradeLegacyProtocol,
    onOpenInLegacyArchitect: handleOpenInLegacyArchitect,
  });
  const {
    place: { page, turn, cameBackFrom },
    goTo,
    goBack,
  } = useStartPlace(isLoaded);
  // A dialog belongs to the page that it was opened on, which the browser's
  // buttons can leave while it is open.
  const [pageOfDialogs, setPageOfDialogs] = useState(page);
  if (pageOfDialogs !== page) {
    setPageOfDialogs(page);
    setShowNewDialog(false);
    setPendingTemplate(null);
    infoDialog.onClose();
  }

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
      <ProtocolInfoDialog {...infoDialog} />

      <div
        {...getRootProps()}
        className="relative h-full min-w-0 overflow-hidden"
      >
        <input {...getInputProps()} aria-hidden="true" tabIndex={-1} />

        {/* Dropzone */}
        <AnimatePresence>
          {isDragActive && (
            <motion.div
              key="drop-zone"
              aria-hidden
              initial={{ opacity: 0, scale: 1.02 }}
              animate={{
                opacity: 1,
                scale: 1,
                transition: reduced(springs.snap, reduceMotion),
              }}
              exit={{
                opacity: 0,
                transition: reduced(exitTween, reduceMotion),
              }}
              className="border-action bg-action/10 pointer-events-none fixed inset-3 z-20 rounded-2xl border-4 border-dashed"
            />
          )}
        </AnimatePresence>

        {/* In front of the pages, which are placed over the whole window, and
            of the toolbar, which the menu of a narrow window reaches. */}
        <motion.div
          ref={headerRef}
          variants={rise()}
          initial="hidden"
          animate="visible"
          className={cx(
            MEASURE,
            'relative z-30 [--site-navigation-page-height:var(--architect-route-height,100dvh)]',
          )}
        >
          <ArchitectSiteNavigation
            menuBar={headerRef}
            // The icon of the menu button, and not its box, ends at the edge.
            containerClassName="tablet-landscape:px-0 min-h-27 w-auto px-0 @max-[46rem]:-me-4 @min-[30rem]:px-0"
            renderUtility={({ view }) => (
              <div className="flex items-center gap-4">
                <ArchitectLocaleSwitcher
                  display={view === 'desktop' ? 'icon' : 'label'}
                />
                <ColorThemeSwitcher view={view} />
                <AppUpdatePill />
              </div>
            )}
          />
        </motion.div>
        {/* Nothing is shown until the library counts as loaded, because the
            button that opens a protocol depends on it. */}
        <main
          id={SITE_NAVIGATION_SKIP_TARGET_ID}
          className="absolute inset-0 overflow-hidden"
        >
          {isLoaded && (
            <AnimatePresence custom={turn}>
              {page === 'cover' && (
                <StartPage key="cover" turn={turn}>
                  <Cover
                    cameBackFrom={cameBackFrom}
                    recent={rows[0]}
                    onCreate={() => goTo('create')}
                    // With nothing in the library the only protocol to open is a file.
                    onOpenExisting={() =>
                      rows.length === 0 && status === 'read'
                        ? openFileDialog()
                        : goTo('open')
                    }
                    onOpenSample={handleOpenSample}
                  />
                </StartPage>
              )}
              {page === 'create' && (
                <StartPage key="create" turn={turn}>
                  <CreateStep
                    templateCount={BUNDLED_TEMPLATES.length}
                    cameBackFrom={cameBackFrom}
                    onBack={goBack}
                    onScratch={() => setShowNewDialog(true)}
                    onTemplate={() => goTo('templates')}
                  />
                </StartPage>
              )}
              {page === 'templates' && (
                <StartPage key="templates" turn={turn}>
                  <TemplatesStep
                    templates={BUNDLED_TEMPLATES}
                    onBack={goBack}
                    onUseTemplate={handleOpenTemplate}
                  />
                </StartPage>
              )}
              {page === 'open' && (
                <StartPage key="open" turn={turn}>
                  <OpenStep
                    rows={rows}
                    status={status}
                    onReadAgain={readAgain}
                    onOpenFile={openFileDialog}
                    onBack={goBack}
                  />
                </StartPage>
              )}
            </AnimatePresence>
          )}
        </main>
      </div>
    </>
  );
};
export default Home;
