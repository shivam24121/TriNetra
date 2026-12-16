import React, { useEffect, useRef, useState } from 'react';
import { useAircraftStore } from '../store/aircraftStore';
import { useEnemyStore } from '../store/enemyStore';
import { ActiveMissile } from '../types/types';
import { AIRBASES, NAVAL_BASES, websocketService } from '../services/websocketService';

(window as any).__trinetraTargetEnemy = (id: string) => {
  websocketService.targetEnemy(id);
};

const L = (window as any).L;
const FRIENDLY_COLOR = '#00d4ff';
const ENEMY_COLOR = '#ff2244';

interface AirspaceMapProps {
  onAircraftSelect: (id: string | null) => void;
}

export const AirspaceMap: React.FC<AirspaceMapProps> = ({ onAircraftSelect }) => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const aircraftMarkers = useRef<Map<string, any>>(new Map());
  const enemyMarkers = useRef<Map<string, any>>(new Map());
  const predictionLines = useRef<Map<string, any>>(new Map());
  const friendlyPathLines = useRef<Map<string, any>>(new Map());
  const missileMarkers = useRef<Map<string, any>>(new Map());
  const missileTrails = useRef<Map<string, any>>(new Map());
  const samCircles = useRef<Map<string, any>>(new Map());
  const initialized = useRef(false);
  const [activeMissiles, setActiveMissiles] = useState<ActiveMissile[]>([]);

  const aircraft = useAircraftStore(s => s.aircraft);
  const enemies = useEnemyStore(s => s.enemies);
  const predictions = useEnemyStore(s => s.predictions);

  // Subscribe to missile updates
  useEffect(() => {
    const unsub = websocketService.onMissiles(ms => setActiveMissiles([...ms]));
    return () => unsub();
  }, []);

  // Init map
  useEffect(() => {
    if (!mapContainer.current || initialized.current) return;
    initialized.current = true;

    map.current = L.map(mapContainer.current, {
      center: [25.0, 78.0], zoom: 5,
      zoomControl: false, attributionControl: false
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      className: 'trinetra-dark-tiles'
    }).addTo(map.current);

    // Radar coverage circles
    const radars = [
      { lat: 28.6139, lng: 77.2090, r: 450 }, { lat: 19.0760, lng: 72.8777, r: 380 },
      { lat: 31.6, lng: 74.9, r: 350 }, { lat: 13.08, lng: 80.27, r: 320 }
    ];
    radars.forEach(r => {
      L.circle([r.lat, r.lng], {
        radius: r.r * 1000, color: '#00ff80', weight: 0.8, opacity: 0.25,
        dashArray: '4,4', fillColor: '#00ff80', fillOpacity: 0.02
      }).addTo(map.current);
    });

    // Defense perimeter rings (red)
    [
      { lat: 28.6, lng: 77.2, r: 4.0 }, { lat: 19.0, lng: 72.8, r: 4.0 },
      { lat: 31.6, lng: 74.9, r: 3.5 }, { lat: 26.9, lng: 70.9, r: 3.5 },
    ].forEach(p => {
      L.circle([p.lat, p.lng], {
        radius: p.r * 111320, color: '#ff2244', weight: 0.8, opacity: 0.2,
        dashArray: '6, 4', fillColor: '#ff2244', fillOpacity: 0.02
      }).addTo(map.current);
    });

    // AIRBASES — detailed runway icon
    AIRBASES.forEach(base => {
      const iconHtml = `<div style="text-align:center;font-family:monospace;font-size:7px;color:#00ff80;opacity:0.85;line-height:1.2">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#00ff80">
          <rect x="9" y="1" width="2" height="18" fill="rgba(0,255,128,0.15)" stroke-width="0.8"/>
          <line x1="10" y1="3" x2="10" y2="7" stroke-width="1.2"/>
          <line x1="10" y1="10" x2="10" y2="14" stroke-width="1.2"/>
          <line x1="4" y1="9" x2="16" y2="9" stroke-width="0.8" stroke-dasharray="2,2"/>
          <circle cx="10" cy="10" r="7" stroke-dasharray="2,2" stroke-width="0.5" opacity="0.5"/>
        </svg><div style="margin-top:2px;font-size:6px">${base.name.replace(' AFS','')}</div></div>`;
      const popupHtml = `<div style="font-family:monospace;font-size:11px;background:#0b121b;color:#e2e8f0;padding:10px 12px;border:1px solid rgba(16,185,129,0.35);border-radius:6px;min-width:175px">
        <div style="font-size:12px;font-weight:700;letter-spacing:1px;color:#10b981;margin-bottom:6px">${base.name.toUpperCase()}</div>
        <div style="border-top:1px solid rgba(148,163,184,0.16);padding-top:6px;display:grid;gap:3px">
          <div>FIGHTER WING: <b>${base.inv?.FIGHTER || 0}</b></div>
          <div>TRANSPORT: <b>${base.inv?.TRANSPORT || 0}</b></div>
          <div>CAPACITY: <b>${base.capacity || 0}</b></div>
        </div>
        <div style="border-top:1px solid rgba(148,163,184,0.16);margin-top:6px;padding-top:6px;color:#94a3b8;font-size:9px">COORD: ${base.lat.toFixed(4)}N, ${base.lng.toFixed(4)}E</div></div>`;
      L.marker([base.lat, base.lng], {
        icon: L.divIcon({ html: iconHtml, className: '', iconSize: [60, 36], iconAnchor: [30, 18] })
      }).bindPopup(popupHtml).addTo(map.current);
    });

    // NAVAL BASES — anchor icon
    NAVAL_BASES.forEach(base => {
      const iconHtml = `<div style="text-align:center;font-family:monospace;font-size:7px;color:#00a8ff;line-height:1.2">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#00a8ff">
          <circle cx="10" cy="5" r="2.5" stroke-width="1"/>
          <line x1="10" y1="7.5" x2="10" y2="17" stroke-width="1.5"/>
          <line x1="6" y1="11" x2="14" y2="11" stroke-width="1.2"/>
          <path d="M4 14 C 4 19, 16 19, 16 14" stroke-width="1.5"/>
        </svg><div style="margin-top:2px;font-size:6px">${base.name.split(' (')[0]}</div></div>`;
      const popupHtml = `<div style="font-family:monospace;font-size:11px;background:#0b121b;color:#e2e8f0;padding:10px 12px;border:1px solid rgba(56,189,248,0.35);border-radius:6px;min-width:175px">
        <div style="font-size:12px;font-weight:700;letter-spacing:1px;color:#38bdf8;margin-bottom:6px">${base.name.toUpperCase()}</div>
        <div style="border-top:1px solid rgba(148,163,184,0.16);padding-top:6px;display:grid;gap:3px">
          <div>CARRIERS: <b>${base.inv?.CARRIER || 0}</b></div>
          <div>DESTROYERS: <b>${base.inv?.DESTROYER || 0}</b></div>
          <div>SUBMARINES: <b>${base.inv?.SUB || 0}</b></div>
        </div>
        <div style="border-top:1px solid rgba(148,163,184,0.16);margin-top:6px;padding-top:6px;color:#94a3b8;font-size:9px">COORD: ${base.lat.toFixed(4)}N, ${base.lng.toFixed(4)}E</div></div>`;
      L.marker([base.lat, base.lng], {
        icon: L.divIcon({ html: iconHtml, className: '', iconSize: [60, 36], iconAnchor: [30, 18] })
      }).bindPopup(popupHtml).addTo(map.current);
    });

    // Geohash grid
    for (let lat = 5; lat <= 40; lat += 5) L.polyline([[lat, 60], [lat, 100]], { color: '#00ff80', opacity: 0.07, weight: 0.5 }).addTo(map.current);
    for (let lng = 60; lng <= 100; lng += 5) L.polyline([[5, lng], [40, lng]], { color: '#00ff80', opacity: 0.07, weight: 0.5 }).addTo(map.current);

    // Map click deploy
    map.current.on('click', (e: any) => {
      window.dispatchEvent(new CustomEvent('map-deploy-click', { detail: { lat: e.latlng.lat, lng: e.latlng.lng } }));
    });

    return () => {
      samCircles.current.clear();
      map.current?.remove(); map.current = null; initialized.current = false;
    };
  }, []);

  // SAM circles polling
  useEffect(() => {
    const i = setInterval(() => {
      if (!map.current) return;
      const sams = websocketService.getDynamicSAMs();
      const activeSamIds = new Set(sams.map(s => s.id));
      sams.forEach(sam => {
        if (!samCircles.current.has(sam.id)) {
          const circle = L.circle([sam.lat, sam.lng], {
            radius: sam.range * 111320, color: '#ffcc00', weight: 1, opacity: 0.5,
            dashArray: '3, 4', fillColor: '#ffcc00', fillOpacity: 0.02
          }).addTo(map.current);
          samCircles.current.set(sam.id, circle);
        }
      });
      samCircles.current.forEach((circle, id) => {
        if (!activeSamIds.has(id)) {
          circle.remove();
          samCircles.current.delete(id);
        }
      });
    }, 3000);
    return () => clearInterval(i);
  }, []);

  // Friendly markers + path lines
  useEffect(() => {
    if (!map.current) return;
    aircraft.forEach((ac, id) => {
      const icon = createFriendlyIcon(ac.heading, ac.model);
      let marker = aircraftMarkers.current.get(id);
      if (!marker) {
        marker = L.marker([ac.latitude, ac.longitude], { icon }).addTo(map.current);
        marker.on('click', () => onAircraftSelect(id));
        aircraftMarkers.current.set(id, marker);
      } else {
        marker.setLatLng([ac.latitude, ac.longitude]);
        marker.setIcon(icon);
      }
      // Friendly path
      if (ac.status !== 'STATIONARY' && ac.status !== 'DESTROYED') {
        const rad = (ac.heading * Math.PI) / 180;
        const spd = (ac.speed / 1000) * 0.003;
        const pts: [number, number][] = [[ac.latitude, ac.longitude]];
        let pLat = ac.latitude, pLng = ac.longitude;
        for (let i = 0; i < 10; i++) {
          pLat += Math.cos(rad) * spd * 12;
          pLng += Math.sin(rad) * spd * 12;
          pts.push([pLat, pLng]);
        }
        let fLine = friendlyPathLines.current.get(id);
        if (!fLine) {
          fLine = L.polyline(pts, { color: '#00d4ff', opacity: 0.35, weight: 1, dashArray: '3,5' }).addTo(map.current);
          friendlyPathLines.current.set(id, fLine);
        } else { fLine.setLatLngs(pts); }
      } else {
        friendlyPathLines.current.get(id)?.remove();
        friendlyPathLines.current.delete(id);
      }
    });
    aircraftMarkers.current.forEach((_, id) => {
      if (!aircraft.has(id)) {
        aircraftMarkers.current.get(id)?.remove(); aircraftMarkers.current.delete(id);
        friendlyPathLines.current.get(id)?.remove(); friendlyPathLines.current.delete(id);
      }
    });
  }, [aircraft, onAircraftSelect]);

  // Enemy markers
  useEffect(() => {
    if (!map.current) return;
    enemies.forEach((enemy, id) => {
      const isDrone = enemy.type === 'DRONE';
      const heading = enemy.heading ?? enemy.direction ?? 0;
      const icon = createEnemyIcon(enemy.threatLevel, isDrone, heading);
      let marker = enemyMarkers.current.get(id);
      if (!marker) {
        const popup = `<div style="font-family:monospace;font-size:11px;background:#0b121b;color:#e2e8f0;padding:10px 12px;border:1px solid rgba(244,63,94,0.45);border-radius:6px;min-width:180px">
          <div style="font-size:12px;font-weight:700;color:#fb7185;letter-spacing:1px;margin-bottom:6px">HOSTILE // ${enemy.enemyType || enemy.type}</div>
          <div style="border-top:1px solid rgba(148,163,184,0.16);padding-top:6px;display:grid;gap:3px;font-size:10px">
            <div>THREAT: <b style="color:#fb7185">${enemy.threatLevel}</b></div>
            <div>SPEED: ${Math.round(enemy.speed * 100)} KTS</div>
            <div>ALTITUDE: ${Math.round(enemy.altitude).toLocaleString()} FT</div>
            <div>POS: ${enemy.latitude.toFixed(3)}N, ${enemy.longitude.toFixed(3)}E</div>
          </div>
          <button onclick="window.__trinetraTargetEnemy('${id}')"
            style="width:100%;margin-top:8px;background:rgba(244,63,94,0.18);color:#fb7185;border:1px solid rgba(244,63,94,0.5);padding:6px;border-radius:4px;cursor:pointer;font-family:monospace;font-size:10px;font-weight:700;letter-spacing:1px">
            ASSIGN INTERCEPT
          </button></div>`;
        marker = L.marker([enemy.latitude, enemy.longitude], { icon })
          .bindPopup(popup, { closeButton: true, className: 'enemy-popup' })
          .addTo(map.current);
        marker.on('click', () => marker!.openPopup());
        enemyMarkers.current.set(id, marker);
      } else {
        marker.setLatLng([enemy.latitude, enemy.longitude]);
        marker.setIcon(icon);
      }
    });
    enemyMarkers.current.forEach((_, id) => {
      if (!enemies.has(id)) { enemyMarkers.current.get(id)?.remove(); enemyMarkers.current.delete(id); }
    });
  }, [enemies]);

  // Enemy prediction lines
  useEffect(() => {
    if (!map.current) return;
    predictions.forEach((path, eid) => {
      if (path.length < 2) return;
      const latlngs = path.map(p => [p.latitude, p.longitude] as [number, number]);
      let poly = predictionLines.current.get(eid);
      if (!poly) {
        poly = L.polyline(latlngs, { color: '#ff6622', opacity: 0.55, weight: 1.2, dashArray: '5,4' }).addTo(map.current);
        predictionLines.current.set(eid, poly);
      } else { poly.setLatLngs(latlngs); }
    });
    predictionLines.current.forEach((_, eid) => {
      if (!predictions.has(eid)) { predictionLines.current.get(eid)?.remove(); predictionLines.current.delete(eid); }
    });
  }, [predictions]);

  // Missile rendering
  useEffect(() => {
    if (!map.current) return;
    const currentIds = new Set(activeMissiles.map(m => m.id));

    activeMissiles.forEach(m => {
      const mColor = m.type === 'BRAHMOS' ? '#ff9900' : m.type === 'SAM' ? '#ffcc00' : m.type === 'HAROP' ? '#ff00ff' : '#ff4400';
      // Trail line
      let trail = missileTrails.current.get(m.id);
      const trailPts: [number, number][] = [[m.fromLat, m.fromLng], [m.currentLat, m.currentLng]];
      if (!trail) {
        trail = L.polyline(trailPts, { color: mColor, opacity: 0.7, weight: 1.5, dashArray: '4,3' }).addTo(map.current);
        missileTrails.current.set(m.id, trail);
      } else { trail.setLatLngs(trailPts); }

      // Missile dot
      const mIcon = L.divIcon({
        html: `<div style="width:6px;height:6px;border-radius:50%;background:${mColor};box-shadow:0 0 8px ${mColor};animation:missile-pulse 0.3s infinite"/>`,
        className: '', iconSize: [6, 6], iconAnchor: [3, 3]
      });
      let mMarker = missileMarkers.current.get(m.id);
      if (!mMarker) {
        mMarker = L.marker([m.currentLat, m.currentLng], { icon: mIcon }).addTo(map.current);
        missileMarkers.current.set(m.id, mMarker);
      } else { mMarker.setLatLng([m.currentLat, m.currentLng]); mMarker.setIcon(mIcon); }

      // Dotted projected path to target
      const projKey = `proj-${m.id}`;
      let projLine = missileTrails.current.get(projKey);
      const projPts: [number, number][] = [[m.currentLat, m.currentLng], [m.toLat, m.toLng]];
      if (!projLine) {
        projLine = L.polyline(projPts, { color: mColor, opacity: 0.3, weight: 1, dashArray: '3,5' }).addTo(map.current);
        missileTrails.current.set(projKey, projLine);
      } else { projLine.setLatLngs(projPts); }
    });

    // Cleanup destroyed missiles
    missileMarkers.current.forEach((_, id) => {
      if (!currentIds.has(id)) {
        missileMarkers.current.get(id)?.remove(); missileMarkers.current.delete(id);
        missileTrails.current.get(id)?.remove(); missileTrails.current.delete(id);
        missileTrails.current.get(`proj-${id}`)?.remove(); missileTrails.current.delete(`proj-${id}`);
      }
    });
  }, [activeMissiles]);

  return <div ref={mapContainer} style={{ width: '100%', height: '100%', background: '#020b14' }} id="map" />;
};

