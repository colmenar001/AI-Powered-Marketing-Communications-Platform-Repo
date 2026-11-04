import { createContext, useContext, useState } from 'react';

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
    try { sessionStorage.clear(); } catch {}
    setUser(null);
  };
  return <AuthContext.Provider value={{ user, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
