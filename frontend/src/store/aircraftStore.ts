import { create } from 'zustand';
import { Aircraft, AircraftTelemetry } from '../types/types';

interface AircraftStore {
  aircraft: Map<string, Aircraft>;
  selectedAircraftId: string | null;
  updateTelemetry: (telemetry: AircraftTelemetry) => void;
  selectAircraft: (id: string | null) => void;
  getSelected: () => Aircraft | undefined;
  clearAll: () => void;
}

export const useAircraftStore = create<AircraftStore>((set, get) => ({
  aircraft: new Map(),
  selectedAircraftId: null,

  updateTelemetry: (telemetry) => {
    set((state) => {
      const newMap = new Map(state.aircraft);
      const existing = newMap.get(telemetry.aircraftId);
      newMap.set(telemetry.aircraftId, {
        ...existing,
        id: telemetry.aircraftId,
        callSign: telemetry.callSign,
        type: telemetry.type,
        status: telemetry.status,
        fuelLevel: telemetry.fuelLevel,
        speed: telemetry.speed,
        altitude: telemetry.altitude,
        latitude: telemetry.latitude,
        longitude: telemetry.longitude,
        heading: telemetry.heading,
        model: telemetry.model,
        lockedHostileId: telemetry.lockedHostileId,
        pilotName: telemetry.pilotName,
      } as Aircraft);
      return { aircraft: newMap };
    });
  },

  selectAircraft: (id) => set({ selectedAircraftId: id }),

  getSelected: () => {
    const { aircraft, selectedAircraftId } = get();
    return selectedAircraftId ? aircraft.get(selectedAircraftId) : undefined;
  },

  clearAll: () => set({ aircraft: new Map(), selectedAircraftId: null })
}));
