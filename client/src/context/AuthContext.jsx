import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api, refreshSession, setAccessToken, setOnAuthLost, getAccessToken, API_ORIGIN } from '../lib/api';
import { STATIC_DEMO, DEMO_EMAILS, getGuestRole, setGuestRole, loadGuestUser } from '../lib/guest';
import { useToast } from './ToastContext';

const AuthCtx = createContext(null);
const NO_BACKEND = 'This GitHub Pages demo has no backend. Use “Explore as guest” (or a demo account) to look around.';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [unread, setUnread] = useState(0);
  const [lastEvent, setLastEvent] = useState(null);
  const [guestRole, setGuestRoleState] = useState(getGuestRole());
  const socketRef = useRef(null);
  const toast = useToast();

  const applySession = useCallback((data) => { setAccessToken(data.accessToken); setUser(data.user); }, []);

  useEffect(() => {
    setOnAuthLost(() => setUser(null));
    const role = getGuestRole();
    const boot = role ? loadGuestUser(role).then(setUser).catch(() => setGuestRole(null))
      : STATIC_DEMO ? Promise.resolve()
        : refreshSession().then((d) => setUser(d.user)).catch(() => {});
    boot.finally(() => setBooting(false));
  }, []);

  // Real-time channel: notifications, chat messages and live schedule updates (not in guest mode).
  useEffect(() => {
    if (!user) { socketRef.current?.disconnect(); socketRef.current = null; return undefined; }
    api.get('/notifications', { params: { limit: 1 } }).then((r) => setUnread(r.data.unread)).catch(() => {});
    if (guestRole || STATIC_DEMO) return undefined;
    const s = io(API_ORIGIN || undefined, { auth: (cb) => cb({ token: getAccessToken() }), transports: ['websocket', 'polling'] });
    s.on('notification', (n) => { setUnread((u) => u + 1); setLastEvent({ type: 'notification', data: n, at: Date.now() }); toast.info(n.title, n.body); });
    s.on('message', (m) => setLastEvent({ type: 'message', data: m, at: Date.now() }));
    s.on('schedule:update', (d) => setLastEvent({ type: 'schedule', data: d, at: Date.now() }));
    s.on('connect_error', async () => { try { await refreshSession(); } catch { /* ignore */ } });
    socketRef.current = s;
    return () => s.disconnect();
  }, [user?.id, guestRole]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Explore a role with read-only demo data – no account or backend needed. */
  const enterGuest = useCallback(async (role) => {
    setAccessToken(null);
    setGuestRole(role);
    setGuestRoleState(role);
    const u = await loadGuestUser(role);
    setUser(u);
    return u;
  }, []);

  const login = useCallback(async (email, password) => {
    if (STATIC_DEMO) {
      const role = DEMO_EMAILS[email.trim().toLowerCase()];
      if (role && password === 'Demo@1234') return enterGuest(role);
      throw new Error(NO_BACKEND);
    }
    setGuestRole(null); setGuestRoleState(null);
    const r = await api.post('/auth/login', { email, password }); applySession(r.data); return r.data.user;
  }, [applySession, enterGuest]);
  const register = useCallback(async (payload) => {
    if (STATIC_DEMO) throw new Error(NO_BACKEND);
    const r = await api.post('/auth/register', payload); applySession(r.data); return r.data.user;
  }, [applySession]);
  const acceptInvite = useCallback(async (payload) => {
    if (STATIC_DEMO) throw new Error(NO_BACKEND);
    const r = await api.post('/auth/accept-invite', payload); applySession(r.data); return r.data.user;
  }, [applySession]);
  const logout = useCallback(async () => {
    if (getGuestRole()) { setGuestRole(null); setGuestRoleState(null); setUser(null); return; }
    try { if (!STATIC_DEMO) await api.post('/auth/logout'); } finally { setAccessToken(null); setUser(null); }
  }, []);
  const reloadUser = useCallback(async () => {
    const role = getGuestRole();
    if (role) { const u = await loadGuestUser(role); setUser(u); return u; }
    const r = await api.get('/auth/me'); setUser(r.data.user); return r.data.user;
  }, []);

  const value = useMemo(() => ({ user, booting, login, register, logout, acceptInvite, reloadUser, setUser, unread, setUnread, lastEvent, enterGuest, isGuest: Boolean(guestRole) || STATIC_DEMO }), [user, booting, login, register, logout, acceptInvite, reloadUser, unread, lastEvent, enterGuest, guestRole]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
