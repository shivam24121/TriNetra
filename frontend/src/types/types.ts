// ═══════════════════════════════════════════════════════════════
// Shared TypeScript types for the Trinetra frontend
// ═══════════════════════════════════════════════════════════════

export type AircraftType = 'FIGHTER' | 'INTERCEPTOR' | 'BOMBER' | 'DRONE' | 'UAV' | 'AWACS' | 'CARRIER' | 'DESTROYER' | 'FRIGATE' | 'SUBMARINE' | 'SAM_SITE' | 'ROCKET';
export type AircraftModel = 'SU-30MKI' | 'TEJAS' | 'RAFALE' | 'IL-76' | 'VIKRAMADITYA' | 'VISAKHAPATNAM' | 'SHIVALIK' | 'INS_ARIHANT' | 'AKASH_SAM' | 'HAROP' | 'RUSTOM_II' | 'BRAHMOS_LAUNCHER';
export type AircraftStatus = 'ACTIVE' | 'PATROLLING' | 'ENGAGING' | 'RETURNING' | 'DESTROYED' | 'STATIONARY';
export type EnemyType = 'F-16' | 'JF-17' | 'DRONE' | 'BALLISTIC' | 'UNKNOWN_OBJECT';
export type ThreatLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type MissionType = 'INTERCEPT' | 'PATROL' | 'ATTACK' | 'ESCORT';
export type MissionStatus = 'CREATED' | 'ACTIVE' | 'COMPLETED' | 'FAILED';
export type UserRole = 'COMMANDER' | 'PILOT' | 'ANALYST' | 'ADMIN';

export interface Aircraft {
  id: string;
  callSign: string;
  type: AircraftType;
  status: AircraftStatus;
  fuelLevel: number;
  speed: number;
  altitude: number;
  latitude: number;
  longitude: number;
  heading: number;
  model?: AircraftModel;
  lockedHostileId?: string | null;
  pilotName?: string;
}

export interface AircraftTelemetry {
  id?: string;
  aircraftId: string;
  callSign: string;
  latitude: number;
  longitude: number;
  speed: number;
  altitude: number;
  heading: number;
  fuelLevel: number;
  status: AircraftStatus;
  type: AircraftType;
  model: AircraftModel;
  lockedHostileId?: string | null;
  pilotName?: string;
  timestamp: string;
}

export interface EnemyAircraft {
  id: string;
  enemyId?: string;
  type: EnemyType;
  enemyType?: EnemyType;
  latitude: number;
  longitude: number;
  altitude: number;
  speed: number;
  direction: number;
  heading?: number;
  threatLevel: ThreatLevel;
  detectedAt?: string;
}

export interface TrajectoryPoint {
  latitude: number;
  longitude: number;
  altitude: number;
  timestamp: number;
}

export interface Mission {
  id: string;
  missionType: MissionType;
  assignedAircraftId: string;
  targetEnemyId: string | null;
  status: MissionStatus;
  startTime: string;
  endTime: string | null;
}

export interface CombatEvent {
  eventType: 'MISSILE_LAUNCH' | 'ENEMY_DESTROYED' | 'INTERCEPTION_FAILED';
  aircraftId: string;
  enemyId: string;
  success?: boolean;
  timestamp: number;
}

export interface AuthResponse {
  token: string;
  tokenType: string;
  userId: string;
  username: string;
  role: UserRole;
  expiresIn: number;
}

export interface EventLogEntry {
  id: string;
  type: 'AIRCRAFT' | 'RADAR' | 'COMBAT' | 'MISSION' | 'SYSTEM' | 'ALERT';
  message: string;
  timestamp: number;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
}

// Active missile/rocket in flight
export interface ActiveMissile {
  id: string;
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
  currentLat: number;
  currentLng: number;
  progress: number; // 0 to 1
  type: 'AAM' | 'SAM' | 'BRAHMOS' | 'HAROP';
  targetId: string;
  launcherId: string;
}
