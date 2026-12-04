import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api, refreshSession, setAccessToken, setOnAuthLost, getAccessToken, API_ORIGIN } from '../lib/api';
import { useToast } from './ToastContext';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [unread, setUnread] = useState(0);
  const [lastEvent, setLastEvent] = useState(null);
  const socketRef = useRef(null);
  const toast = useToast();

  const applySession = useCallback((data) => { setAccessToken(data.accessToken); setUser(data.user); }, []);

  useEffect(() => {
    setOnAuthLost(() => setUser(null));
    refreshSession().then((d) => setUser(d.user)).catch(() => {}).finally(() => setBooting(false));
  }, []);

  // Real-time channel: notifications, chat messages and live schedule updates.
  useEffect(() => {
    if (!user) { socketRef.current?.disconnect(); socketRef.current = null; return undefined; }
    api.get('/notifications', { params: { limit: 1 } }).then((r) => setUnread(r.data.unread)).catch(() => {});
    const s = io(API_ORIGIN || undefined, { auth: (cb) => cb({ token: getAccessToken() }), transports: ['websocket', 'polling'] });
    s.on('notification', (n) => { setUnread((u) => u + 1); setLastEvent({ type: 'notification', data: n, at: Date.now() }); toast.info(n.title, n.body); });
    s.on('message', (m) => setLastEvent({ type: 'message', data: m, at: Date.now() }));
    s.on('schedule:update', (d) => setLastEvent({ type: 'schedule', data: d, at: Date.now() }));
    s.on('connect_error', async () => { try { await refreshSession(); } catch { /* ignore */ } });
    socketRef.current = s;
    return () => s.disconnect();
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const login = useCallback(async (email, password) => { const r = await api.post('/auth/login', { email, password }); applySession(r.data); return r.data.user; }, [applySession]);
  const register = useCallback(async (payload) => { const r = await api.post('/auth/register', payload); applySession(r.data); return r.data.user; }, [applySession]);
  const acceptInvite = useCallback(async (payload) => { const r = await api.post('/auth/accept-invite', payload); applySession(r.data); return r.data.user; }, [applySession]);
  const logout = useCallback(async () => { try { await api.post('/auth/logout'); } finally { setAccessToken(null); setUser(null); } }, []);
  const reloadUser = useCallback(async () => { const r = await api.get('/auth/me'); setUser(r.data.user); return r.data.user; }, []);

  const value = useMemo(() => ({ user, booting, login, register, logout, acceptInvite, reloadUser, setUser, unread, setUnread, lastEvent }), [user, booting, login, register, logout, acceptInvite, reloadUser, unread, lastEvent]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
