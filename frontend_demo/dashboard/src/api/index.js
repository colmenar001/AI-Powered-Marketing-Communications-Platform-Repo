import client from './client';
import { mock } from './mock';

// Every call the dashboard makes lives here.
// VITE_USE_MOCK=true  -> sample data (mock.js)
// VITE_USE_MOCK=false -> the Spring Boot API (see README for the contract)
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';

const unwrap = (p) =>
  p.then((r) => r.data).catch((e) => {
    throw { status: e.response?.status, message: e.response?.data?.message || e.message };
  });

const live = {
  login: (email, password) => unwrap(client.post('/api/auth/login', { email, password })),
  verify2fa: (code, email, pendingToken) => unwrap(client.post('/api/auth/verify-2fa', { code, email, pendingToken })),
  listRequests: () => unwrap(client.get('/api/requests')),
  suggestions: () => unwrap(client.get('/api/suggestions')).catch(() => []),
  getRequest: (id) => unwrap(client.get(`/api/requests/${id}`)),
  createRequest: ({ answers, channels, template, headline, files, layoutId }) => {
    const data = new FormData(); // multipart upload, as Spring Boot expects
    data.append('meta', new Blob([JSON.stringify({ answers, channels, template, headline, layoutId })], { type: 'application/json' }));
    (files || []).forEach((f) => data.append('files', f));
    return unwrap(client.post('/api/requests', data));
  },
  discardRequest: (id) => unwrap(client.delete(`/api/requests/${id}`)),
  // The server (running on this computer) writes the image and caption straight into the Downloads folder.
  saveToDownloads: (id) => unwrap(client.post(`/api/requests/${id}/save-to-downloads`)),
  graphicPng: (id) => client.get(`/api/requests/${id}/graphic.png`, { responseType: 'blob' }).then((r) => r.data),
  generate: (id, facts) => unwrap(client.post(`/api/requests/${id}/generate`, { facts })),
  saveDraft: (id, article) => unwrap(client.put(`/api/requests/${id}/draft`, article)),
  submit: (id) => unwrap(client.post(`/api/requests/${id}/submit`)),
  approve: (id, _role, comment) => unwrap(client.post(`/api/requests/${id}/approve`, { comment })),
  sendBack: (id, comment) => unwrap(client.post(`/api/requests/${id}/send-back`, { comment })),
  publish: (id, date) => unwrap(client.post(`/api/requests/${id}/publish`, { date })),
  // Planned posts: a faculty member's own to-do items on the content calendar.
  listPlanned: () => unwrap(client.get('/api/planned')),
  addPlanned: (p) => unwrap(client.post('/api/planned', p)),
  updatePlanned: (id, p) => unwrap(client.put(`/api/planned/${id}`, p)),
  deletePlanned: (id) => unwrap(client.delete(`/api/planned/${id}`)),
  linkPlanned: (id, requestId) => unwrap(client.post(`/api/planned/${id}/link`, { requestId })),
  // Admin-maintained data: departments, graphic templates, knowledge base.
  listDepartments: () => unwrap(client.get('/api/departments')),
  addDepartment: (code, name) => unwrap(client.post('/api/departments', { code, name })),
  // Student clubs: the list is public; changing it is Admin-only.
  listClubs: () => unwrap(client.get('/api/public/clubs')),
  adminClubs: () => unwrap(client.get('/api/clubs')),
  addClub: (c) => unwrap(client.post('/api/clubs', c)),
  updateClub: (id, c) => unwrap(client.put(`/api/clubs/${id}`, c)),
  retireClub: (id) => unwrap(client.delete(`/api/clubs/${id}`)),
  reportSummary: () => unwrap(client.get('/api/reports/summary')),
  listTemplates: (all = false) => unwrap(client.get('/api/templates', { params: { all } })),
  addTemplate: (t) => unwrap(client.post('/api/templates', t)),
  updateTemplate: (id, t) => unwrap(client.put(`/api/templates/${id}`, t)),
  retireTemplate: (id) => unwrap(client.delete(`/api/templates/${id}`)),
  listKb: ({ q, audience } = {}) => unwrap(client.get('/api/kb', { params: { q: q || undefined, audience: audience || undefined } })),
  addKb: (e) => unwrap(client.post('/api/kb', e)),
  updateKb: (id, e) => unwrap(client.put(`/api/kb/${id}`, e)),
  deleteKb: (id) => unwrap(client.delete(`/api/kb/${id}`)),
  chat: (messages) => unwrap(client.post('/api/chat', { messages })).then((r) => r.reply),
  // Template system (FR-3): generated layouts, the graphic editor, and the Admin's layouts and brand kit.
  templateOptions: () => unwrap(client.get('/api/template-options')),
  suggestLayouts: (params) => unwrap(client.get('/api/layouts/suggest', { params })),
  getDesign: (id, reset = false) => unwrap(client.get(`/api/requests/${id}/design`, { params: { reset } })),
  designVariant: (id, photoCount, family) => unwrap(client.get(`/api/requests/${id}/design/variant`, { params: { photoCount, family: family || undefined } })),
  saveDesign: (id, document) => unwrap(client.put(`/api/requests/${id}/design`, document)),
  addDesignPhoto: (id, file) => { const d = new FormData(); d.append('file', file); return unwrap(client.post(`/api/requests/${id}/design/photos`, d)); },
  assetBlob: (id) => client.get(`/api/assets/${id}`, { responseType: 'blob' }).then((r) => r.data),
  listLayouts: (all = false) => unwrap(client.get('/api/layouts', { params: { all } })),
  addLayout: (b) => unwrap(client.post('/api/layouts', b)),
  updateLayout: (id, b) => unwrap(client.put(`/api/layouts/${id}`, b)),
  retireLayout: (id) => unwrap(client.delete(`/api/layouts/${id}`)),
  assignLayout: (id, rows) => unwrap(client.put(`/api/layouts/${id}/assignments`, rows)),
  getBrandKit: () => unwrap(client.get('/api/brand-kit')),
  saveBrandKit: (b) => unwrap(client.put('/api/brand-kit', b)),
  uploadLogo: (variant, file) => { const d = new FormData(); d.append('file', file); return unwrap(client.post('/api/brand-kit/logo', d, { params: { variant } })); },
  health: () => unwrap(client.get('/actuator/health')).then((h) => ({ api: h.status, database: h.components?.db?.status || 'UNKNOWN', claude: 'UNKNOWN', mode: 'live' })),
};

export const api = USE_MOCK ? mock : live;
