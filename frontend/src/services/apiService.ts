import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import { useSystemStore } from '../store/systemStore';
import { AuthResponse } from '../types/types';

const API_BASE_URL = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:8080';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 4000,
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token && token !== 'demo-token') {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function isLiveMode(): boolean {
  return useSystemStore.getState().dataMode === 'live';
}

export const authApi = {
  login: async (username: string, password: string): Promise<AuthResponse> => {
    if (!isLiveMode()) {
      return {
        token: 'demo-token',
        tokenType: 'Bearer',
        userId: 'commander-01',
        username,
        role: 'COMMANDER',
        expiresIn: 86400000,
      };
    }
    const { data } = await api.post<AuthResponse>('/api/auth/login', { username, password });
    return data;
  },

  register: async (username: string, password: string, role: string): Promise<AuthResponse> => {
    if (!isLiveMode()) {
      return {
        token: 'demo-token',
        tokenType: 'Bearer',
        userId: `operator-${Date.now().toString(36)}`,
        username,
        role: role as AuthResponse['role'],
        expiresIn: 86400000,
      };
    }
    const { data } = await api.post<AuthResponse>('/api/auth/register', { username, password, role });
    return data;
  },
};

export const aircraftApi = {
  getAll: async () => (isLiveMode() ? (await api.get('/api/aircraft')).data : []),
  getLivePositions: async () => (isLiveMode() ? (await api.get('/api/aircraft/positions/live')).data : []),
  getById: async (id: string) => (isLiveMode() ? (await api.get(`/api/aircraft/${id}`)).data : {}),
};

export const radarApi = {
  getDetections: async () => (isLiveMode() ? (await api.get('/api/radar/detections')).data : []),
};

export const predictionApi = {
  getThreats: async () => (isLiveMode() ? (await api.get('/api/predictions/threats')).data : []),
  getTrajectory: async (enemyId: string) =>
    isLiveMode() ? (await api.get(`/api/predictions/trajectory/${enemyId}`)).data : [],
};

export const missionApi = {
  getAll: async () => (isLiveMode() ? (await api.get('/api/missions')).data : []),
  getActive: async () => (isLiveMode() ? (await api.get('/api/missions/active')).data : []),
  assign: async (aircraftId: string, enemyId: string, missionType = 'INTERCEPT') =>
    isLiveMode()
      ? (await api.post('/api/missions/assign', null, { params: { aircraftId, enemyId, missionType } })).data
      : {},
};

export const combatApi = {
  intercept: async (aircraftId: string, enemyId: string) =>
    isLiveMode()
      ? (await api.post('/api/combat/intercept', null, { params: { aircraftId, enemyId } })).data
      : {},
};

export const systemApi = {
  checkGatewayHealth: async (): Promise<boolean> => {
    try {
      await api.get('/actuator/health', { timeout: 1500 });
      useSystemStore.getState().setLiveBackendStatus('ONLINE');
      return true;
    } catch {
      useSystemStore.getState().setLiveBackendStatus('UNREACHABLE');
      return false;
    }
  },
};

export default api;
