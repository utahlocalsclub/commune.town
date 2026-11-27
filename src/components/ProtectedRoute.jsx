import { Outlet } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';

const DefaultFallback = () => (
  <div className="fixed inset-0 flex items-center justify-center">
    <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
  </div>
);

export default function ProtectedRoute({ fallback = <DefaultFallback />, unauthenticatedElement }) {
  const { isAuthenticated, isLoadingAuth, isLoadingPublicSettings, authError } = useAuth();

  // Wait for BOTH auth and public-settings to settle before deciding.
  // Redirecting too early (while public-settings is still loading) causes
  // the dashboard→login→dashboard redirect loop.
  if (isLoadingAuth || isLoadingPublicSettings) {
    return fallback;
  }

  // Only 'user_not_registered' gets a dedicated screen — everything else
  // falls through to the isAuthenticated check so a flaky public-settings
  // call can't kick an authenticated user to /login.
  if (authError?.type === 'user_not_registered') {
    return <UserNotRegisteredError />;
  }

  if (!isAuthenticated) {
    return unauthenticatedElement;
  }

  return <Outlet />;
}