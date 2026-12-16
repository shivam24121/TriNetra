import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { useAircraftStore } from '../store/aircraftStore';
import { useEnemyStore } from '../store/enemyStore';
import { useMissionStore } from '../store/missionStore';
import { useSystemStore } from '../store/systemStore';
import { AircraftTelemetry, EnemyAircraft, EventLogEntry, AircraftModel, AircraftType, ActiveMissile } from '../types/types';

type EventCallback = (entry: EventLogEntry) => void;
type MissileCallback = (missiles: ActiveMissile[]) => void;

let eventCallbacks: EventCallback[] = [];
let missileCallbacks: MissileCallback[] = [];
let simInterval: number | null = null;
let stompClient: Client | null = null;
let active = false;

const lockedTargets = new Set<string>();
const manualTargets = new Set<string>();

const friendlies: AircraftTelemetry[] = [];
const enemies: EnemyAircraft[] = [];
const missiles: ActiveMissile[] = [];
const samSites: { id: string; lat: number; lng: number; range: number; model: string }[] = [];
const stormRegions = [{ id: 'STORM-ALPHA', lat: 20.0, lng: 73.0, radius: 4.0 }];

export const AIRBASES = [
  { name: 'Hindon AFS', lat: 28.70, lng: 77.36, capacity: 40, inv: { FIGHTER: 12, TRANSPORT: 4 } },
  { name: 'Ambala AFS', lat: 30.37, lng: 76.81, capacity: 35, inv: { FIGHTER: 18, TRANSPORT: 0 } },
  { name: 'Pathankot AFS', lat: 32.23, lng: 75.63, capacity: 25, inv: { FIGHTER: 8, TRANSPORT: 2 } },
  { name: 'Halwara AFS', lat: 30.74, lng: 75.64, capacity: 20, inv: { FIGHTER: 14, TRANSPORT: 0 } },
  { name: 'Tezpur AFS', lat: 26.63, lng: 92.78, capacity: 30, inv: { FIGHTER: 22, TRANSPORT: 2 } },
  { name: 'Chabua AFS', lat: 27.50, lng: 95.16, capacity: 15, inv: { FIGHTER: 6, TRANSPORT: 0 } },
  { name: 'Hashimara AFS', lat: 26.75, lng: 89.33, capacity: 15, inv: { FIGHTER: 8, TRANSPORT: 1 } },
  { name: 'Kalaikunda AFS', lat: 22.33, lng: 87.21, capacity: 20, inv: { FIGHTER: 10, TRANSPORT: 0 } },
  { name: 'Pune AFS', lat: 18.58, lng: 73.91, capacity: 45, inv: { FIGHTER: 24, TRANSPORT: 5 } },
  { name: 'Jodhpur AFS', lat: 26.26, lng: 73.05, capacity: 30, inv: { FIGHTER: 16, TRANSPORT: 0 } },
  { name: 'Jamnagar AFS', lat: 22.46, lng: 70.01, capacity: 25, inv: { FIGHTER: 12, TRANSPORT: 0 } },
  { name: 'Sulur AFS', lat: 11.01, lng: 77.15, capacity: 20, inv: { FIGHTER: 18, TRANSPORT: 2 } },
  { name: 'Thanjavur AFS', lat: 10.72, lng: 79.10, capacity: 15, inv: { FIGHTER: 10, TRANSPORT: 0 } },
  { name: 'Gwalior AFS', lat: 26.29, lng: 78.22, capacity: 35, inv: { FIGHTER: 26, TRANSPORT: 1 } },
  { name: 'Srinagar AFS', lat: 33.98, lng: 74.77, capacity: 20, inv: { FIGHTER: 8, TRANSPORT: 2 } },
  { name: 'Leh AFS', lat: 34.13, lng: 77.54, capacity: 10, inv: { FIGHTER: 4, TRANSPORT: 3 } }
];

export const NAVAL_BASES = [
  { name: 'Western Command (Karwar)', lat: 14.76, lng: 74.13, inv: { CARRIER: 1, DESTROYER: 4, SUB: 2 } },
  { name: 'Eastern Command (Visakhapatnam)', lat: 17.68, lng: 83.21, inv: { CARRIER: 0, DESTROYER: 6, SUB: 3 } },
  { name: 'Southern Command (Kochi)', lat: 9.94, lng: 76.27, inv: { CARRIER: 1, DESTROYER: 2, SUB: 1 } }
];

