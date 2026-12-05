import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';

// Photos and logos need the sign-in token, so a plain <img src="/api/assets/1"> would get 401.
// This loads each asset once as a blob and hands back object URLs, revoking them when the component goes away.
export default function useAssetUrls(ids) {
  const [urls, setUrls] = useState({});
  const made = useRef({});
  const key = [...new Set((ids || []).filter((x) => x != null).map(Number))].sort((a, b) => a - b).join(',');
  useEffect(() => {
    // No "cancelled" flag on purpose: under React StrictMode the effect runs twice, and a discarded first load
    // would leave the id marked as loading forever.
    for (const id of key ? key.split(',').map(Number) : []) {
      if (made.current[id]) continue;
      made.current[id] = 'loading';
      api.assetBlob(id).then((blob) => {
        const u = URL.createObjectURL(blob);
        made.current[id] = u;
        setUrls((m) => ({ ...m, [id]: u }));
      }).catch(() => { delete made.current[id]; });
    }
  }, [key]);
  useEffect(() => () => { Object.values(made.current).forEach((u) => typeof u === 'string' && u.startsWith('blob:') && URL.revokeObjectURL(u)); }, []);
  return urls;
}

/** Every asset a design needs: its photos and an uploaded logo, if the brand kit has one. */
export const assetIdsOf = (doc, extra = []) => [
  ...(doc?.elements || []).filter((e) => e.type === 'image' && e.image?.assetId != null).map((e) => e.image.assetId),
  ...Object.values(doc?.tokens?.logos || {}).filter((r) => String(r).startsWith('asset:')).map((r) => Number(String(r).slice(6))),
  ...extra,
];
