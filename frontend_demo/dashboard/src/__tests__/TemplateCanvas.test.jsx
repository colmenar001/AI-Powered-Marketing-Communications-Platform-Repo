import { render, screen } from '@testing-library/react';
import TemplateCanvas from '../components/TemplateCanvas';

describe('TemplateCanvas', () => {
  it('shows the template name, the headline and the locked footer bar', () => {
    render(<TemplateCanvas name="Achievement" headline="Student wins award" photo />);
    expect(screen.getByText('Achievement')).toBeInTheDocument();
    expect(screen.getByText('Student wins award')).toBeInTheDocument();
    expect(screen.getByText(/Gannon University · Computer and Information Science/)).toBeInTheDocument();
  });

  it('shows a photo placeholder when no photo is given', () => {
    render(<TemplateCanvas name="Quote Card" headline="Hello" />);
    expect(screen.getByText(/Photo/)).toBeInTheDocument();
  });
});