// Auto-defense perimeter zones (lat/lng center + radius in degrees)
const DEFENSE_PERIMETERS = [
  { id: 'DELHI-SECTOR', lat: 28.6, lng: 77.2, radius: 4.0 },
  { id: 'MUMBAI-SECTOR', lat: 19.0, lng: 72.8, radius: 4.0 },
  { id: 'AMRITSAR-SECTOR', lat: 31.6, lng: 74.9, radius: 3.5 },
  { id: 'JAISALMER-SECTOR', lat: 26.9, lng: 70.9, radius: 3.5 },
];

const ENEMY_SPAWN_ZONES = [
  { lat: 33.5, lng: 71.0, dir: 130 },
  { lat: 31.5, lng: 70.5, dir: 120 },
  { lat: 29.0, lng: 69.5, dir: 110 },
  { lat: 27.0, lng: 68.5, dir: 100 },
  { lat: 35.0, lng: 80.0, dir: 200 },
  { lat: 35.5, lng: 85.0, dir: 195 },
  { lat: 34.0, lng: 90.0, dir: 220 },
];

const PILOT_NAMES = ["Wg Cdr Vivek", "Sqn Ldr Arora", "Flt Lt Rakesh", "Cmdr Singh", "Capt Menon", "Sq Ldr Das", "Wg Cdr Sharma", "Flt Lt Gupta", "Cp. Reddy", "Lt. Chawla"];
function getRandomPilot() { return PILOT_NAMES[Math.floor(Math.random() * PILOT_NAMES.length)]; }

let globalTick = 0;

function notifyEvent(entry: EventLogEntry) { eventCallbacks.forEach(cb => cb(entry)); }
function notifyMissiles() { missileCallbacks.forEach(cb => cb([...missiles])); }

// ─── Heading calculator ────────────────────────────────────────────────────
function headingTo(fromLat: number, fromLng: number, toLat: number, toLng: number): number {
  const dy = toLng - fromLng;
  const dx = fromLat - toLat;
  return (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
}

function spawnFriendly(callSign: string, model: AircraftModel, type: AircraftType, lat: number, lng: number, heading: number, speed: number, altitude = 25000) {
  const id = `BLU-${callSign}`;
  const isNaval = type === 'CARRIER' || type === 'DESTROYER' || type === 'FRIGATE' || type === 'SUBMARINE';
  const isStatic = isNaval || type === 'SAM_SITE' || type === 'ROCKET';
  friendlies.push({
    id, aircraftId: id, timestamp: new Date().toISOString(),
    callSign, type, model, latitude: lat, longitude: lng,
    altitude: type === 'SUBMARINE' ? -300 : altitude, speed, heading, fuelLevel: 100,
    status: isStatic ? 'STATIONARY' : 'PATROLLING',
    lockedHostileId: null,
    pilotName: isNaval ? 'AUTO-BRIDGE' : type === 'DRONE' || type === 'UAV' ? 'AI-CONTROL' : getRandomPilot()
  });
}

function spawnHostile(callSign: string, type: 'F-16' | 'JF-17' | 'DRONE' | 'BALLISTIC', lat: number, lng: number, direction: number, speed: number) {
  const id = `RED-${callSign}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const enemy: EnemyAircraft = {
    id, enemyId: id, type: type as any, enemyType: type as any,
    latitude: lat, longitude: lng,
    altitude: type === 'DRONE' ? 3000 : type === 'BALLISTIC' ? 50000 : 32000,
    speed, direction,
    heading: direction,
    threatLevel: type === 'BALLISTIC' ? 'CRITICAL' : type === 'DRONE' ? 'MEDIUM' : 'HIGH'
  };
  enemies.push(enemy);
  useEnemyStore.getState().updateEnemy(enemy);
}

// ─── Launch a missile from launcher to target ──────────────────────────────
function launchMissile(type: ActiveMissile['type'], launcherId: string, fromLat: number, fromLng: number, targetId: string, toLat: number, toLng: number) {
  const m: ActiveMissile = {
    id: `MSL-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    fromLat, fromLng, toLat, toLng,
    currentLat: fromLat, currentLng: fromLng,
    progress: 0, type, targetId, launcherId
  };
  missiles.push(m);
  notifyMissiles();
}

