import { useEffect, useState } from 'react';
import { Box } from '@mui/material';
import { api } from '../api';
import TemplateCanvas from './TemplateCanvas';

// The real PNG the server draws (with the contributor's uploaded photo). While it loads, or when the server
// is not running (demo mode), it falls back to the on-screen template drawing.
export default function ServerGraphic({ request, maxWidth, version }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let off = false, made = null;
    setUrl(null);
    api.graphicPng(request.requestId).then((blob) => { if (!off) { made = URL.createObjectURL(blob); setUrl(made); } }).catch(() => {});
    return () => { off = true; if (made) URL.revokeObjectURL(made); };
  }, [request.requestId, version]);
  const square = request.templateSpec ? request.templateSpec.width <= request.templateSpec.height * 1.3 : false;
  const limit = maxWidth ?? (square ? 460 : undefined);   // square images would otherwise be as tall as the page is wide
  if (!url) return <TemplateCanvas template={request.templateSpec} name={request.templateName} maxWidth={limit} headline={request.graphicHeadline || request.article?.headline} photo />;
  return <Box component="img" src={url} alt={request.article?.altText || 'Post graphic'} sx={{ display: 'block', width: '100%', maxWidth: limit, mx: square ? 'auto' : 0, borderRadius: '3px' }} />;
}
