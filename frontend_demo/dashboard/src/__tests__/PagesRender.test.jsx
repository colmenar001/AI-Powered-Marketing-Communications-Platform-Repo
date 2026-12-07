import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';

// Opens every page the way a person would. This catches the kind of mistake the build cannot see,
// such as a variable used before it is declared, which shows a blank page.
vi.mock('../api', async () => {
  const { mock } = await import('../api/mock');
  return { api: mock, USE_MOCK: true, API_URL: 'http://localhost:8080' };
});

import { AuthProvider } from '../auth';
import Admin from '../pages/Admin';
import Approvals from '../pages/Approvals';
import Calendar from '../pages/Calendar';
import ChatWidget from '../components/ChatWidget';
import Home from '../pages/Home';
import KnowledgeBase from '../pages/KnowledgeBase';
import NewRequest from '../pages/NewRequest';
import Reports from '../pages/Reports';
import Request from '../pages/Request';
import TechStack from '../pages/TechStack';

const users = {
  FACULTY: { email: 'faculty@gannon.edu', role: 'FACULTY', name: 'Dr. Jordan Ellis' },
  APPROVER: { email: 'approver@gannon.edu', role: 'APPROVER', name: 'Department Approver' },
  ADMIN: { email: 'admin@gannon.edu', role: 'ADMIN', name: 'Studio Admin' },
};

function open(element, role = 'FACULTY', path = '/x', route = '/x') {
  sessionStorage.setItem('user', JSON.stringify(users[role]));
  sessionStorage.setItem('token', 'demo-token');
  return render(<AuthProvider><MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={element} /></Routes></MemoryRouter></AuthProvider>);
}

describe('every page opens without crashing', () => {
  afterEach(() => sessionStorage.clear());

  it('New request: channels, then the layout step with three generated layouts', async () => {
    open(<NewRequest />);
    expect(await screen.findByText(/Share This/i)).toBeInTheDocument();
    expect(screen.getByText('Instagram')).toBeInTheDocument();
    const next = () => fireEvent.click(screen.getByRole('button', { name: /^continue/i }));
    next(); next();   // channels -> questions -> layout
    expect(await screen.findByText(/Pick a layout/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add a photo/i })).toBeInTheDocument();
    // Industry and alumni use the faculty style, which ranks the Editorial family first.
    expect(await screen.findByText('Best match')).toBeInTheDocument();
    expect((await screen.findAllByText('Editorial')).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('img', { name: /layout preview/i }).length).toBeGreaterThanOrEqual(3);
  });
  it('New request: Instagram layouts are square and audience changes the first suggestion', async () => {
    open(<NewRequest />);
    fireEvent.click(await screen.findByText('Instagram'));
    fireEvent.click(screen.getByRole('button', { name: /^continue/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Industry and alumni/i }));   // remove the default
    fireEvent.click(screen.getByRole('button', { name: /High school students/i }));
    fireEvent.click(screen.getByRole('button', { name: /^continue/i }));
    expect(await screen.findByText(/1080 × 1080 px/)).toBeInTheDocument();
    // High school students see the Crimson type-led family first.
    const first = (await screen.findAllByRole('button', { pressed: true })).find((b) => /Crimson type-led/.test(b.textContent));
    expect(first).toBeTruthy();
  });
  it('Home', async () => { open(<Home />); expect(await screen.findByText(/Efficient Model Compression/i)).toBeInTheDocument(); });
  it('A request page', async () => {
    const { mock } = await import('../api/mock');
    const first = (await mock.listRequests())[0];
    open(<Request />, 'FACULTY', `/requests/${first.requestId}`, '/requests/:id');
    expect(await screen.findByText(new RegExp(`Request #${first.requestId}`, 'i'))).toBeInTheDocument();
  });
  it('Approvals', async () => { open(<Approvals />, 'APPROVER'); expect(await screen.findByText(/Review/i)).toBeInTheDocument(); });
  it('Admin layouts and older templates', async () => {
    open(<Admin />, 'ADMIN');
    expect(await screen.findByRole('tab', { name: /Instagram \(12\)/ })).toBeInTheDocument();
    expect((await screen.findAllByText('Full-bleed photo')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: 'Older templates' }));
    expect(await screen.findByText(/Add a template/i)).toBeInTheDocument();
    expect((await screen.findAllByText('Research Spotlight')).length).toBeGreaterThan(0);
  });
  it('Admin brand kit: contrast pairs are checked live', async () => {
    open(<Admin />, 'ADMIN');
    fireEvent.click(await screen.findByRole('tab', { name: 'Brand kit' }));
    expect(await screen.findByText('White text on primary')).toBeInTheDocument();
    expect(screen.queryAllByText('Fail')).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Accent (gold)'), { target: { value: '#FFFFFF' } });
    fireEvent.change(screen.getByLabelText('Text on primary'), { target: { value: '#B0B0B0' } });
    expect(screen.getAllByText('Fail').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Save brand kit' })).toBeDisabled();
  });
  it('Calendar: every channel together, and planning a post', async () => {
    open(<Calendar />);
    expect(await screen.findByText('Coming up', { selector: 'p' })).toBeInTheDocument();
    expect((await screen.findAllByText(/Fall hackathon recap/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Meet our new robotics lab/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Same-day|All channels/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Plan a post' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Spring Open House post' } });
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2027-03-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findAllByText('Spring Open House post')).length).toBeGreaterThan(0);
  });
  it('Advisor chatbot opens', async () => { Element.prototype.scrollIntoView = () => {}; open(<ChatWidget />); fireEvent.click(screen.getByLabelText('Open advisor chat')); expect(await screen.findAllByText(/advisor/i)).not.toHaveLength(0); });
  it('Knowledge base', async () => { open(<KnowledgeBase />); expect(await screen.findAllByText(/knowledge/i)).not.toHaveLength(0); });
  it('How it works', async () => { open(<TechStack />); expect(await screen.findAllByText(/Claude/i)).not.toHaveLength(0); });

  it('Admin: the Clubs tab lists clubs and adds a new one', async () => {
    open(<Admin />, 'ADMIN');
    fireEvent.click(await screen.findByRole('tab', { name: 'Clubs' }));
    expect(await screen.findByText('Association For Computing Machinery')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Club name'), { target: { value: 'Chess Club' } });
    fireEvent.change(screen.getByLabelText('What the club does'), { target: { value: 'Weekly games.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add club' }));
    expect(await screen.findByText('Chess Club')).toBeInTheDocument();
  });

  it('New request: offers the clubs in a picker', async () => {
    open(<NewRequest />);
    fireEvent.click(await screen.findByText(/Share This/i));
    fireEvent.click(await screen.findByRole('button', { name: /^continue/i }));
    expect(await screen.findByText(/is this for a student club/i)).toBeInTheDocument();
  });

  it('Reports: totals, status and channel numbers add up', async () => {
    open(<Reports />, 'APPROVER');
    expect(await screen.findByText('Posts by status')).toBeInTheDocument();
    expect(screen.getByText('Posts by channel')).toBeInTheDocument();
    const total = Number(screen.getByTestId('tile-All posts').textContent);
    expect(total).toBeGreaterThan(0);
    const { mock } = await import('../api/mock');
    const r = await mock.reportSummary();
    expect(r.byStatus.reduce((n, x) => n + x.count, 0)).toBe(r.total);
    expect(r.byChannel.reduce((n, x) => n + x.count, 0)).toBe(r.total);
  });
});
