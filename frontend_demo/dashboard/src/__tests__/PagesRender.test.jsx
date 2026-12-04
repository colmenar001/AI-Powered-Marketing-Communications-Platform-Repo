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
import Advisor from '../pages/Advisor';
import Approvals from '../pages/Approvals';
import Calendar from '../pages/Calendar';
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

  it('New request: channels, then the template step once the templates have loaded', async () => {
    open(<NewRequest />);
    expect(await screen.findByText(/Share This/i)).toBeInTheDocument();
    expect(screen.getByText('Instagram')).toBeInTheDocument();
    const next = () => fireEvent.click(screen.getByRole('button', { name: /^continue/i }));
    next(); next();   // channels -> questions -> template
    expect(await screen.findByText(/Upload photo/i)).toBeInTheDocument();
    // The picker lists the templates the server returned for the chosen channel (Website by default).
    expect((await screen.findAllByText('Research Spotlight')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Instagram Spotlight')).not.toBeInTheDocument();
  });
  it('New request: choosing Instagram switches to the Instagram templates', async () => {
    open(<NewRequest />);
    fireEvent.click(await screen.findByText('Instagram'));
    const next = () => fireEvent.click(screen.getByRole('button', { name: /^continue/i }));
    next(); next();
    expect((await screen.findAllByText('Instagram Spotlight')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Research Spotlight')).not.toBeInTheDocument();
  });
  it('Home', async () => { open(<Home />); expect(await screen.findByText(/Efficient Model Compression/i)).toBeInTheDocument(); });
  it('A request page', async () => {
    const { mock } = await import('../api/mock');
    const first = (await mock.listRequests())[0];
    open(<Request />, 'FACULTY', `/requests/${first.requestId}`, '/requests/:id');
    expect(await screen.findByText(new RegExp(`Request #${first.requestId}`, 'i'))).toBeInTheDocument();
  });
  it('Approvals', async () => { open(<Approvals />, 'APPROVER'); expect(await screen.findByText(/Review/i)).toBeInTheDocument(); });
  it('Admin templates', async () => { open(<Admin />, 'ADMIN'); expect(await screen.findByText(/Add a template/i)).toBeInTheDocument(); expect((await screen.findAllByText('Research Spotlight')).length).toBeGreaterThan(0); });
  it('Calendar: summary, the Coming up list with sample posts, and the channel filter', async () => {
    open(<Calendar />);
    expect(await screen.findByText('Coming up', { selector: 'p' })).toBeInTheDocument();
    expect((await screen.findAllByText('Fall hackathon recap')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Meet our new robotics lab').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Instagram' }));
    expect(screen.queryAllByText('Fall hackathon recap')).toHaveLength(0);   // a Website post disappears
    expect(screen.getAllByText('Meet our new robotics lab').length).toBeGreaterThan(0);
  });
  it('Advisor', async () => { open(<Advisor />); expect(await screen.findAllByText(/advisor/i)).not.toHaveLength(0); });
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