// ─── AUTO-DEFENSE: scramble/fire when enemy enters standoff perimeter ────────
function runAutoDefense() {
  enemies.forEach(e => {
    if (!useEnemyStore.getState().enemies.has(e.id)) return;
    if (lockedTargets.has(e.id)) return; // already handled

    // Check if enemy is inside any defense perimeter
    const inPerimeter = DEFENSE_PERIMETERS.some(p => Math.hypot(e.latitude - p.lat, e.longitude - p.lng) < p.radius);
    if (!inPerimeter) return;

    // 1. Try SAM engagement first
    const nearSAM = samSites.find(s => Math.hypot(e.latitude - s.lat, e.longitude - s.lng) < s.range + 1.5);
    if (nearSAM && Math.random() < 0.15) {
      launchMissile('SAM', nearSAM.id, nearSAM.lat, nearSAM.lng, e.id, e.latitude, e.longitude);
      lockedTargets.add(e.id);
      notifyEvent({ id: `adf-${globalTick}`, type: 'COMBAT', message: `AUTO-DEFENSE: ${nearSAM.id} launched SAM at ${e.enemyType} (${e.id.slice(0, 12)})`, timestamp: Date.now(), severity: 'CRITICAL' });
      return;
    }

    // 2. Try scramble available HAROP drone first (kamikaze)
    const harop = friendlies.find(f => f.model === 'HAROP' && !f.lockedHostileId && f.status !== 'DESTROYED');
    if (harop) {
      harop.lockedHostileId = e.id;
      harop.status = 'ENGAGING';
      lockedTargets.add(e.id);
      notifyEvent({ id: `hdr-${globalTick}`, type: 'COMBAT', message: `AUTO-DISPATCH: HAROP loitering munition vectored to ${e.enemyType}`, timestamp: Date.now(), severity: 'CRITICAL' });
      return;
    }

    // 3. Scramble nearest available fighter/interceptor
    let closestFriendly: AircraftTelemetry | null = null;
    let minDist = Infinity;
    friendlies.forEach(f => {
      if (f.lockedHostileId || f.status === 'STATIONARY' || f.type === 'SUBMARINE') return;
      const d = Math.hypot(f.latitude - e.latitude, f.longitude - e.longitude);
      if (d < minDist) { minDist = d; closestFriendly = f; }
    });

    if (closestFriendly) {
      (closestFriendly as AircraftTelemetry).lockedHostileId = e.id;
      (closestFriendly as AircraftTelemetry).status = 'ENGAGING';
      lockedTargets.add(e.id);
      notifyEvent({ id: `asc-${globalTick}`, type: 'COMBAT', message: `QRA SCRAMBLE: ${(closestFriendly as AircraftTelemetry).callSign} intercepting ${e.enemyType} inside ADIZ`, timestamp: Date.now(), severity: 'CRITICAL' });
    }
  });
}

