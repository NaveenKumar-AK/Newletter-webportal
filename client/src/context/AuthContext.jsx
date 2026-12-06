import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from '../services/auth.service.js';
import { api } from '../services/api.js';

export const AuthContext = createContext(null);

export function AuthProvider({
  children,
  initialUser = undefined,
  skipInitialFetch = false,
}) {
  const [user, setUser] = useState(initialUser ?? null);
  const [isLoading, setIsLoading] = useState(
    initialUser === undefined && !skipInitialFetch,
  );

  const refreshUser = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await getCurrentUser();
      setUser(response?.data?.user || null);
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialUser === undefined && !skipInitialFetch) {
      refreshUser();
    }
  }, [initialUser, skipInitialFetch, refreshUser]);

  // Clear local session state if any API call returns 401 (expired/invalid session)
  useEffect(() => {
    const interceptorId = api.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error?.statusCode === 401) {
          setUser(null);
        }
        return Promise.reject(error);
      },
    );
    return () => {
      api.interceptors.response.eject(interceptorId);
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const response = await loginUser(credentials);
    const loggedInUser = response?.data?.user || null;
    setUser(loggedInUser);
    return response;
  }, []);

  const register = useCallback(async (payload) => {
    const response = await registerUser(payload);
    const registeredUser = response?.data?.user || null;
    setUser(registeredUser);
    return response;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, isLoading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
