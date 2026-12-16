import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NoteCard } from './NoteCard';

describe('NoteCard', () => {
  it('shows plain text under a Note label', () => {
    render(<NoteCard text="Bad spawns: open windows" side="T" />);

    expect(screen.getByText('Note')).toBeInTheDocument();
    expect(screen.getByText('Bad spawns: open windows')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('turns links into anchors that open in a new tab, labelled by host', () => {
    render(
      <NoteCard
        text="Watch https://www.youtube.com/watch?v=abc, then talk"
        side="T"
      />
    );

    const link = screen.getByRole('link', { name: /youtube\.com/ });
    expect(link).toHaveAttribute('href', 'https://www.youtube.com/watch?v=abc');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    // the comma belongs to the sentence, not to the URL
    expect(screen.getByText(/, then talk/)).toBeInTheDocument();
  });

  it('renders every link of a note', () => {
    render(
      <NoteCard text="https://a.example/x and https://b.example/y" side="CT" />
    );

    expect(
      screen.getAllByRole('link').map(a => a.getAttribute('href'))
    ).toEqual(['https://a.example/x', 'https://b.example/y']);
  });

  it('drops the label and clamps the text on compact cards', () => {
    render(<NoteCard text="Bad spawns: open windows" side="T" compact />);

    expect(screen.queryByText('Note')).not.toBeInTheDocument();
    const text = screen.getByText('Bad spawns: open windows');
    // the full note stays reachable as a tooltip
    expect(text.closest('p')).toHaveAttribute(
      'title',
      'Bad spawns: open windows'
    );
  });
});