function initializeSimulation() {
  friendlies.length = 0;
  enemies.length = 0;
  missiles.length = 0;
  samSites.length = 0;
  lockedTargets.clear();
  manualTargets.clear();

  // ─── NAVAL ASSETS ───
  spawnFriendly('VIKRAMADITYA', 'VIKRAMADITYA', 'CARRIER', 16.0, 68.0, 90, 30, 0);
  spawnFriendly('VISAKHAPATNAM', 'VISAKHAPATNAM', 'DESTROYER', 14.0, 85.0, 45, 30, 0);
  spawnFriendly('SHIVALIK', 'SHIVALIK', 'FRIGATE', 5.0, 78.0, 90, 40, 0);
  spawnFriendly('ARIHANT-1', 'INS_ARIHANT', 'SUBMARINE', 12.0, 70.0, 180, 20, 0);

  // ─── AIR ASSETS ───
  spawnFriendly('VPR-1', 'SU-30MKI', 'FIGHTER', AIRBASES[0].lat, AIRBASES[0].lng, 270, 900);
  spawnFriendly('VPR-2', 'SU-30MKI', 'FIGHTER', AIRBASES[2].lat, AIRBASES[2].lng, 240, 900);
  spawnFriendly('TJS-1', 'TEJAS', 'INTERCEPTOR', AIRBASES[10].lat, AIRBASES[10].lng, 315, 1100);
  spawnFriendly('RFL-1', 'RAFALE', 'FIGHTER', AIRBASES[13].lat, AIRBASES[13].lng, 200, 1200);

  // ─── DRONES & UAVs (Auto-defense assets) ───
  spawnFriendly('HAROP-1', 'HAROP', 'DRONE', AIRBASES[1].lat, AIRBASES[1].lng, 270, 600, 8000);
  spawnFriendly('HAROP-2', 'HAROP', 'DRONE', AIRBASES[9].lat, AIRBASES[9].lng, 300, 600, 8000);
  spawnFriendly('RUSTOM-1', 'RUSTOM_II', 'UAV', AIRBASES[3].lat, AIRBASES[3].lng, 90, 220, 6000);
  spawnFriendly('RUSTOM-2', 'RUSTOM_II', 'UAV', AIRBASES[4].lat, AIRBASES[4].lng, 180, 220, 6000);

  // ─── BRAHMOS SITES ───
  spawnFriendly('BRAHMOS-W', 'BRAHMOS_LAUNCHER', 'ROCKET', 30.5, 75.5, 0, 0, 0);
  spawnFriendly('BRAHMOS-N', 'BRAHMOS_LAUNCHER', 'ROCKET', 27.0, 77.0, 0, 0, 0);

  // ─── SAM SITES ───
  samSites.push({ id: 'AKASH-DELHI', lat: 28.6139, lng: 77.2090, range: 3.0, model: 'AKASH' });
  samSites.push({ id: 'AKASH-MUMBAI', lat: 19.0760, lng: 72.8777, range: 3.0, model: 'AKASH' });
  samSites.push({ id: 'AKASH-AMRITSAR', lat: 31.6, lng: 74.9, range: 2.5, model: 'AKASH' });
  samSites.push({ id: 'S400-DELHI', lat: 28.9, lng: 77.0, range: 5.0, model: 'S-400' });

  // Load stores
  friendlies.forEach(f => useAircraftStore.getState().updateTelemetry(f));
  enemies.forEach(e => useEnemyStore.getState().updateEnemy(e));

  // Seed initial enemies immediately
  const z0 = ENEMY_SPAWN_ZONES[0]; spawnHostile('INIT-F16-A', 'F-16', z0.lat, z0.lng, z0.dir, 0.8);
  const z1 = ENEMY_SPAWN_ZONES[1]; spawnHostile('INIT-JF17-A', 'JF-17', z1.lat, z1.lng, z1.dir, 0.7);
  const z4 = ENEMY_SPAWN_ZONES[4]; spawnHostile('INIT-DRN-1', 'DRONE', z4.lat + 0.3, z4.lng, z4.dir, 0.35);
  spawnHostile('INIT-DRN-2', 'DRONE', z4.lat - 0.3, z4.lng + 0.2, z4.dir + 10, 0.35);
}

const SPEED_FACTOR = 0.003;

