import { create } from 'zustand';

export type DataMode = 'simulation' | 'live';
export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

const SLIDING_WINDOW_SIZE = 5;
const FAILURE_THRESHOLD_PCT = 50;

interface CircuitBreakerStatus {
  state: CircuitState;
  recentCalls: boolean[];
  failureRatePct: number;
  openedAt: number | null;
  fallbackCount: number;
}

interface SystemStore {
  dataMode: DataMode;
  liveBackendStatus: 'UNKNOWN' | 'ONLINE' | 'UNREACHABLE';
  circuitBreaker: CircuitBreakerStatus;
  setDataMode: (mode: DataMode) => void;
  setLiveBackendStatus: (status: 'UNKNOWN' | 'ONLINE' | 'UNREACHABLE') => void;
  recordMissionCall: (success: boolean) => CircuitState;
  transitionHalfOpen: () => void;
  resetCircuitBreaker: () => void;
}

const initialMode: DataMode =
  (import.meta as any).env?.VITE_DATA_MODE === 'live' ? 'live' : 'simulation';

export const useSystemStore = create<SystemStore>((set, get) => ({
  dataMode: initialMode,
  liveBackendStatus: 'UNKNOWN',
  circuitBreaker: {
    state: 'CLOSED',
    recentCalls: [true, true, true, true, true],
    failureRatePct: 0,
    openedAt: null,
    fallbackCount: 0,
  },

  setDataMode: (dataMode) => set({ dataMode }),
  setLiveBackendStatus: (liveBackendStatus) => set({ liveBackendStatus }),

  recordMissionCall: (success) => {
    const prev = get().circuitBreaker;

    if (prev.state === 'OPEN') {
      set({
        circuitBreaker: {
          ...prev,
          fallbackCount: prev.fallbackCount + 1,
        },
      });
      return 'OPEN';
    }

    if (prev.state === 'HALF_OPEN') {
      if (success) {
        set({
          circuitBreaker: {
            state: 'CLOSED',
            recentCalls: [true, true, true, true, true],
            failureRatePct: 0,
            openedAt: null,
            fallbackCount: prev.fallbackCount,
          },
        });
        return 'CLOSED';
      }
      set({
        circuitBreaker: {
          state: 'OPEN',
          recentCalls: [...prev.recentCalls.slice(-(SLIDING_WINDOW_SIZE - 1)), false],
          failureRatePct: 100,
          openedAt: Date.now(),
          fallbackCount: prev.fallbackCount + 1,
        },
      });
      return 'OPEN';
    }

    const updatedCalls = [...prev.recentCalls, success].slice(-SLIDING_WINDOW_SIZE);
    const failures = updatedCalls.filter(ok => !ok).length;
    const failureRatePct = Math.round((failures / updatedCalls.length) * 100);
    const shouldOpen = updatedCalls.length >= SLIDING_WINDOW_SIZE && failureRatePct >= FAILURE_THRESHOLD_PCT;

    const nextState: CircuitState = shouldOpen ? 'OPEN' : 'CLOSED';
    set({
      circuitBreaker: {
        state: nextState,
        recentCalls: updatedCalls,
        failureRatePct,
        openedAt: shouldOpen ? Date.now() : null,
        fallbackCount: shouldOpen ? prev.fallbackCount + 1 : prev.fallbackCount,
      },
    });
    return nextState;
  },

  transitionHalfOpen: () => {
    set((s) => ({
      circuitBreaker: {
        ...s.circuitBreaker,
        state: 'HALF_OPEN',
      },
    }));
  },

  resetCircuitBreaker: () => {
    set({
      circuitBreaker: {
        state: 'CLOSED',
        recentCalls: [true, true, true, true, true],
        failureRatePct: 0,
        openedAt: null,
        fallbackCount: 0,
      },
    });
  },
}));
