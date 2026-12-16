import { describe, it, expect, beforeEach } from 'vitest';
import { useAircraftStore } from './aircraftStore';
import { useSystemStore } from './systemStore';

describe('aircraftStore', () => {
  beforeEach(() => {
    useAircraftStore.getState().clearAll();
  });

  it('updates existing aircraft coordinates and status on new telemetry', () => {
    useAircraftStore.getState().updateTelemetry({
      aircraftId: 'BLU-VPR-1',
      callSign: 'VPR-1',
      latitude: 28.7,
      longitude: 77.3,
      speed: 900,
      altitude: 25000,
      heading: 270,
      fuelLevel: 100,
      status: 'PATROLLING',
      type: 'FIGHTER',
      model: 'SU-30MKI',
      lockedHostileId: null,
      pilotName: 'Wg Cdr Vivek',
      timestamp: new Date().toISOString(),
    });

    useAircraftStore.getState().updateTelemetry({
      aircraftId: 'BLU-VPR-1',
      callSign: 'VPR-1',
      latitude: 29.1,
      longitude: 76.8,
      speed: 1100,
      altitude: 28000,
      heading: 315,
      fuelLevel: 96,
      status: 'ENGAGING',
      type: 'FIGHTER',
      model: 'SU-30MKI',
      lockedHostileId: 'RED-F16-1',
      pilotName: 'Wg Cdr Vivek',
      timestamp: new Date().toISOString(),
    });

    const ac = useAircraftStore.getState().aircraft.get('BLU-VPR-1');
    expect(ac).toBeDefined();
    expect(ac?.latitude).toBeCloseTo(29.1, 4);
    expect(ac?.longitude).toBeCloseTo(76.8, 4);
    expect(ac?.status).toBe('ENGAGING');
    expect(ac?.lockedHostileId).toBe('RED-F16-1');
  });
});

describe('systemStore circuit breaker', () => {
  beforeEach(() => {
    useSystemStore.getState().resetCircuitBreaker();
  });

  it('trips OPEN at >= 50% failures over 5 calls and recovers via HALF_OPEN', () => {
    const store = useSystemStore.getState();

    expect(store.recordMissionCall(false)).toBe('CLOSED'); // 1/5 = 20%
    expect(store.recordMissionCall(false)).toBe('CLOSED'); // 2/5 = 40%
    expect(store.recordMissionCall(false)).toBe('OPEN');   // 3/5 = 60% -> trips OPEN

    expect(useSystemStore.getState().circuitBreaker.state).toBe('OPEN');
    expect(useSystemStore.getState().circuitBreaker.fallbackCount).toBe(1);

    useSystemStore.getState().transitionHalfOpen();
    expect(useSystemStore.getState().circuitBreaker.state).toBe('HALF_OPEN');

    expect(useSystemStore.getState().recordMissionCall(true)).toBe('CLOSED');
    expect(useSystemStore.getState().circuitBreaker.failureRatePct).toBe(0);
  });
});
