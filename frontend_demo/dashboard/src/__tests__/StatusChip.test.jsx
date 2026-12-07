import { render, screen } from '@testing-library/react';
import StatusChip from '../components/StatusChip';

describe('StatusChip', () => {
  it('shows a plain-language word for a status, never color alone', () => {
    render(<StatusChip status="In review" />);
    expect(screen.getByText('With the Approver')).toBeInTheDocument();
  });

  it('shows unknown statuses as they are', () => {
    render(<StatusChip status="Published" />);
    expect(screen.getByText('Published')).toBeInTheDocument();
  });
});
