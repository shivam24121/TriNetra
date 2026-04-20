import { create } from 'zustand';
import { Mission } from '../types/types';

interface MissionStore {
  missions: Map<string, Mission>;
  updateMission: (mission: Mission) => void;
  addMission: (mission: Mission) => void;
  getActiveMissions: () => Mission[];
}

export const useMissionStore = create<MissionStore>((set, get) => ({
  missions: new Map(),

  updateMission: (mission) => {
    set((state) => {
      const newMap = new Map(state.missions);
      newMap.set(mission.id, mission);
      return { missions: newMap };
    });
  },

  addMission: (mission) => {
    set((state) => {
      const newMap = new Map(state.missions);
      newMap.set(mission.id, mission);
      return { missions: newMap };
    });
  },

  getActiveMissions: () =>
    Array.from(get().missions.values()).filter(m => m.status === 'ACTIVE')
}));