function tickLoop() {
  globalTick++;

  // ─── ENEMY SPAWNING ───────────────────────────────────────
      if (globalTick % 170 === 0) {
        const z = ENEMY_SPAWN_ZONES[Math.floor(Math.random() * 4)];
        spawnHostile(`F16-${globalTick}`, 'F-16', z.lat + (Math.random() - 0.5), z.lng + (Math.random() - 0.5), z.dir, 0.8);
        notifyEvent({ id: `spn-${globalTick}`, type: 'ALERT', message: `RADAR CONTACT: Hostile F-16 track entering Western Sector`, timestamp: Date.now(), severity: 'CRITICAL' });
      }
      if (globalTick % 135 === 0) {
        const z = ENEMY_SPAWN_ZONES[Math.floor(Math.random() * 4)];
        spawnHostile(`JF17-${globalTick}`, 'JF-17', z.lat + (Math.random() - 0.5), z.lng + (Math.random() - 0.5), z.dir + 10, 0.7);
        notifyEvent({ id: `spn2-${globalTick}`, type: 'ALERT', message: `RADAR CONTACT: Hostile JF-17 track inbound`, timestamp: Date.now(), severity: 'CRITICAL' });
      }
      if (globalTick % 300 === 0) {
        const z = ENEMY_SPAWN_ZONES[Math.floor(Math.random() * ENEMY_SPAWN_ZONES.length)];
        const swarmSize = 3 + Math.floor(Math.random() * 3);
        for (let i = 0; i < swarmSize; i++) {
          spawnHostile(`DRN-${globalTick}-${i}`, 'DRONE', z.lat + (Math.random() - 0.5) * 0.8, z.lng + (Math.random() - 0.5) * 0.8, z.dir + (Math.random() - 0.5) * 20, 0.35);
        }
        notifyEvent({ id: `drn-${globalTick}`, type: 'ALERT', message: `UAS SWARM ALERT: ${swarmSize} hostile unmanned tracks detected`, timestamp: Date.now(), severity: 'CRITICAL' });
      }

      // ─── AUTO-DEFENSE ─────────────────────────────────────────
      if (globalTick % 8 === 0) runAutoDefense();

      // ─── PROCESS MISSILES ────────────────────────────────────
      const toRemoveMissiles: string[] = [];
      missiles.forEach(m => {
        m.progress += 0.025; // speed of missile travel
        m.currentLat = m.fromLat + (m.toLat - m.fromLat) * m.progress;
        m.currentLng = m.fromLng + (m.toLng - m.fromLng) * m.progress;

        if (m.progress >= 1.0) {
          toRemoveMissiles.push(m.id);
          // Hit check
          const tgt = useEnemyStore.getState().enemies.get(m.targetId);
          if (tgt) {
            notifyEvent({ id: `hit-${m.id}`, type: 'COMBAT', message: `${m.type} IMPACT: ${tgt.enemyType} (${m.targetId.slice(0, 12)}) neutralized`, timestamp: Date.now(), severity: 'INFO' });
            useEnemyStore.getState().removeEnemy(m.targetId);
            lockedTargets.delete(m.targetId);
            manualTargets.delete(m.targetId);
          }
        }
      });
      toRemoveMissiles.forEach(id => { const i = missiles.findIndex(m => m.id === id); if (i !== -1) missiles.splice(i, 1); });
      if (toRemoveMissiles.length > 0) notifyMissiles();

      // ─── PROCESS HOSTILES ─────────────────────────────────────
      const toRemoveEnemies: string[] = [];
      enemies.forEach(e => {
        if (!useEnemyStore.getState().enemies.has(e.id)) return;

        // Steer toward India interior
        const targetLat = 22.0 + (Math.random() - 0.5) * 4;
        const targetLng = 77.0 + (Math.random() - 0.5) * 4;
        const steerAngle = headingTo(e.latitude, e.longitude, targetLat, targetLng);
        const angleDiff = ((steerAngle - e.direction + 540) % 360) - 180;
        e.direction = (e.direction + angleDiff * 0.04 + 360) % 360;
        e.heading = e.direction; // face direction of travel

        const spd = (e.speed > 0 ? e.speed : 0.5) * SPEED_FACTOR;
        const rad = (e.direction * Math.PI) / 180;
        e.latitude -= Math.cos(rad) * spd;
        e.longitude += Math.sin(rad) * spd;

        if (e.latitude < 6 || e.latitude > 38 || e.longitude < 62 || e.longitude > 98) {
          toRemoveEnemies.push(e.id);
          return;
        }

        useEnemyStore.getState().updateEnemy(e);

        // Prediction path for enemy
        const path = [];
        let rLat = e.latitude, rLng = e.longitude;
        for (let i = 0; i < 6; i++) {
          rLat -= Math.cos(rad) * spd * 12;
          rLng += Math.sin(rad) * spd * 12;
          path.push({ latitude: rLat, longitude: rLng, altitude: e.altitude, timestamp: new Date().toISOString() as any });
        }
        useEnemyStore.getState().updatePrediction(e.id, path);

        // SAM range auto-fire
        samSites.forEach(sam => {
          const dist = Math.hypot(e.latitude - sam.lat, e.longitude - sam.lng);
          if (dist < sam.range && !lockedTargets.has(e.id) && Math.random() < 0.03) {
            launchMissile('SAM', sam.id, sam.lat, sam.lng, e.id, e.latitude, e.longitude);
            lockedTargets.add(e.id);
            notifyEvent({ id: `sam-${globalTick}`, type: 'COMBAT', message: `${sam.id} (${sam.model}) engaged ${e.enemyType} track`, timestamp: Date.now(), severity: 'INFO' });
          }
        });
      });
      toRemoveEnemies.forEach(id => {
        useEnemyStore.getState().removeEnemy(id);
        const i = enemies.findIndex(e => e.id === id);
        if (i !== -1) enemies.splice(i, 1);
      });

      // ─── PROCESS FRIENDLIES ──────────────────────────────────
      friendlies.forEach(f => {
        if (f.status === 'STATIONARY') { useAircraftStore.getState().updateTelemetry(f); return; }

        let currentSpeed = f.speed;
        stormRegions.forEach(storm => {
          if (Math.hypot(f.latitude - storm.lat, f.longitude - storm.lng) < storm.radius) currentSpeed *= 0.3;
        });

        if (f.type !== 'SUBMARINE') {
          if (!f.lockedHostileId && globalTick > 20) {
            // Find closest unlocked enemy
            let tgt: EnemyAircraft | undefined;
            let minD = Infinity;
            enemies.forEach(e => {
              if (useEnemyStore.getState().enemies.has(e.id) && !lockedTargets.has(e.id)) {
                const d = Math.hypot(f.latitude - e.latitude, f.longitude - e.longitude);
                if (d < minD) { minD = d; tgt = e; }
              }
            });
            // Only auto-engage if within 8 degrees (standoff range)
            if (tgt && minD < 8) {
              f.lockedHostileId = tgt.id;
              f.status = 'ENGAGING';
              lockedTargets.add(tgt.id);
              notifyEvent({ id: `lck-${f.id}-${globalTick}`, type: 'MISSION', message: `${f.callSign} locked ${tgt.enemyType} (${tgt.id.slice(0, 12)})`, timestamp: Date.now(), severity: 'INFO' });
            }
          }

          if (f.lockedHostileId) {
            const tgtStore = useEnemyStore.getState().enemies.get(f.lockedHostileId);
            if (!tgtStore) {
              lockedTargets.delete(f.lockedHostileId);
              manualTargets.delete(f.lockedHostileId);
              f.lockedHostileId = null;
              f.status = 'PATROLLING';
            } else {
              // Face toward enemy
              f.heading = headingTo(f.latitude, f.longitude, tgtStore.latitude, tgtStore.longitude);
              const dist = Math.hypot(f.latitude - tgtStore.latitude, f.longitude - tgtStore.longitude);

              // Fire missile when close enough
              if (dist < 3.0 && Math.random() < 0.04) {
                const mType = f.model === 'HAROP' ? 'HAROP' : f.model === 'BRAHMOS_LAUNCHER' ? 'BRAHMOS' : 'AAM';
                launchMissile(mType, f.id ?? f.aircraftId, f.latitude, f.longitude, tgtStore.id, tgtStore.latitude, tgtStore.longitude);
                notifyEvent({ id: `msl-${globalTick}`, type: 'COMBAT', message: `${f.callSign} launched ${mType} at ${tgtStore.enemyType}`, timestamp: Date.now(), severity: 'INFO' });
                // HAROP does kamikaze — destroy self
                if (f.model === 'HAROP') {
                  f.status = 'DESTROYED';
                  lockedTargets.delete(f.lockedHostileId);
                  f.lockedHostileId = null;
                  notifyEvent({ id: `hkm-${globalTick}`, type: 'COMBAT', message: `HAROP ${f.callSign} terminal strike executed`, timestamp: Date.now(), severity: 'INFO' });
                }
              }
            }
          }
        }

        // Move
        if (f.status !== 'DESTROYED') {
          const rad = (f.heading * Math.PI) / 180;
          const spd = (currentSpeed / 1000) * SPEED_FACTOR;
          f.latitude += Math.cos(rad) * spd;
          f.longitude += Math.sin(rad) * spd;

          // Reverse if out of bounds and no target
          if (!f.lockedHostileId && (f.latitude > 36 || f.latitude < 5 || f.longitude > 97 || f.longitude < 65)) {
            f.heading = (f.heading + 180) % 360;
          }
        }

        useAircraftStore.getState().updateTelemetry({ ...f, timestamp: new Date().toISOString() });
      });

  // Notify missile state every tick
  if (missiles.length > 0) notifyMissiles();
}

