import { EnemyAircraft, TrajectoryPoint } from '../types/types';

export const DELHI_ADIZ = { lat: 28.6139, lng: 77.2090 };
const EARTH_RADIUS_KM = 6371;
const KM_PER_DEG_LAT = 111.32;

export interface ThreatScoreBreakdown {
  score: number;
  distKm: number;
  threatComponent: number;
  speedComponent: number;
  proximityComponent: number;
}

/**
 * Computes great-circle distance in kilometers between two WGS-84 coordinates.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Computes initial compass bearing in degrees [0, 360) from point 1 to point 2.
 */
export function bearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos((lat2 * Math.PI) / 180);
  const x =
    Math.cos((lat1 * Math.PI) / 180) * Math.sin((lat2 * Math.PI) / 180) -
    Math.sin((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/**
 * Converts airspeed in knots to approximate sea-level Mach number.
 */
export function knotsToMach(knots: number): number {
  return Math.max(0, knots / 666.739);
}

/**
 * Normalizes enemy speed representation (simulation normalized units vs raw knots).
 */
export function toDisplayKnots(speed: number): number {
  return speed <= 5 ? speed * 1000 : speed;
}

/**
 * Weighted AI threat prioritization score:
 * Score = 0.50 * ThreatLevel + 0.30 * Speed + 0.20 * ADIZ Proximity
 */
export function computeAiThreatScore(
  enemy: Pick<EnemyAircraft, 'threatLevel' | 'speed' | 'latitude' | 'longitude'>,
  refPoint = DELHI_ADIZ
): ThreatScoreBreakdown {
  const threatComponent =
    enemy.threatLevel === 'CRITICAL' ? 100 :
    enemy.threatLevel === 'HIGH' ? 75 :
    enemy.threatLevel === 'MEDIUM' ? 50 : 25;

  const knots = toDisplayKnots(enemy.speed);
  const speedComponent = Math.min(100, (knots / 2000) * 100);

  const distKm = haversineKm(enemy.latitude, enemy.longitude, refPoint.lat, refPoint.lng);
  const proximityComponent = Math.max(0, 100 - distKm / 15);

  const raw = 0.5 * threatComponent + 0.3 * speedComponent + 0.2 * proximityComponent;

  return {
    score: Math.min(100, Math.max(0, raw)),
    distKm,
    threatComponent,
    speedComponent,
    proximityComponent,
  };
}

/**
 * Dead-reckoning trajectory predictor generating future waypoints over a horizon.
 */
export function predictTrajectory(
  enemy: Pick<EnemyAircraft, 'latitude' | 'longitude' | 'altitude' | 'speed' | 'direction' | 'heading'>,
  steps = 6,
  stepSeconds = 10
): TrajectoryPoint[] {
  const heading = enemy.heading ?? enemy.direction ?? 0;
  const rad = (heading * Math.PI) / 180;
  const knots = toDisplayKnots(enemy.speed);
  const kmPerSec = (knots * 1.852) / 3600;
  const cosLat = Math.max(0.2, Math.cos((enemy.latitude * Math.PI) / 180));

  const points: TrajectoryPoint[] = [];
  const now = Date.now();

  for (let i = 1; i <= steps; i++) {
    const dt = stepSeconds * i;
    const distKm = kmPerSec * dt;
    const dLat = (Math.cos(rad) * distKm) / KM_PER_DEG_LAT;
    const dLng = (Math.sin(rad) * distKm) / (KM_PER_DEG_LAT * cosLat);
    points.push({
      latitude: enemy.latitude - dLat,
      longitude: enemy.longitude + dLng,
      altitude: enemy.altitude,
      timestamp: now + dt * 1000,
    });
  }

  return points;
}

/**
 * Formats a Date into UTC Zulu time string (HH:MM:SSZ).
 */
export function formatUtcTime(date: Date = new Date()): string {
  return date.toISOString().slice(11, 19) + 'Z';
}
