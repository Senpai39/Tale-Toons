import React, { createContext, useContext, useState, useEffect } from 'react';
import { initDatabase } from '../utils/database';

interface User {
  id: string;
  email: string;
  name: string;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<boolean>;
  signup: (email: string, password: string, name: string) => Promise<boolean>;
  logout: () => void;
  updateUser: (updatedUser: User) => void;
  isAuthenticated: boolean;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize database and check for existing session on mount
  useEffect(() => {
    const initialize = async () => {
      await initDatabase();

      const storedUser = localStorage.getItem('taletones_user');
      if (storedUser) {
        try {
          setUser(JSON.parse(storedUser));
        } catch (error) {
          localStorage.removeItem('taletones_user');
        }
      }
      setIsLoading(false);
    };

    initialize();
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (data.success && data.user) {
        const authenticatedUser: User = {
          id: data.user.id,
          email: data.user.email,
          name: data.user.name,
        };

        setUser(authenticatedUser);
        localStorage.setItem('taletones_user', JSON.stringify(authenticatedUser));

        // Store profiles data if available
        if (data.profiles) {
          localStorage.setItem('taletones_profiles', JSON.stringify(data.profiles));
        }

        return true;
      }

      return false;
    } catch (error) {
      console.error('Login error:', error);
      return false;
    }
  };

  const signup = async (email: string, password: string, name: string): Promise<boolean> => {
    console.log('🔐 AuthContext signup called with:', { email, name, passwordLength: password?.length });

    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      });

      const data = await response.json();
      console.log('📊 Signup response:', data);

      if (data.success && data.user) {
        const newUser: User = {
          id: data.user.id,
          email: data.user.email,
          name: data.user.name,
        };

        console.log('💾 Setting user state and localStorage:', newUser);
        setUser(newUser);
        localStorage.setItem('taletones_user', JSON.stringify(newUser));
        return true;
      }

      console.log('❌ Signup failed:', data.message);
      return false;
    } catch (error) {
      console.error('Signup error:', error);
      return false;
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('taletones_user');
    localStorage.removeItem('taletones_profiles');
    localStorage.removeItem('taletones_active_child');
    // Clear PIN verification on logout
    sessionStorage.removeItem('taletones_dashboard_pin_verified');
  };

  const updateUser = (updatedUser: User) => {
    setUser(updatedUser);
    localStorage.setItem('taletones_user', JSON.stringify(updatedUser));
  };

  // Helper function to completely reset auth (useful for testing/development)
  const clearAllAuthData = () => {
    setUser(null);
    localStorage.removeItem('taletones_user');
    console.log('✅ All authentication data cleared from browser');
  };

  const value = {
    user,
    login,
    signup,
    logout,
    updateUser,
    isAuthenticated: !!user,
    isLoading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};