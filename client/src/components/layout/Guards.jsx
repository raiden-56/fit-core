import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ROLE_HOME } from '../../lib/format';
import Logo from './Logo';

export function FullScreenLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink">
      <div className="flex flex-col items-center gap-4">
        <div className="animate-pulse"><Logo /></div>
        <div className="h-1 w-40 overflow-hidden rounded-full bg-white/10"><div className="h-full w-1/2 animate-[shimmer_1.2s_infinite] rounded-full bg-lime" style={{ animationName: 'loadbar' }} /></div>
      </div>
      <style>{'@keyframes loadbar{0%{transform:translateX(-100%)}100%{transform:translateX(200%)}}'}</style>
    </div>
  );
}

export function RequireRole({ role, children }) {
  const { user, booting } = useAuth();
  const location = useLocation();
  if (booting) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.role !== role) return <Navigate to={ROLE_HOME[user.role]} replace />;
  return children;
}

export function GuestOnly({ children }) {
  const { user, booting } = useAuth();
  if (booting) return <FullScreenLoader />;
  if (user) return <Navigate to={ROLE_HOME[user.role]} replace />;
  return children;
}
