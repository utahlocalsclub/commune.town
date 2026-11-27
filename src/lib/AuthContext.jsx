import React, { createContext, useState, useContext, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { appParams } from '@/lib/app-params';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isLoadingPublicSettings, setIsLoadingPublicSettings] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [appPublicSettings, setAppPublicSettings] = useState(null); // Contains only { id, public_settings }

  useEffect(() => {
    checkAppState();
  }, []);

  const checkAppState = async () => {
    try {
      setIsLoadingPublicSettings(true);
      setAuthError(null);

      // Check user auth FIRST — this is the critical path. A flaky
      // public-settings API call must never block or override the auth
      // result (that was causing the dashboard→login redirect loop).
      if (appParams.token) {
        await checkUserAuth();
      } else {
        setIsLoadingAuth(false);
        setIsAuthenticated(false);
      }

      // Public settings are non-critical — fetch them with a plain fetch (no
      // auth token, no response interceptor) so a logged-out visitor can never
      // be 401-redirected into a login reload loop. The endpoint is public.
      try {
        const psRes = await fetch(`/api/apps/public/prod/public-settings/by-id/${appParams.appId}`, {
          headers: { 'X-App-Id': appParams.appId }
        });
        if (psRes.ok) {
          setAppPublicSettings(await psRes.json());
        } else if (psRes.status === 403) {
          try {
            const body = await psRes.json();
            if (body?.extra_data?.reason === 'user_not_registered') {
              setAuthError({ type: 'user_not_registered', message: 'User not registered for this app' });
            }
          } catch (_) {}
        }
      } catch (appError) {
        console.error('Public settings fetch failed (non-blocking):', appError);
      }
      setIsLoadingPublicSettings(false);
    } catch (error) {
      console.error('Unexpected error in checkAppState:', error);
      setIsLoadingPublicSettings(false);
      setIsLoadingAuth(false);
    }
  };

  const checkUserAuth = async () => {
    try {
      setIsLoadingAuth(true);
      const currentUser = await base44.auth.me();
      try {
        if (currentUser?.id) localStorage.setItem("commune_user_id", currentUser.id);
        if (currentUser?.email) localStorage.setItem("commune_user_email", String(currentUser.email).toLowerCase());
      } catch {}
      setUser(currentUser);
      setIsAuthenticated(true);
    } catch (error) {
      console.error('User auth check failed:', error);
      setIsAuthenticated(false);

      if (error.status === 403 && error.data?.extra_data?.reason === 'user_not_registered') {
        setAuthError({
          type: 'user_not_registered',
          message: 'User not registered for this app'
        });
      } else if (error.status === 401 || error.status === 403) {
        setAuthError({
          type: 'auth_required',
          message: 'Authentication required'
        });
      }
    } finally {
      setIsLoadingAuth(false);
    }
  };

  const logout = (shouldRedirect = true) => {
    setUser(null);
    setIsAuthenticated(false);
    // Clear any cached workspace/localStorage auth state
    localStorage.removeItem('active_workspace');
    localStorage.removeItem('commune_user_id');
    localStorage.removeItem('commune_user_email');
    
    if (shouldRedirect) {
      // Redirect to root for a clean login — avoids re-auth loops with cached URLs
      base44.auth.logout('/');
    } else {
      base44.auth.logout();
    }
  };

  const navigateToLogin = () => {
    // Use the SDK's redirectToLogin method
    base44.auth.redirectToLogin(window.location.href);
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      isAuthenticated, 
      isLoadingAuth,
      isLoadingPublicSettings,
      authError,
      appPublicSettings,
      logout,
      navigateToLogin,
      checkAppState
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};