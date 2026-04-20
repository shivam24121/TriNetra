import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import { AuthResponse } from '../types/types';

// ─── Auth endpoints ──────────────────────────────────────────────
export const authApi = {
  login: (username: string, password: string): Promise<AuthResponse> => {
    return Promise.resolve({ token: 'demo-token', tokenType: 'Bearer', userId: 'commander-1', username, role: 'COMMANDER' as any, expiresIn: 864000 });
  },
  register: (username: string, password: string, role: string): Promise<AuthResponse> => {
    return Promise.resolve({ token: 'demo-token', tokenType: 'Bearer', userId: 'user-2', username, role: role as any, expiresIn: 864000 });
  },
};

export const aircraftApi = {
  getAll: () => Promise.resolve([]),
  getLivePositions: () => Promise.resolve([]),
  getById: (id: string) => Promise.resolve({}),
};

export const radarApi = {
  getDetections: () => Promise.resolve([]),
};

export const predictionApi = {
  getThreats: () => Promise.resolve([]),
  getTrajectory: (enemyId: string) => Promise.resolve([]),
};

export const missionApi = {
  getAll: () => Promise.resolve([]),
  getActive: () => Promise.resolve([]),
  assign: () => Promise.resolve({}),
};

export const combatApi = {
  intercept: () => Promise.resolve({}),
};

const api = axios.create();
export default api;
