// components/AuthContext.tsx
'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { authGet } from '@/lib/glx-auth-client';

interface AuthContextType {
  user: any;
  role: string | null;
  loading: boolean;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  role: null,
  loading: true,
  refreshAuth: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAuth = async () => {
    setLoading(true);
    try {
      const result = await authGet('session');
      const p = result.status === 'ok' ? result.profile : null;
      setUser(p);
      setRole(p?.roles?.find((r: string) => r !== 'member') || p?.web_role || null);
    } catch {
      setUser(null); setRole(null);
    } finally { setLoading(false); }
  };
  useEffect(() => { void fetchAuth(); }, []);

  return (
    <AuthContext.Provider value={{ user, role, loading, refreshAuth: fetchAuth }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);