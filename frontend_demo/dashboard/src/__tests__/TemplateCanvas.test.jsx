import { render, screen } from '@testing-library/react';
import TemplateCanvas, { LAYOUTS, defaultLayout, withDefaults } from '../components/TemplateCanvas';

const base = { name: 'Any Template', width: 1200, height: 630, layout: 'photo-right', bgColor: '#112233', accentColor: '#FFCC00', textColor: '#FFFFFF', footerText: 'My own footer', photoShape: 'circle' };

describe('TemplateCanvas (templates are data)', () => {
  it('shows the name, the headline and the footer text that the template gives', () => {
    render(<TemplateCanvas template={base} headline="Student wins award" photo />);
    expect(screen.getByText('Any Template')).toBeInTheDocument();
    expect(screen.getByText('Student wins award')).toBeInTheDocument();
    expect(screen.getByText('My own footer')).toBeInTheDocument();
  });

  it('uses the colors and the size of the template, not built-in ones', () => {
    render(<TemplateCanvas template={base} headline="Hi" photo />);
    const box = screen.getByTestId('template-canvas');
    expect(box).toHaveStyle({ backgroundColor: '#112233' });
    expect(box).toHaveAttribute('data-size', '1200x630');
  });

  it('draws every layout the Admin can pick', () => {
    for (const { v } of LAYOUTS) {
      const { unmount } = render(<TemplateCanvas template={{ ...base, layout: v }} headline="Hello" photo />);
      expect(screen.getByTestId('template-canvas')).toHaveAttribute('data-layout', v);
      expect(screen.getByText('Hello')).toBeInTheDocument();
      unmount();
    }
  });

  it('shows a photo placeholder when there is no photo, but never for a text-only template', () => {
    const { unmount } = render(<TemplateCanvas template={base} headline="Hello" />);
    expect(screen.getByText(/Photo/)).toBeInTheDocument();
    unmount();
    render(<TemplateCanvas template={{ ...base, layout: 'text-only' }} headline="Hello" />);
    expect(screen.queryByText(/Photo/)).not.toBeInTheDocument();
  });

  it('falls back to sensible defaults when a template has no design values', () => {
    const d = withDefaults({ width: 1080, height: 1080 });
    expect(d.layout).toBe('photo-top');
    expect(d.bgColor).toBe('#97002E');
    expect(withDefaults({ width: 1200, height: 630 }).layout).toBe('photo-right');
    expect(withDefaults({ width: 1200, height: 630, layout: 'diagonal' }).layout).toBe('photo-right');
    expect(defaultLayout(1080, 1350)).toBe('photo-top');
    render(<TemplateCanvas template={{ name: 'Bare', width: 1080, height: 1080 }} headline="Hi" photo />);
    expect(screen.getByTestId('template-canvas')).toHaveAttribute('data-layout', 'photo-top');
  });
});
