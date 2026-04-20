import { useAircraftStore } from '../store/aircraftStore';
import { useEnemyStore } from '../store/enemyStore';
import { useMissionStore } from '../store/missionStore';
import { AircraftTelemetry, EnemyAircraft, Mission, CombatEvent, EventLogEntry, AircraftModel, AircraftType } from '../types/types';

type EventCallback = (entry: EventLogEntry) => void;

let eventCallbacks: EventCallback[] = [];
let simInterval: number | null = null;
let active = false;

const lockedTargets = new Set<string>();

const friendlies: AircraftTelemetry[] = [];
const enemies: EnemyAircraft[] = [];
const samSites: { id: string; lat: number; lng: number; range: number }[] = [];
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

const PILOT_NAMES = ["Wg Cdr Vivek", "Sqn Ldr Arora", "Flt Lt Rakesh", "Cmdr Singh", "Capt Menon", "Sq Ldr Das", "Wg Cdr Sharma", "Flt Lt Gupta", "Cp. Reddy", "Lt. Chawla"];
function getRandomPilot() { return PILOT_NAMES[Math.floor(Math.random() * PILOT_NAMES.length)]; }

let globalTick = 0;

function notifyEvent(entry: EventLogEntry) {
  eventCallbacks.forEach(cb => cb(entry));
}

// Helper to spawn specifics
function spawnFriendly(callSign: string, model: AircraftModel, type: AircraftType, lat: number, lng: number, heading: number, speed: number, altitude=25000) {
  const id = `BLU-${callSign}`;
  const isNaval = type === 'CARRIER' || type === 'DESTROYER' || type === 'FRIGATE' || type === 'SUBMARINE';
  friendlies.push({
    id, aircraftId: id, timestamp: new Date().toISOString(),
    callSign, type, model, latitude: lat, longitude: lng,
    altitude: type === 'SUBMARINE' ? -300 : altitude, speed, heading, fuelLevel: 100, 
    status: isNaval || type === 'SAM_SITE' ? 'STATIONARY' : 'PATROLLING',
    lockedHostileId: null,
    pilotName: isNaval ? 'AUTO-BRIDGE' : getRandomPilot()
  });
}

function spawnHostile(callSign: string, type: 'F-16' | 'JF-17' | 'DRONE', lat: number, lng: number, direction: number, speed: number) {
  const id = `RED-${callSign}`;
  enemies.push({
    id, enemyId: id, type, enemyType: type,
    latitude: lat, longitude: lng, altitude: type==='DRONE'? 5000 : 35000, 
    speed, direction, threatLevel: type === 'DRONE' ? 'MEDIUM' : 'HIGH'
  });
}

function initializeSimulation() {
  friendlies.length = 0;
  enemies.length = 0;
  samSites.length = 0;
  lockedTargets.clear();

  // ─── NAVAL ASSETS ───
  spawnFriendly('VIKRAMADITYA', 'VIKRAMADITYA', 'CARRIER', 16.0, 68.0, 45, 30, 0); 
  spawnFriendly('VISAKHAPATNAM', 'VISAKHAPATNAM', 'DESTROYER', 14.0, 85.0, 45, 30, 0);
  spawnFriendly('SHIVALIK', 'SHIVALIK', 'FRIGATE', 5.0, 78.0, 90, 40, 0);
  spawnFriendly('ARIHANT-1', 'INS_ARIHANT', 'SUBMARINE', 12.0, 70.0, 180, 20, 0);

  // ─── AIR ASSETS (Spawn explicitly at Airbases) ───
  spawnFriendly('VPR-1', 'SU-30MKI', 'FIGHTER', AIRBASES[0].lat, AIRBASES[0].lng, 180, 900);
  spawnFriendly('VPR-2', 'SU-30MKI', 'FIGHTER', AIRBASES[2].lat, AIRBASES[2].lng, 180, 900);
  spawnFriendly('TJS-1', 'TEJAS', 'INTERCEPTOR', AIRBASES[10].lat, AIRBASES[10].lng, 270, 1100);
  spawnFriendly('RFL-1', 'RAFALE', 'FIGHTER', AIRBASES[13].lat, AIRBASES[13].lng, 315, 1200);

  // ─── SAM SITES ───
  samSites.push({ id: 'SAM-DELHI', lat: 28.6139, lng: 77.2090, range: 2.5 });
  samSites.push({ id: 'SAM-MUMBAI', lat: 19.0760, lng: 72.8777, range: 2.5 });

  // Initial Store Load
  friendlies.forEach(f => useAircraftStore.getState().updateTelemetry(f));
  enemies.forEach(e => useEnemyStore.getState().updateEnemy(e));
}

