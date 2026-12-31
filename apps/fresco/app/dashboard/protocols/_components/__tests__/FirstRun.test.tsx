import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import TemplateGallery from '../../templates/_components/TemplateGallery';
import FirstRun from '../FirstRun';
import { exampleTemplates } from '../testing/exampleTemplates';
import ShowInFresco from '../testing/ShowInFresco';

const { createProtocolFromTemplate } = vi.hoisted(() => ({
  createProtocolFromTemplate: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/createProtocol', () => ({
  createBlankProtocol: vi.fn(),
  createProtocolFromTemplate,
}));

const REASON = 'This protocol contains files. Set up file storage first.';
const onCreated = vi.fn();
const onImport = vi.fn();

const showFirstRun = (storageReady: boolean) =>
  render(
    <ShowInFresco>
      <FirstRun
        storageReady={storageReady}
        templates={exampleTemplates}
        onCreated={onCreated}
        onImport={onImport}
      />
    </ShowInFresco>,
  );

const createFrom = async (button: HTMLElement) => {
  createProtocolFromTemplate.mockResolvedValue({
    status: 'created',
    lineageId: 'new',
    name: 'New',
  });
  fireEvent.click(button);
  const dialog = within(await screen.findByRole('dialog'));
  fireEvent.click(dialog.getByRole('button', { name: /Create protocol/i }));
  await waitFor(() => expect(onCreated).toHaveBeenCalledWith('new'));
};

beforeEach(() => vi.resetAllMocks());

describe('the first protocol', () => {
  it('can be the sample protocol, with a name that can be changed', async () => {
    showFirstRun(true);
    await createFrom(
      screen.getByRole('button', { name: 'Use the sample protocol' }),
    );
    expect(createProtocolFromTemplate).toHaveBeenCalledExactlyOnceWith({
      templateId: 'sample',
      name: 'Sample Protocol',
    });
  });

  it('cannot be the sample protocol without file storage, and says why', () => {
    showFirstRun(false);
    const button = screen.getByRole('button', {
      name: 'Use the sample protocol',
    });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription(REASON);
    fireEvent.click(button);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    for (const name of ['New protocol', 'Import']) {
      expect(screen.getByRole('button', { name })).not.toHaveAttribute(
        'aria-disabled',
      );
    }
  });

  it('can be one of the nine templates, on their own page', () => {
    showFirstRun(true);
    expect(screen.getByText(/^9 research templates/)).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'Browse templates' }),
    ).toHaveAttribute('href', '/dashboard/protocols/templates');
  });

  it('can be a file', () => {
    showFirstRun(true);
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(onImport).toHaveBeenCalledOnce();
  });
});

describe('the templates', () => {
  const showGallery = (storageReady: boolean) =>
    render(
      <ShowInFresco>
        <TemplateGallery
          templates={exampleTemplates}
          storageReady={storageReady}
          onCreated={onCreated}
        />
      </ShowInFresco>,
    );
  const getUseButton = () =>
    screen.getByRole('button', { name: 'Use this template' });

  it('do not include the sample protocol', async () => {
    showGallery(true);
    const list = within(await screen.findByRole('list', { name: 'Templates' }));
    expect(list.getAllByRole('button')).toHaveLength(9);
    expect(list.queryByText('Sample Protocol')).not.toBeInTheDocument();
  });

  it('can be used without file storage, except the one with files', async () => {
    showGallery(false);
    const unavailable: string[] = [];
    const list = await screen.findByRole('list', { name: 'Templates' });
    for (const button of within(list).getAllByRole('button')) {
      fireEvent.click(button);
      const name = screen.getByRole('heading', { level: 2 }).textContent;
      expect(button).toHaveTextContent(name);
      if (getUseButton().hasAttribute('aria-disabled')) {
        expect(getUseButton()).toHaveAccessibleDescription(REASON);
        unavailable.push(name);
      }
    }
    expect(unavailable).toEqual(['Transnational Networks']);
  });

  it('describes the template that is chosen, and creates a protocol from it', async () => {
    showGallery(true);
    fireEvent.click(
      await screen.findByRole('button', { name: /^Transnational Networks/ }),
    );
    const article = within(screen.getByRole('article'));
    expect(article.getByText('English, Spanish')).toBeVisible();
    expect(article.getByText('People who support you')).toBeVisible();
    expect(article.getByText('This stage has skip logic')).toBeVisible();

    await createFrom(getUseButton());
    expect(createProtocolFromTemplate).toHaveBeenCalledExactlyOnceWith({
      templateId: 'transnational-networks',
      name: 'Transnational Networks',
    });
  });
});
