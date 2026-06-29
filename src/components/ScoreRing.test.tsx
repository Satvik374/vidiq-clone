import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ScoreRing } from './ScoreRing';

describe('ScoreRing', () => {
  it('renders the score and an optional delta', () => {
    render(<ScoreRing score={82} delta={18} />);
    expect(screen.getByText('82')).toBeTruthy();
    expect(screen.getByText('+18')).toBeTruthy();
  });
});
