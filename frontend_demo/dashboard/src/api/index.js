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
  createRequest: ({ answers, channels, template, headline, files }) => {
    const data = new FormData(); // multipart upload, as Spring Boot expects
    data.append('meta', new Blob([JSON.stringify({ answers, channels, template, headline })], { type: 'application/json' }));
    (files || []).forEach((f) => data.append('files', f));
    return unwrap(client.post('/api/requests', data));
  },
  generate: (id, facts) => unwrap(client.post(`/api/requests/${id}/generate`, { facts })),
  saveDraft: (id, article) => unwrap(client.put(`/api/requests/${id}/draft`, article)),
  submit: (id) => unwrap(client.post(`/api/requests/${id}/submit`)),
  approve: (id, _role, comment) => unwrap(client.post(`/api/requests/${id}/approve`, { comment })),
  sendBack: (id, comment) => unwrap(client.post(`/api/requests/${id}/send-back`, { comment })),
  publish: (id, date) => unwrap(client.post(`/api/requests/${id}/publish`, { date })),
  health: () => unwrap(client.get('/actuator/health')).then((h) => ({ api: h.status, database: h.components?.db?.status || 'UNKNOWN', claude: 'UNKNOWN', mode: 'live' })),
};

export const api = USE_MOCK ? mock : live;
