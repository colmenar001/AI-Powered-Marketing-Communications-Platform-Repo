import { createContext, useContext, useState } from 'react';
import client from './api/client';
import { USE_MOCK } from './api';

const AuthContext = createContext(null);

const read = () => {
  try { return JSON.parse(sessionStorage.getItem('user')) || null; } catch { return null; }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(read);
  const signIn = (token, u) => {
    try { sessionStorage.setItem('token', token); sessionStorage.setItem('user', JSON.stringify(u)); } catch {}
    setUser(u);
  };
  const signOut = () => {
    // Ask the server to end the session too, so the token stops working. Skipped in offline mock mode.
    // The token is read now, because the storage is cleared on the next line.
    let token = null;
    try { token = sessionStorage.getItem('token'); } catch {}
    if (!USE_MOCK && token) client.post('/api/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    try { sessionStorage.clear(); } catch {}
    setUser(null);
  };
  return <AuthContext.Provider value={{ user, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
