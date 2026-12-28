import { BookOpen, CodeXml, FlaskConical, Users } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useMemo, useState } from 'react';
import { ErrorCode, type FileRejection, useDropzone } from 'react-dropzone';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { ChoiceDialog } from '@codaco/fresco-ui/dialogs/DialogProvider';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { exitTween, reduced, springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { ToolbarButton } from '@codaco/fresco-ui/SegmentedToolbar';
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
import { useActionToolbar } from '~/components/ProjectNav/ActionToolbar';
import NavLink from '~/components/ProjectNav/NavLink';
import NavShell from '~/components/ProjectNav/NavShell';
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

import Cover from './cover/Cover';
import CreateStep from './cover/CreateStep';
import OpenStep from './cover/OpenStep';
import StartPage, { MEASURE, type Turn } from './cover/StartPage';
import TemplatesStep from './cover/TemplatesStep';
import ProtocolInfoDialog from './library/ProtocolInfoDialog';
import { useProtocolRows } from './library/useProtocolRows';
import ProtocolLoadingOverlay from './ProtocolLoadingOverlay';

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
/** The name of a protocol that is written in English. */
const DEVELOPMENT_PROTOCOL = 'Development Protocol';

/** The pages of the start screen. */
type Page = 'cover' | 'create' | 'templates' | 'open';

const Home = () => {
  const [{ page, turn }, setPlace] = useState<{ page: Page; turn: Turn }>({
    page: 'cover',
    turn: 1,
  });
  const goTo = (next: Page) => setPlace({ page: next, turn: 1 });
  const goBackTo = (next: Page) => setPlace({ page: next, turn: -1 });
  const intl = useAppIntl();
  const dispatch = useAppDispatch();
  const reduceMotion = usePrefersReducedMotion() ?? false;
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

        <NavShell
          className={MEASURE}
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
        {/* Nothing is shown until the library counts as loaded, because the
            button that opens a protocol depends on it. */}
        <main className="absolute inset-0 overflow-hidden">
          {isLoaded && (
            <AnimatePresence initial={false} custom={turn}>
              {page === 'cover' && (
                <StartPage key="cover" turn={turn}>
                  <Cover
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
                    onBack={() => goBackTo('cover')}
                    onScratch={() => setShowNewDialog(true)}
                    onTemplate={() => goTo('templates')}
                  />
                </StartPage>
              )}
              {page === 'templates' && (
                <StartPage key="templates" turn={turn}>
                  <TemplatesStep
                    templates={BUNDLED_TEMPLATES}
                    onBack={() => goBackTo('create')}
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
                    onBack={() => goBackTo('cover')}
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
