import { useEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { api } from '../api';
import TemplateCanvas from './TemplateCanvas';
import TemplateRenderer from './template/TemplateRenderer';
import useAssetUrls, { assetIdsOf } from './template/useAssetUrls';

// A request made with the template system, drawn in the browser from its saved design (demo mode has no server PNG).
function DesignPreview({ request, maxWidth }) {
  const [doc, setDoc] = useState(null);
  const ref = useRef(null);
  const [w, setW] = useState(460);
  useEffect(() => { api.getDesign(request.requestId).then((v) => setDoc(v.document)).catch(() => {}); }, [request.requestId, request.version]);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.min(e.contentRect.width, typeof maxWidth === 'number' ? maxWidth : 9999))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [maxWidth]);
  const urls = useAssetUrls(assetIdsOf(doc));
  return <Box ref={ref} sx={{ width: '100%', maxWidth }}>{doc && <TemplateRenderer doc={doc} width={w} photoSrc={(id) => urls[id]} label={request.article?.altText || 'Post graphic'} />}</Box>;
}

// The real PNG the server draws (with the contributor's uploaded photos). While it loads, or when the server
// is not running (demo mode), it falls back to drawing the design (or the older template) in the browser.
export default function ServerGraphic({ request, maxWidth, version }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let off = false, made = null;
    setUrl(null);
    api.graphicPng(request.requestId).then((blob) => { if (!off) { made = URL.createObjectURL(blob); setUrl(made); } }).catch(() => {});
    return () => { off = true; if (made) URL.revokeObjectURL(made); };
  }, [request.requestId, version]);
  const square = request.channel === 'instagram' || (request.templateSpec ? request.templateSpec.width <= request.templateSpec.height * 1.3 : false);
  const limit = maxWidth ?? (square ? 460 : undefined);   // square images would otherwise be as tall as the page is wide
  if (!url && request.layoutId) return <DesignPreview request={request} maxWidth={limit} />;
  if (!url) return <TemplateCanvas template={request.templateSpec} name={request.templateName} maxWidth={limit} headline={request.graphicHeadline || request.article?.headline} photo />;
  return <Box component="img" src={url} alt={request.article?.altText || 'Post graphic'} sx={{ display: 'block', width: '100%', maxWidth: limit, mx: square ? 'auto' : 0, borderRadius: '3px' }} />;
}
