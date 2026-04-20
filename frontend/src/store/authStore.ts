import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AuthResponse, UserRole } from '../types/types';

interface AuthStore {
  token: string | null;
  username: string | null;
  role: UserRole | null;
  userId: string | null;
  isAuthenticated: boolean;
  setAuth: (response: AuthResponse) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      token: null,
      username: null,
      role: null,
      userId: null,
      isAuthenticated: false,

      setAuth: (response) => set({
        token: response.token,
        username: response.username,
        role: response.role,
        userId: response.userId,
        isAuthenticated: true
      }),

      logout: () => set({
        token: null,
        username: null,
        role: null,
        userId: null,
        isAuthenticated: false
      })
    }),
    { name: 'trinetra-auth' }
  )
);
