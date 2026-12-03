import { render, screen } from '@testing-library/react';
import { MemoryRouter, Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom';

// Guards the router upgrade: the same pieces App.jsx and Layout.jsx use (nested layout, NavLink, redirect, wildcard).
function Shell() { return (<><NavLink to="/calendar">Calendar</NavLink><Outlet /></>); }
const app = (path) => (
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Navigate to="/requests" replace />} />
        <Route path="/requests" element={<p>Requests page</p>} />
        <Route path="/calendar" element={<p>Calendar page</p>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </MemoryRouter>
);

describe('routing', () => {
  it('redirects the index route and renders the nested layout', () => {
    render(app('/'));
    expect(screen.getByText('Requests page')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Calendar' })).toHaveAttribute('href', '/calendar');
  });

  it('sends unknown addresses back home', () => {
    render(app('/nope'));
    expect(screen.getByText('Requests page')).toBeInTheDocument();
  });
});
