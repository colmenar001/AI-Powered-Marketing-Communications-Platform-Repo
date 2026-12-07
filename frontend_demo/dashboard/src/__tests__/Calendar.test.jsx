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

  it('keeps channel as the color and status as the style', () => {
    const [post, idea] = toEvents(
      [{ requestId: 1, title: 'A', publishOn: '2026-12-10', status: 'Published', channel: 'instagram' }],
      [{ id: 7, title: 'Open House', date: '2026-12-10', channel: 'instagram', requestId: null }],
    );
    expect(post.title).toBe('✓ A');
    expect(post.backgroundColor).toBe(idea.borderColor);
    expect(idea.extendedProps.kind).toBe('idea');
  });

  it('drops a planned item once its post has a publish date', () => {
    const plan = { id: 7, title: 'Open House', date: '2026-12-10', channel: 'website', requestId: 1 };
    expect(toEvents([{ requestId: 1, title: 'A', publishOn: null, status: 'Draft' }], [plan])).toHaveLength(1);
    expect(toEvents([{ requestId: 1, title: 'A', publishOn: '2026-12-11', status: 'Scheduled' }], [plan])).toHaveLength(1);
  });

});
