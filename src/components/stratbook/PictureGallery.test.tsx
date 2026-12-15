import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeStrat } from '@/test-utils/factories';
import {
  buildStratbookContext,
  type StratbookContextValue,
} from '@/test-utils/stratbookTestContext';

const provider = vi.hoisted(() => ({ useStratbookContext: vi.fn() }));
vi.mock('./StratbookProvider', () => provider);

// Downsizing needs canvas, which jsdom does not have
const resize = vi.hoisted(() => ({ fileToDataUrl: vi.fn() }));
vi.mock('@/lib/pictureResize', () => resize);

import { PictureGallery, pictureUrl } from './PictureGallery';

const DATA_URL = 'data:image/jpeg;base64,AAAA';
const strat = makeStrat({
  id: 7,
  pictures: [
    { id: 31, title: 'Spawns' },
    { id: 32, title: '' },
  ],
});

const png = (name: string) => new File(['x'], name, { type: 'image/png' });

function setup(editing = false) {
  const addPicture = vi.fn<StratbookContextValue['addPicture']>(
    async (_stratId, title) => ({ id: 99, title })
  );
  const context = buildStratbookContext({ addPicture });
  provider.useStratbookContext.mockReturnValue(context);
  const view = render(<PictureGallery strat={strat} editing={editing} />);
  const input = view.container.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('file input not found');
  }
  return { context, addPicture, input, ...view };
}

beforeEach(() => {
  vi.clearAllMocks();
  resize.fileToDataUrl.mockResolvedValue(DATA_URL);
});

describe('PictureGallery', () => {
  it('shows stored pictures through the pictures route', () => {
    setup();

    expect(pictureUrl(31)).toBe('/stratbook/pictures/31');
    const thumbs = screen.getAllByRole('button', { name: /^Enlarge picture/ });
    expect(thumbs).toHaveLength(2);
    expect(thumbs[0].querySelector('img')).toHaveAttribute(
      'src',
      '/stratbook/pictures/31'
    );
    expect(screen.getByText('Spawns')).toBeInTheDocument();
    // an untitled picture still gets a caption
    expect(screen.getByText('Picture')).toBeInTheDocument();
  });

  it('uploads a chosen image, titled after the file without its extension', async () => {
    const { addPicture, input } = setup();
    const file = png('inside.cave.png');

    await userEvent.upload(input, file);

    await waitFor(() => {
      expect(addPicture).toHaveBeenCalledWith(7, 'inside.cave', DATA_URL);
    });
    expect(resize.fileToDataUrl).toHaveBeenCalledWith(file);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('uploads several images one after another', async () => {
    const { addPicture, input } = setup();

    await userEvent.upload(input, [png('a.png'), png('b.png')]);

    await waitFor(() => expect(addPicture).toHaveBeenCalledTimes(2));
    expect(addPicture).toHaveBeenNthCalledWith(1, 7, 'a', DATA_URL);
    expect(addPicture).toHaveBeenNthCalledWith(2, 7, 'b', DATA_URL);
  });

  it('ignores files that are not images', async () => {
    const { addPicture, input } = setup();
    const user = userEvent.setup({ applyAccept: false });

    await user.upload(
      input,
      new File(['x'], 'notes.txt', { type: 'text/plain' })
    );

    expect(resize.fileToDataUrl).not.toHaveBeenCalled();
    expect(addPicture).not.toHaveBeenCalled();
  });

  it('reports a picture that cannot be read', async () => {
    resize.fileToDataUrl.mockRejectedValue(new Error('Picture is too large'));
    const { addPicture, input } = setup();

    await userEvent.upload(input, png('huge.png'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This picture could not be read.'
    );
    expect(addPicture).not.toHaveBeenCalled();
    // the drop zone is usable again
    expect(screen.getByText('Add picture')).toBeInTheDocument();
  });

  it('reports an upload the server did not accept', async () => {
    const { addPicture, input } = setup();
    addPicture.mockResolvedValue(undefined);

    await userEvent.upload(input, png('lineup.png'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not upload the picture.'
    );
  });

  it('uploads an image pasted anywhere on the page', async () => {
    const { addPicture } = setup();
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', {
      value: { files: [png('screenshot.png')] },
    });

    fireEvent(document, paste);

    await waitFor(() => {
      expect(addPicture).toHaveBeenCalledWith(7, 'screenshot', DATA_URL);
    });
    expect(paste.defaultPrevented).toBe(true);
  });

  it('leaves a text paste alone', () => {
    const { addPicture } = setup();
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: { files: [] } });

    fireEvent(document, paste);

    expect(paste.defaultPrevented).toBe(false);
    expect(addPicture).not.toHaveBeenCalled();
  });

  it('stops listening for pastes when it is unmounted', () => {
    const { addPicture, unmount } = setup();
    unmount();
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', {
      value: { files: [png('late.png')] },
    });

    fireEvent(document, paste);

    expect(resize.fileToDataUrl).not.toHaveBeenCalled();
    expect(addPicture).not.toHaveBeenCalled();
  });

  it('uploads images dropped on the drop zone', async () => {
    const { addPicture } = setup();
    const zone = screen.getByText('Add picture').closest('label');
    if (!zone) throw new Error('drop zone not found');

    fireEvent.drop(zone, { dataTransfer: { files: [png('dropped.png')] } });

    await waitFor(() => {
      expect(addPicture).toHaveBeenCalledWith(7, 'dropped', DATA_URL);
    });
  });

  it('enlarges a picture and closes it again', async () => {
    setup();

    await userEvent.click(
      screen.getByRole('button', { name: 'Enlarge picture: Spawns' })
    );

    const dialog = await screen.findByRole('dialog', { name: 'Spawns' });
    expect(dialog.querySelector('img')).toHaveAttribute(
      'src',
      '/stratbook/pictures/31'
    );

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('offers deleting pictures only while editing', async () => {
    const first = setup(false);
    expect(
      screen.queryByRole('button', { name: /^Delete picture/ })
    ).not.toBeInTheDocument();
    first.unmount();

    const { context } = setup(true);
    await userEvent.click(
      screen.getByRole('button', { name: 'Delete picture: Spawns' })
    );

    expect(context.removePicture).toHaveBeenCalledWith(7, 31);
  });
});