export const websocketService = {
  connect: (wsUrl: string) => {
    if (active) return;
    active = true;
    console.log('[TRINETRA ADVANCED RTS SYSTEM] Connected');

    initializeSimulation();

    simInterval = window.setInterval(() => {
      globalTick++;

      // Aggressive Enemy auto-spawner (Every 40 ticks = 6 seconds)
      if (globalTick % 50 === 0) {
        spawnHostile(`F16-WAVE-${globalTick}`, 'F-16', 33.0 + Math.random(), 72.0 + Math.random()*2, 135, 1000);
      }
      if (globalTick % 80 === 0) {
        spawnHostile(`JF17-ATK-${globalTick}`, 'JF-17', 29.0 + Math.random(), 69.0 + Math.random(), 100, 950);
      }
      if (globalTick % 100 === 0) {
        // Massive drone swarm injections
        const droneGroupLat = 26.0 + Math.random()*2;
        const droneGroupLng = 67.0 + Math.random();
        for(let i=0; i<4; i++) spawnHostile(`DRN-SWRM-${globalTick}-${i}`, 'DRONE', droneGroupLat + Math.random()*0.4, droneGroupLng + Math.random()*0.4, 90, 400);
      }

      // ─── PROCESS HOSTILES ───
      enemies.forEach((e) => {
        if (!useEnemyStore.getState().enemies.has(e.id)) return;
        
        const isDrone = e.type === 'DRONE';
        const rad = (e.direction * Math.PI) / 180;
        const normalizedSpeed = e.speed / 100000;
        
        e.latitude -= Math.cos(rad) * normalizedSpeed * 2;
        e.longitude += Math.sin(rad) * normalizedSpeed * 2; 

        // Bounce
        if (e.latitude < 10 || e.longitude > 90) e.direction = (e.direction + 180) % 360;

        useEnemyStore.getState().updateEnemy(e);
        
        // Predict trajectory
        const path = [];
        let rLat = e.latitude;
        let rLng = e.longitude;
        for(let i=0; i<6; i++) {
          rLat -= Math.cos(rad) * normalizedSpeed * 15;
          rLng += Math.sin(rad) * normalizedSpeed * 15;
          path.push({ latitude: rLat, longitude: rLng, altitude: e.altitude, timestamp: new Date().toISOString() as any });
        }
        useEnemyStore.getState().updatePrediction(e.id, path);

        // Ground SAM Engagements
        samSites.forEach(sam => {
          const dist = Math.hypot(e.latitude - sam.lat, e.longitude - sam.lng);
          if (dist < sam.range) { 
            if (Math.random() < 0.05) { 
              notifyEvent({ id: `sam-${globalTick}`, type: 'COMBAT', message: `💥 AUTO-FIRE: ${sam.id} neutralized ${e.id}!`, timestamp: Date.now(), severity: 'INFO' });
              useEnemyStore.getState().removeEnemy(e.id);
            }
          }
        });
      });

      // ─── PROCESS FRIENDLIES (INTERCEPTION & WEATHER) ───
      friendlies.forEach(f => {
        if(f.status === 'STATIONARY') {
          useAircraftStore.getState().updateTelemetry(f);
          return;
        }

        let currentSpeed = f.speed;

        // Weather Dynamics
        stormRegions.forEach(storm => {
          if (Math.hypot(f.latitude - storm.lat, f.longitude - storm.lng) < storm.radius) {
            currentSpeed *= 0.3; 
          }
        });

        // Intercept Logic (1-to-1 Locks)
        if (f.type !== 'BOMBER' && f.type !== 'AWACS' && f.type !== 'SUBMARINE') {
          if (!f.lockedHostileId && globalTick > 20) {
            const tgt = enemies.find(e => useEnemyStore.getState().enemies.has(e.id) && !lockedTargets.has(e.id));
            if (tgt) {
              f.lockedHostileId = tgt.id;
              f.status = 'ENGAGING';
              lockedTargets.add(tgt.id);
              notifyEvent({ id: `lck-${f.id}-${globalTick}`, type: 'MISSION', message: `🎯 LOCK ACQUIRED: ${f.callSign} (${f.pilotName}) engaging ${tgt.id}.`, timestamp: Date.now(), severity: 'INFO' });
            }
          }

          if (f.lockedHostileId) {
            const tgtStore = useEnemyStore.getState().enemies.get(f.lockedHostileId);
            if (!tgtStore) {
              lockedTargets.delete(f.lockedHostileId);
              f.lockedHostileId = null;
              f.status = 'PATROLLING';
            } else {
              const dy = tgtStore.longitude - f.longitude;
              const dx = f.latitude - tgtStore.latitude; 
              f.heading = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;

              const dist = Math.hypot(f.latitude - tgtStore.latitude, f.longitude - tgtStore.longitude);
              if (dist < 0.5 && Math.random() < 0.1) {
                notifyEvent({ id: `kll-${f.id}-${globalTick}`, type: 'COMBAT', message: `💥 AIR-TO-AIR: ${f.callSign} splashed ${tgtStore.id}!`, timestamp: Date.now(), severity: 'INFO' });
                useEnemyStore.getState().removeEnemy(tgtStore.id);
                lockedTargets.delete(tgtStore.id);
                f.lockedHostileId = null;
                f.status = 'PATROLLING';
              }
            }
          }
        }

        // Move
        const rad = (f.heading * Math.PI) / 180;
        const speedMultiplier = currentSpeed / 100000;
        f.latitude += Math.cos(rad) * speedMultiplier * 2;
        f.longitude += Math.sin(rad) * speedMultiplier * 2;
        
        if (!f.lockedHostileId && (f.latitude > 35 || f.latitude < 5 || f.longitude > 97 || f.longitude < 68)) {
          f.heading = (f.heading + 180) % 360;
        }
        
        // Friendly Prediction Logic (Forward path)
        const fPath = [];
        let frLat = f.latitude;
        let frLng = f.longitude;
        for(let i=0; i<6; i++) {
          frLat += Math.cos(rad) * speedMultiplier * 20;
          frLng += Math.sin(rad) * speedMultiplier * 20;
          fPath.push({ latitude: frLat, longitude: frLng, altitude: f.altitude, timestamp: new Date().toISOString() as any });
        }

        // Extend update to push to aircraft custom prediction if we wanted. (Using Redux/Zustand is complex for friendlies without changing state. To keep it simple, we don't store friendly paths unless we really want to. The request said "predicted flight part shoild also be there". Wait, the Map can just draw a leading SVG line if we pass speed/heading! We don't need to put it in state.)
        
        useAircraftStore.getState().updateTelemetry({...f, timestamp: new Date().toISOString()});
      });

    }, 150);
  },

  disconnect: () => {
    active = false;
    if (simInterval) clearInterval(simInterval);
  },

  onEvent: (callback: EventCallback) => {
    eventCallbacks.push(callback);
    return () => { eventCallbacks = eventCallbacks.filter(cb => cb !== callback); };
  },

  isConnected: () => active,

  deployAsset: (kind: AircraftModel, reqLat: number, reqLng: number) => {
    if (kind === 'AKASH_SAM') {
        const id = `SAM-B${samSites.length + 1}`;
        samSites.push({ id, lat: reqLat, lng: reqLng, range: 2.0 });
        notifyEvent({ id: `dpl-${Date.now()}`, type: 'MISSION', message: `✅ COMM: Air Defense deployed directly at sector ${reqLat.toFixed(2)}, ${reqLng.toFixed(2)}`, timestamp: Date.now(), severity: 'INFO' });
        return;
    } 
    
    if (kind === 'INS_ARIHANT') {
        spawnFriendly(`ARIHANT-${friendlies.length+1}`, kind, 'SUBMARINE', reqLat, reqLng, 180, 20);
        notifyEvent({ id: `dpl-${Date.now()}`, type: 'MISSION', message: `✅ COMM: Naval Submarine Command issued for insertion at ${reqLat.toFixed(2)}, ${reqLng.toFixed(2)}`, timestamp: Date.now(), severity: 'INFO' });
        return;
    }

    if (kind === 'VIKRAMADITYA') {
        // Snap to nearest Naval base or allow free ocean drop
        spawnFriendly(`CVBG-${friendlies.length+1}`, kind, 'CARRIER', reqLat, reqLng, 90, 30);
        notifyEvent({ id: `dpl-${Date.now()}`, type: 'MISSION', message: `✅ COMM: Carrier Strike Group deployed at ${reqLat.toFixed(2)}, ${reqLng.toFixed(2)}`, timestamp: Date.now(), severity: 'INFO' });
        return;
    }
    
    // Nearest Airbase Snap calculation
    let closestBase = AIRBASES[0];
    let minD = Infinity;
    AIRBASES.forEach(base => {
        const d = Math.hypot(base.lat - reqLat, base.lng - reqLng);
        if (d < minD) { minD = d; closestBase = base; }
    });

    const speed = kind === 'SU-30MKI' ? 900 : kind === 'TEJAS' ? 1100 : kind === 'RAFALE' ? 1200 : 0;
    spawnFriendly(`DPLY-${friendlies.length+1}`, kind, 'FIGHTER', closestBase.lat, closestBase.lng, Math.random()*360, speed);
    
    notifyEvent({ id: `dpl-${Date.now()}`, type: 'MISSION', message: `✅ COMM: Ground Command triggered scramble. ${kind} launched from ${closestBase.name}!`, timestamp: Date.now(), severity: 'INFO' });
  },

  getDynamicSAMs: () => samSites
};