// ─── FRIENDLY ICON FACTORY ──────────────────────────────────────────────────
function createFriendlyIcon(heading: number, model: string = 'SU-30MKI') {
  let size = 20, offset = 10, shape = '';
  const h = heading;

  if (model === 'TEJAS') {
    size = 14; offset = 7;
    // Small delta-wing triangle pointing up (north = 0°)
    shape = `<polygon points="7,1 12,13 7,10 2,13" fill="rgba(0,212,255,0.35)" stroke="#00d4ff" stroke-width="1"/>`;
  } else if (model === 'RAFALE') {
    size = 16; offset = 8;
    shape = `<polygon points="8,1 13,14 8,11 3,14" fill="rgba(0,212,255,0.4)" stroke="#00d4ff" stroke-width="1"/>
             <line x1="6" y1="6" x2="2" y2="9" stroke="#00d4ff" stroke-width="0.8"/>
             <line x1="10" y1="6" x2="14" y2="9" stroke="#00d4ff" stroke-width="0.8"/>`;
  } else if (model === 'SU-30MKI') {
    size = 18; offset = 9;
    shape = `<path d="M9 1 L13 9 L16 14 L11 14 L10 17 L8 17 L7 14 L2 14 L5 9 Z" fill="rgba(0,212,255,0.4)" stroke="#00d4ff" stroke-width="1"/>`;
  } else if (model === 'IL-76') {
    size = 22; offset = 11;
    shape = `<path d="M11 2 L13 2 L13 9 L20 12 L20 15 L13 13 L13 19 L17 20 L17 22 L11 21 L5 22 L5 20 L9 19 L9 13 L2 15 L2 12 L9 9 Z" fill="rgba(0,212,255,0.2)" stroke="#ffcc00" stroke-width="0.8"/>`;
  } else if (model === 'HAROP') {
    size = 14; offset = 7;
    // Kamikaze drone — X shape
    shape = `<line x1="3" y1="3" x2="11" y2="11" stroke="#ff00ff" stroke-width="2"/>
             <line x1="11" y1="3" x2="3" y2="11" stroke="#ff00ff" stroke-width="2"/>
             <circle cx="7" cy="7" r="2.5" fill="rgba(255,0,255,0.3)" stroke="#ff00ff" stroke-width="1"/>`;
  } else if (model === 'RUSTOM_II') {
    size = 16; offset = 8;
    // UAV — straight wing cross
    shape = `<line x1="8" y1="1" x2="8" y2="15" stroke="#00a8ff" stroke-width="1.5"/>
             <line x1="1" y1="7" x2="15" y2="7" stroke="#00a8ff" stroke-width="2"/>
             <line x1="4" y1="13" x2="12" y2="13" stroke="#00a8ff" stroke-width="1.2"/>`;
  } else if (model === 'BRAHMOS_LAUNCHER') {
    size = 18; offset = 9;
    // Rocket launcher — vertical arrow
    shape = `<rect x="7" y="4" width="4" height="12" rx="2" fill="rgba(255,153,0,0.3)" stroke="#ff9900" stroke-width="1"/>
             <polygon points="9,1 12,6 6,6" fill="#ff9900"/>`;
  } else if (model === 'AKASH_SAM') {
    size = 16; offset = 8;
    shape = `<polygon points="8,1 14,14 8,11 2,14" fill="rgba(255,204,0,0.3)" stroke="#ffcc00" stroke-width="1"/>
             <line x1="8" y1="9" x2="8" y2="15" stroke="#ffcc00" stroke-width="1.5"/>`;
  } else if (model === 'INS_ARIHANT') {
    size = 14; offset = 7;
    shape = `<ellipse cx="7" cy="7" rx="2.5" ry="6" fill="rgba(0,40,80,0.9)" stroke="#0055ff" stroke-width="1"/>
             <circle cx="7" cy="4" r="1" fill="#00a8ff" opacity="0.7"/>`;
  } else if (model === 'VIKRAMADITYA' || model === 'VISAKHAPATNAM' || model === 'SHIVALIK') {
    size = model === 'VIKRAMADITYA' ? 22 : model === 'VISAKHAPATNAM' ? 18 : 14;
    offset = size / 2;
    shape = `<ellipse cx="${size/2}" cy="${size/2}" rx="${size/5}" ry="${size/2 - 1}" fill="rgba(0,30,60,0.9)" stroke="#00d4ff" stroke-width="1"/>
             <rect x="${size/2-1}" y="3" width="2" height="${size - 6}" fill="${FRIENDLY_COLOR}"/>`;
  }

  const glowColor = model === 'HAROP' ? '#ff00ff' : model === 'BRAHMOS_LAUNCHER' ? '#ff9900' : model === 'RUSTOM_II' ? '#00a8ff' : '#00d4ff';

  const html = `<div style="width:${size}px;height:${size}px;transform:rotate(${h}deg);transition:transform 0.3s ease;filter:drop-shadow(0 0 4px ${glowColor})">
    <svg viewBox="0 0 ${size} ${size}" fill="none" xmlns="http://www.w3.org/2000/svg">${shape}</svg>
  </div>`;
  return L.divIcon({ html, className: '', iconSize: [size, size], iconAnchor: [offset, offset] });
}

