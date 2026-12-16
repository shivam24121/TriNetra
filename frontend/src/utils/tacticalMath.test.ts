import { describe, it, expect } from 'vitest';
import {
  DELHI_ADIZ,
  haversineKm,
  bearingDeg,
  knotsToMach,
  computeAiThreatScore,
  predictTrajectory,
} from './tacticalMath';

describe('tacticalMath', () => {
  it('computes haversine distance accurately', () => {
    expect(haversineKm(28.6139, 77.209, 28.6139, 77.209)).toBeCloseTo(0, 5);
    const delhiToMumbai = haversineKm(28.6139, 77.209, 19.076, 72.8777);
    expect(delhiToMumbai).toBeGreaterThan(1130);
    expect(delhiToMumbai).toBeLessThan(1170);
  });

  it('computes cardinal bearings accurately', () => {
    expect(bearingDeg(20, 75, 25, 75)).toBeCloseTo(0, 1);
    expect(bearingDeg(0, 75, 0, 80)).toBeCloseTo(90, 5);
    expect(bearingDeg(25, 75, 20, 75)).toBeCloseTo(180, 1);
    expect(bearingDeg(0, 80, 0, 75)).toBeCloseTo(270, 5);
  });

  it('converts knots to Mach', () => {
    expect(knotsToMach(666.739)).toBeCloseTo(1.0, 2);
    expect(knotsToMach(-50)).toBe(0);
  });

  it('ranks critical fast close threats above low slow distant threats', () => {
    const criticalClose = computeAiThreatScore({
      threatLevel: 'CRITICAL',
      speed: 1.8, // 1800 kts
      latitude: DELHI_ADIZ.lat + 0.5,
      longitude: DELHI_ADIZ.lng + 0.5,
    });
    const lowFar = computeAiThreatScore({
      threatLevel: 'LOW',
      speed: 0.3, // 300 kts
      latitude: 10.0,
      longitude: 90.0,
    });

    expect(criticalClose.score).toBeGreaterThan(lowFar.score);
    expect(criticalClose.score).toBeLessThanOrEqual(100);
    expect(lowFar.score).toBeGreaterThanOrEqual(0);
  });

  it('generates N dead-reckoning trajectory waypoints', () => {
    const path = predictTrajectory(
      {
        latitude: 30.0,
        longitude: 74.0,
        altitude: 30000,
        speed: 0.9,
        direction: 90,
        heading: 90,
      },
      6,
      10
    );

    expect(path).toHaveLength(6);
    expect(path[0].longitude).toBeGreaterThan(74.0);
    expect(path[5].longitude).toBeGreaterThan(path[0].longitude);
  });
});
