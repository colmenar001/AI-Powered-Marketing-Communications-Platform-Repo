import { fireEvent, render, screen } from '@testing-library/react';
import PostKit, { instagramCaption } from '../components/PostKit';

const article = { summary: 'Smaller AI models for edge devices.', body: 'Dr. Jordan Ellis shares new work.', cta: '#GannonUniversity #CIS #AI #Research' };

describe('PostKit', () => {
  it('builds the caption: first line, story, blank line, hashtags', () => {
    expect(instagramCaption(article)).toBe('Smaller AI models for edge devices.\n\nDr. Jordan Ellis shares new work.\n\n#GannonUniversity #CIS #AI #Research');
  });

  it('shows only the copy caption and download image buttons and warns until the post is approved', () => {
    render(<PostKit request={{ requestId: 7, status: 'Needs review', article }} />);
    expect(screen.getAllByRole('button').map((x) => x.textContent)).toEqual(['Copy caption', 'Download image']);
    expect(screen.getByText(/not approved yet/i)).toBeInTheDocument();
    expect(screen.getByText(/4 \/ 30 hashtags/)).toBeInTheDocument();
  });

  it('copies the whole caption and says so', async () => {
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<PostKit request={{ requestId: 7, status: 'Approved', article }} />);
    fireEvent.click(screen.getByRole('button', { name: /copy caption/i }));
    expect(await screen.findByRole('button', { name: /copied/i })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(instagramCaption(article));
  });

  it('has no approval warning once approved', () => {
    render(<PostKit request={{ requestId: 7, status: 'Approved', article }} />);
    expect(screen.queryByText(/not approved yet/i)).not.toBeInTheDocument();
  });
});
