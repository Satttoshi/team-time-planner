import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PictureLightbox } from './PictureLightbox';

const pictures = [
  { id: 1, title: 'Spawns' },
  { id: 2, title: '' },
  { id: 3, title: 'Smoke' },
];

function setup(index: number | null, list = pictures) {
  const onIndexChange = vi.fn();
  render(
    <PictureLightbox
      pictures={list}
      index={index}
      onIndexChange={onIndexChange}
    />
  );
  return onIndexChange;
}

describe('PictureLightbox', () => {
  it('shows nothing while closed', () => {
    setup(null);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the picture with its title and place in the set', () => {
    setup(0);

    expect(screen.getByRole('dialog', { name: 'Spawns' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Spawns' })).toHaveAttribute(
      'src',
      '/stratbook/pictures/1'
    );
    expect(
      screen.getByText('1 of 3 · Click anywhere to close')
    ).toBeInTheDocument();
  });

  it('names an untitled picture "Picture"', () => {
    setup(1);

    expect(screen.getByRole('dialog', { name: 'Picture' })).toBeInTheDocument();
  });

  it('steps with the buttons and wraps around at both ends', async () => {
    const user = userEvent.setup();
    const onIndexChange = setup(2);

    await user.click(screen.getByRole('button', { name: 'Next picture' }));
    expect(onIndexChange).toHaveBeenLastCalledWith(0);

    await user.click(screen.getByRole('button', { name: 'Previous picture' }));
    expect(onIndexChange).toHaveBeenLastCalledWith(1);
    // stepping must not count as the "click anywhere" that closes
    expect(onIndexChange).not.toHaveBeenCalledWith(null);
  });

  it('steps with the arrow keys', () => {
    const onIndexChange = setup(0);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
    expect(onIndexChange).toHaveBeenLastCalledWith(1);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowLeft' });
    expect(onIndexChange).toHaveBeenLastCalledWith(2);
  });

  it('has nothing to step through for a single picture', () => {
    const onIndexChange = setup(0, [pictures[0]]);

    expect(
      screen.queryByRole('button', { name: 'Next picture' })
    ).not.toBeInTheDocument();
    expect(screen.getByText('Click anywhere to close')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
    expect(onIndexChange).not.toHaveBeenCalled();
  });

  it('closes on a click anywhere and on Escape', async () => {
    const user = userEvent.setup();
    const onIndexChange = setup(0);

    await user.click(screen.getByRole('img', { name: 'Spawns' }));
    expect(onIndexChange).toHaveBeenLastCalledWith(null);

    onIndexChange.mockClear();
    await user.keyboard('{Escape}');
    expect(onIndexChange).toHaveBeenCalledWith(null);
  });
});