export const websocketService = {
  connect: (wsUrl: string) => {
    if (active) return;
    active = true;
    const mode = useSystemStore.getState().dataMode;

    if (mode === 'live') {
      try {
        stompClient = new Client({
          webSocketFactory: () => new SockJS(wsUrl),
          reconnectDelay: 5000,
          onConnect: () => {
            useSystemStore.getState().setLiveBackendStatus('ONLINE');
            notifyEvent({
              id: `ws-ok-${Date.now()}`,
              type: 'SYSTEM',
              message: `STOMP stream connected to ${wsUrl}`,
              timestamp: Date.now(),
              severity: 'INFO',
            });
            stompClient?.subscribe('/topic/airspace', (msg) => {
              const payload = JSON.parse(msg.body);
              if (Array.isArray(payload)) {
                payload.forEach((t) => useAircraftStore.getState().updateTelemetry(t));
              } else {
                useAircraftStore.getState().updateTelemetry(payload);
              }
            });
            stompClient?.subscribe('/topic/threats', (msg) => {
              const payload = JSON.parse(msg.body);
              if (Array.isArray(payload)) {
                payload.forEach((e) => useEnemyStore.getState().updateEnemy(e));
              } else {
                useEnemyStore.getState().updateEnemy(payload);
              }
            });
            stompClient?.subscribe('/topic/missions', (msg) => {
              const payload = JSON.parse(msg.body);
              useMissionStore.getState().updateMission(payload);
            });
            stompClient?.subscribe('/topic/combat', (msg) => {
              const payload = JSON.parse(msg.body);
              notifyEvent({
                id: `cmb-${Date.now()}`,
                type: 'COMBAT',
                message: `COMBAT EVENT: ${payload.eventType} (${payload.aircraftId ?? ''} -> ${payload.enemyId ?? ''})`,
                timestamp: Date.now(),
                severity: payload.eventType === 'INTERCEPTION_FAILED' ? 'WARNING' : 'INFO',
              });
            });
          },
          onStompError: () => {
            useSystemStore.getState().setLiveBackendStatus('UNREACHABLE');
            notifyEvent({
              id: `ws-err-${Date.now()}`,
              type: 'ALERT',
              message: 'STOMP gateway unreachable. Switch to SIM mode or start backend services.',
              timestamp: Date.now(),
              severity: 'WARNING',
            });
          },
          onWebSocketError: () => {
            useSystemStore.getState().setLiveBackendStatus('UNREACHABLE');
          },
        });
        stompClient.activate();
      } catch {
        useSystemStore.getState().setLiveBackendStatus('UNREACHABLE');
      }
      return;
    }

    initializeSimulation();
    if (!simInterval) simInterval = window.setInterval(tickLoop, 150);
  },

  disconnect: () => {
    active = false;
    if (simInterval) { clearInterval(simInterval); simInterval = null; }
    if (stompClient) { stompClient.deactivate(); stompClient = null; }
  },

  emitEvent: (entry: EventLogEntry) => {
    notifyEvent(entry);
  },

  pause: () => {
    if (simInterval) {
      clearInterval(simInterval);
      simInterval = null;
    }
  },

  resume: () => {
    if (active && !simInterval) {
      simInterval = window.setInterval(tickLoop, 150);
    }
  },

  reset: () => {
    globalTick = 0;
    missiles.length = 0;
    notifyMissiles();
    // Clear Zustand stores
    useAircraftStore.getState().clearAll();
    useEnemyStore.getState().enemies.forEach(e => useEnemyStore.getState().removeEnemy(e.id));
    useEnemyStore.getState().predictions.clear();
    
    initializeSimulation();
  },

  onEvent: (callback: EventCallback) => {
    eventCallbacks.push(callback);
    return () => { eventCallbacks = eventCallbacks.filter(cb => cb !== callback); };
  },

  onMissiles: (callback: MissileCallback) => {
    missileCallbacks.push(callback);
    return () => { missileCallbacks = missileCallbacks.filter(cb => cb !== callback); };
  },

  isConnected: () => active,

  targetEnemy: (enemyId: string) => {
    manualTargets.add(enemyId);
    const tgt = enemies.find(e => e.id === enemyId);
    if (!tgt) return;
    // Prioritize: BRAHMOS if available, else nearest fighter
    const brahmos = friendlies.find(f => f.model === 'BRAHMOS_LAUNCHER' && !f.lockedHostileId);
    if (brahmos) {
      launchMissile('BRAHMOS', brahmos.id ?? brahmos.aircraftId, brahmos.latitude, brahmos.longitude, tgt.id, tgt.latitude, tgt.longitude);
      lockedTargets.add(enemyId);
      notifyEvent({ id: `bh-${Date.now()}`, type: 'COMBAT', message: `MANUAL FIRE: BrahMos launched at ${tgt.enemyType} (${tgt.id.slice(0, 12)})`, timestamp: Date.now(), severity: 'CRITICAL' });
      return;
    }
    let available: AircraftTelemetry | null = null;
    let minD = Infinity;
    friendlies.forEach(f => {
      if (f.lockedHostileId || f.status === 'STATIONARY' || f.type === 'SUBMARINE') return;
      const d = Math.hypot(f.latitude - tgt.latitude, f.longitude - tgt.longitude);
      if (d < minD) { minD = d; available = f; }
    });
    if (available) {
      (available as AircraftTelemetry).lockedHostileId = tgt.id;
      (available as AircraftTelemetry).status = 'ENGAGING';
      lockedTargets.add(tgt.id);
      notifyEvent({ id: `mnt-${Date.now()}`, type: 'MISSION', message: `MANUAL VECTOR: ${(available as AircraftTelemetry).callSign} assigned to ${tgt.enemyType}`, timestamp: Date.now(), severity: 'INFO' });
    } else {
      notifyEvent({ id: `mnt-${Date.now()}`, type: 'ALERT', message: `All interceptors tasked; SAM & BrahMos batteries on standby`, timestamp: Date.now(), severity: 'CRITICAL' });
    }
  },

  deployAsset: (kind: AircraftModel, reqLat: number, reqLng: number) => {
    if (kind === 'AKASH_SAM') {
      const id = `AKASH-${samSites.length + 1}`;
      samSites.push({ id, lat: reqLat, lng: reqLng, range: 2.5, model: 'AKASH' });
      notifyEvent({ id: `dpl-${Date.now()}`, type: 'MISSION', message: `DEPLOYED: AKASH SAM battery ${id} at ${reqLat.toFixed(2)}N, ${reqLng.toFixed(2)}E`, timestamp: Date.now(), severity: 'INFO' });
      return;
    }
    if (kind === 'BRAHMOS_LAUNCHER') {
      spawnFriendly(`BRAHMOS-${friendlies.length}`, kind, 'ROCKET', reqLat, reqLng, 0, 0);
      notifyEvent({ id: `dpl-${Date.now()}`, type: 'MISSION', message: `DEPLOYED: BrahMos battery at ${reqLat.toFixed(2)}N, ${reqLng.toFixed(2)}E`, timestamp: Date.now(), severity: 'INFO' });
      return;
    }
    if (kind === 'HAROP') {
      spawnFriendly(`HAROP-${friendlies.length}`, kind, 'DRONE', reqLat, reqLng, Math.random() * 360, 600, 8000);
      notifyEvent({ id: `dpl-${Date.now()}`, type: 'MISSION', message: `LAUNCHED: HAROP loitering munition at ${reqLat.toFixed(2)}N, ${reqLng.toFixed(2)}E`, timestamp: Date.now(), severity: 'INFO' });
      return;
    }
    if (kind === 'RUSTOM_II') {
      spawnFriendly(`RUSTOM-${friendlies.length}`, kind, 'UAV', reqLat, reqLng, Math.random() * 360, 220, 6000);
      notifyEvent({ id: `dpl-${Date.now()}`, type: 'MISSION', message: `DEPLOYED: Rustom-II ISR UAV on sector patrol`, timestamp: Date.now(), severity: 'INFO' });
      return;
    }
    if (kind === 'INS_ARIHANT') {
      spawnFriendly(`ARIHANT-${friendlies.length + 1}`, kind, 'SUBMARINE', reqLat, reqLng, 180, 20);
      notifyEvent({ id: `dpl-${Date.now()}`, type: 'MISSION', message: `TASKED: Subsurface asset positioned at ${reqLat.toFixed(2)}N, ${reqLng.toFixed(2)}E`, timestamp: Date.now(), severity: 'INFO' });
      return;
    }
    if (kind === 'VIKRAMADITYA') {
      spawnFriendly(`CVBG-${friendlies.length + 1}`, kind, 'CARRIER', reqLat, reqLng, 90, 30);
      notifyEvent({ id: `dpl-${Date.now()}`, type: 'MISSION', message: `TASKED: Carrier Strike Group deployed to maritime sector`, timestamp: Date.now(), severity: 'INFO' });
      return;
    }

    let closestBase = AIRBASES[0]; let minD = Infinity;
    AIRBASES.forEach(base => { const d = Math.hypot(base.lat - reqLat, base.lng - reqLng); if (d < minD) { minD = d; closestBase = base; } });
    const speed = kind === 'SU-30MKI' ? 900 : kind === 'TEJAS' ? 1100 : 1200;
    spawnFriendly(`DPLY-${friendlies.length + 1}`, kind, 'FIGHTER', closestBase.lat, closestBase.lng, Math.random() * 360, speed);
    notifyEvent({ id: `dpl-${Date.now()}`, type: 'MISSION', message: `SCRAMBLED: ${kind} launched from ${closestBase.name}`, timestamp: Date.now(), severity: 'INFO' });
  },

  getDynamicSAMs: () => samSites,
  getActiveMissiles: () => [...missiles],
};
