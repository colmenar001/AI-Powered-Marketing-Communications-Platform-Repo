import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

// Always use the sample data here, whatever VITE_USE_MOCK says in .env: the test must not need a running backend.
vi.mock('../api', async () => {
  const { mock } = await import('../api/mock');
  return { api: mock, USE_MOCK: true, API_URL: 'http://localhost:8080' };
});
import { ThemeProvider } from '@mui/material';
import theme from '../theme';
import TemplateEditor from '../components/template/TemplateEditor';
import { mock } from '../api/mock';

// The whole faculty flow in demo mode: a request made with a generated layout, the draft written,
// then the graphic edited, saved, and switched to a layout with another photo.
async function newRequest() {
  const answers = { type: 'Event or talk', audience: ['College students'], destination: 'Official pages', goal: 'Get registrations', tone: 'Inviting', media: 'Yes' };
  const [best] = await mock.suggestLayouts({ channel: 'instagram', contentType: answers.type, audience: 'College students', goal: answers.goal, photoCount: 1 });
  const photo = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'team.jpg', { type: 'image/jpeg' });
  const r = await mock.createRequest({ answers, channels: ['instagram'], headline: 'Hack the Lake returns', files: [photo], layoutId: best.layoutId, owner: 'faculty@gannon.edu' });
  return mock.generate(r.requestId, r.facts.map((f) => ({ ...f, confirmed: true })));
}

describe('graphic editor', () => {
  it('edits the headline, saves it, and switches to a two-photo layout', async () => {
    const r = await newRequest();
    expect(r.layoutId).toBeTruthy();
    render(<ThemeProvider theme={theme}><TemplateEditor request={r} /></ThemeProvider>);
    expect(await screen.findByText('Edit the graphic')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Instagram post graphic/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'The headline' }));
    const box = await screen.findByLabelText('Text');
    fireEvent.change(box, { target: { value: 'Hack the Lake is back' } });
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save graphic' }));
    expect(await screen.findByText(/Saved and checked|Saved\. Fix/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument());
    const saved = await mock.getDesign(r.requestId);
    expect(saved.document.elements.find((e) => e.id === 'headline')).toMatchObject({ text: 'Hack the Lake is back', edited: true });

    fireEvent.click(screen.getByRole('button', { name: '2 photos' }));
    expect(await screen.findByText(/Switched layout/)).toBeInTheDocument();
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    // The second photo spot is empty, so the live checks block until a photo is picked.
    expect(screen.getByText(/Photo 2 is empty/)).toBeInTheDocument();
  }, 20000);   // the mock waits like the real AI calls

  it('refuses edits once the post has been submitted', async () => {
    let r = await newRequest();
    // The sample draft has one wrong sentence on purpose (the demo's Fix button); fix it the way the page does, then submit.
    for (const bad of r.sentences.filter((x) => x.status === 'contradicted' && x.fix)) {
      r = await mock.saveDraft(r.requestId, { ...r.article, body: r.article.body.replace(bad.text, bad.text.replace(bad.fix.from, bad.fix.to.trim())) });
    }
    expect((await mock.submit(r.requestId)).status).toBe('In review');
    await expect(mock.saveDesign(r.requestId, (await mock.getDesign(r.requestId)).document)).rejects.toMatchObject({ status: 409 });
  }, 20000);
});