// ─── ENEMY ICON FACTORY ─────────────────────────────────────────────────────
let pulseAdded = false;
function addStyles() {
  if (pulseAdded) return; pulseAdded = true;
  const s = document.createElement('style');
  s.textContent = `
    @keyframes enemy-pulse { 0%,100%{filter:drop-shadow(0 0 5px #ff2244)} 50%{filter:drop-shadow(0 0 12px #ff4400)} }
    @keyframes missile-pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
    .enemy-popup .leaflet-popup-content-wrapper { background:#0a0d18!important; border:1px solid #ff224430!important; border-radius:8px!important; }
    .enemy-popup .leaflet-popup-tip { background:#0a0d18!important; }
  `;
  document.head.appendChild(s);
}

function createEnemyIcon(threatLevel: string, isDrone = false, heading = 135) {
  addStyles();
  const color = threatLevel === 'CRITICAL' ? '#ff0033' : threatLevel === 'HIGH' ? '#ff2244' : '#ff6622';
  const size = isDrone ? 12 : 18; const offset = size / 2;

  // Arrow-shaped enemy — points in direction of travel
  let shape = '';
  if (isDrone) {
    // Small diamond for drone
    shape = `<polygon points="${size/2},2 ${size-2},${size/2} ${size/2},${size-2} 2,${size/2}" fill="${color}" stroke="${color}" stroke-width="0.8" opacity="0.9"/>`;
  } else {
    // Arrowhead pointing "up" = direction 0 in SVG space
    shape = `<polygon points="${size/2},1 ${size-1},${size-2} ${size/2},${size-6} 1,${size-2}" fill="${color}" stroke="${color}" stroke-width="0.8" opacity="0.95"/>`;
  }

  const html = `<div style="width:${size}px;height:${size}px;transform:rotate(${heading}deg);animation:enemy-pulse 1.5s infinite;transition:transform 0.2s">
    <svg viewBox="0 0 ${size} ${size}" fill="none">${shape}</svg>
  </div>`;
  return L.divIcon({ html, className: '', iconSize: [size, size], iconAnchor: [offset, offset] });
}
