import { toEvents } from '../pages/Calendar';

describe('calendar events', () => {
  it('lists only requests that have a planned date', () => {
    const events = toEvents([
      { requestId: 1, title: 'A', publishOn: '2026-12-10', status: 'Scheduled' },
      { requestId: 2, title: 'B', publishOn: null, status: 'Draft' },
    ]);
    expect(events).toHaveLength(1);
    expect(events[0].start).toBe('2026-12-10');
  });

  it('warns when two posts fall on the same day', () => {
    const events = toEvents([
      { requestId: 1, title: 'A', publishOn: '2026-12-10', status: 'Scheduled' },
      { requestId: 2, title: 'B', publishOn: '2026-12-10', status: 'Scheduled' },
    ]);
    expect(events.every((e) => e.title.startsWith('⚠'))).toBe(true);
  });
});
