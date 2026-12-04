import { render, screen } from '@testing-library/react';
import PostKit, { instagramCaption } from '../components/PostKit';

const article = { summary: 'Smaller AI models for edge devices.', body: 'Dr. Jordan Ellis shares new work.', cta: '#GannonUniversity #CIS #AI #Research' };

describe('PostKit', () => {
  it('builds the caption: first line, story, blank line, hashtags', () => {
    expect(instagramCaption(article)).toBe('Smaller AI models for edge devices.\n\nDr. Jordan Ellis shares new work.\n\n#GannonUniversity #CIS #AI #Research');
  });

  it('shows the copy and download buttons and warns until the post is approved', () => {
    render(<PostKit request={{ requestId: 7, status: 'Needs review', article }} />);
    expect(screen.getByRole('button', { name: /copy caption \+ hashtags/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download image/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download all/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save to my downloads folder/i })).toBeInTheDocument();
    expect(screen.getByText(/not approved yet/i)).toBeInTheDocument();
    expect(screen.getByText(/4 \/ 30 hashtags/)).toBeInTheDocument();
  });

  it('has no approval warning once approved', () => {
    render(<PostKit request={{ requestId: 7, status: 'Approved', article }} />);
    expect(screen.queryByText(/not approved yet/i)).not.toBeInTheDocument();
  });
});
