import { useState } from 'react';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { api } from '../api';
import { brand } from '../theme';
import { zipBytes } from '../lib-zip';

// Instagram wants one caption box: first line, the story, a blank line, then the hashtags.
export function instagramCaption(a) {
  return [a.summary, a.body].map((x) => (x || '').trim()).filter(Boolean).join('\n\n') + (a.cta?.trim() ? `\n\n${a.cta.trim()}` : '');
}

// The link is added to the page and freed a few seconds later: some browsers (Safari, Firefox) ignore a click on a detached link or a link freed at once.
const save = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

// Everything needed to post by hand: the finished image and the caption with hashtags, one click each.
export default function PostKit({ request }) {
  const [msg, setMsg] = useState(null);
  const caption = instagramCaption(request.article);
  const tags = (request.article.cta || '').split(/\s+/).filter((t) => t.startsWith('#')).length;
  const approved = ['Approved', 'Scheduled', 'Published'].includes(request.status);

  const copy = async () => {
    try { await navigator.clipboard.writeText(caption); setMsg({ s: 'success', t: 'Caption and hashtags copied. Paste them into Instagram.' }); }
    catch { setMsg({ s: 'error', t: 'Your browser blocked copying. Select the text above and copy it by hand.' }); }
  };
  // The server runs on this computer, so it can write straight into the Downloads folder whatever the browser settings are.
  const toFolder = async () => {
    try {
      const r = await api.saveToDownloads(request.requestId);
      setMsg({ s: 'success', t: `Saved to your Downloads folder:\n${r.image}\n${r.caption}` });
    } catch (e) { setMsg({ s: 'error', t: e.message || 'Could not save to the Downloads folder.' }); }
  };
  // One zip with the picture and the text, so a single tap saves everything.
  const all = async () => {
    try {
      const png = new Uint8Array(await (await api.graphicPng(request.requestId)).arrayBuffer());
      const zip = zipBytes([{ name: `instagram-post-${request.requestId}.png`, data: png }, { name: `instagram-caption-${request.requestId}.txt`, data: new TextEncoder().encode(caption) }]);
      save(new Blob([zip], { type: 'application/zip' }), `instagram-post-${request.requestId}.zip`);
      setMsg({ s: 'success', t: 'Downloaded instagram-post-' + request.requestId + '.zip (image + caption + hashtags). Check your Downloads folder.' });
    } catch (e) { setMsg({ s: 'error', t: e.message || 'Could not build the download.' }); }
  };
  // Phones: opens the share sheet, where "Save Image" puts the picture in Photos and the caption can go to Notes or Instagram.
  const share = async () => {
    try {
      const blob = await api.graphicPng(request.requestId);
      const file = new File([blob], `instagram-post-${request.requestId}.png`, { type: 'image/png' });
      await navigator.share({ files: [file], text: caption, title: 'Instagram post' });
    } catch (e) { if (e?.name !== 'AbortError') setMsg({ s: 'error', t: e.message || 'Sharing failed. Use Download all instead.' }); }
  };
  const canShare = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && typeof File !== 'undefined'
    && navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] });
  const image = async () => {
    try { save(await api.graphicPng(request.requestId), `instagram-post-${request.requestId}.png`); setMsg({ s: 'success', t: 'Image downloaded (1080 × 1080 px).' }); }
    catch (e) { setMsg({ s: 'error', t: e.message || 'Could not download the image.' }); }
  };

  return (
    <Box sx={{ mt: 2.5, p: 2, border: `1px solid ${brand.line}`, bgcolor: '#fff' }}>
      <Typography variant="overline" color="text.secondary">Ready to post on Instagram</Typography>
      {!approved && <Alert severity="info" sx={{ my: 1 }}>This post is not approved yet. Wait for the approver before you publish it.</Alert>}
      <Box component="pre" aria-label="Caption with hashtags" sx={{ m: 0, my: 1, p: 1.5, bgcolor: brand.maroonTint, fontFamily: 'inherit', fontSize: 14, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{caption}</Box>
      <Typography fontSize={12} color={caption.length > 2200 || tags > 30 ? 'error' : 'text.secondary'} sx={{ mb: 1.5 }}>
        {caption.length} / 2,200 characters · {tags} / 30 hashtags
      </Typography>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        <Button variant="contained" onClick={toFolder}>Save to my Downloads folder</Button>
        <Button variant="outlined" onClick={all}>Download all (image + caption)</Button>
        {canShare && <Button variant="contained" onClick={share}>Share / save to phone</Button>}
        <Button variant="outlined" onClick={copy}>Copy caption + hashtags</Button>
        <Button variant="outlined" onClick={image}>Download image</Button>
        <Button variant="outlined" onClick={() => { save(new Blob([caption], { type: 'text/plain' }), `instagram-caption-${request.requestId}.txt`); setMsg({ s: 'success', t: 'Caption downloaded.' }); }}>Download caption (.txt)</Button>
      </Stack>
      <Typography fontSize={12} color="text.secondary" sx={{ mt: 1.5 }}>
        In Instagram: tap + → Post → choose the image → paste the caption. Links in captions are not clickable, so put the link in your bio.
      </Typography>
      {msg && <Alert severity={msg.s} sx={{ mt: 1.5, whiteSpace: 'pre-line', wordBreak: 'break-all' }}>{msg.t}</Alert>}
    </Box>
  );
}
