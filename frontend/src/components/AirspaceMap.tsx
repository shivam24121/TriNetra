import React, { useEffect, useRef } from 'react';
import { useAircraftStore } from '../store/aircraftStore';
import { useEnemyStore } from '../store/enemyStore';
import { Aircraft, EnemyAircraft } from '../types/types';
import { AIRBASES, NAVAL_BASES, websocketService } from '../services/websocketService';

const L = (window as any).L;

const FRIENDLY_COLOR = '#00a8ff';
const ENEMY_COLOR = '#ff2244';

interface AirspaceMapProps {
  onAircraftSelect: (id: string | null) => void;
}

export const AirspaceMap: React.FC<AirspaceMapProps> = ({ onAircraftSelect }) => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const aircraftMarkers = useRef<Map<string, L.Marker>>(new Map());
  const enemyMarkers = useRef<Map<string, L.Marker>>(new Map());
  const predictionLines = useRef<Map<string, L.Polyline>>(new Map());
  const initialized = useRef(false);

  const aircraft = useAircraftStore(s => s.aircraft);
  const enemies = useEnemyStore(s => s.enemies);
  const predictions = useEnemyStore(s => s.predictions);

  useEffect(() => {
    if (!mapContainer.current || initialized.current) return;
    initialized.current = true;

    map.current = L.map(mapContainer.current, {
      center: [20.5937, 78.9629],
      zoom: 4.5,
      zoomControl: false,
      attributionControl: false
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '© OpenStreetMap contributors',
      subdomains: 'abcd',
      maxZoom: 20
    }).addTo(map.current);

    if (mapContainer.current) mapContainer.current.style.backgroundColor = '#020b14';

    // ─── Visual Environmental Overlays ───
    const radars = [
      { lat: 28.6139, lng: 77.2090, radiusKm: 400 },
      { lat: 19.0760, lng: 72.8777, radiusKm: 350 },
      { lat: 13.0827, lng: 80.2707, radiusKm: 350 },
    ];

    radars.forEach(radar => {
      L.circle([radar.lat, radar.lng], { radius: radar.radiusKm * 1000, color: '#00ff80', weight: 1, opacity: 0.3, dashArray: '3, 3', fillColor: '#00ff80', fillOpacity: 0.04 }).addTo(map.current!);
    });

    // AIRBASES Render
    AIRBASES.forEach(base => {
        // Detailed runway SVG
        const iconHtml = `<div style="font-family:monospace;font-size:8px;color:#00ff80;opacity:0.8;text-align:center;">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#00ff80">
            <rect x="10" y="2" width="4" height="20" fill="rgba(0,255,128,0.2)" stroke-width="1"/>
            <line x1="12" y1="4" x2="12" y2="8" stroke-width="1.5"/><line x1="12" y1="12" x2="12" y2="16" stroke-width="1.5"/>
            <circle cx="12" cy="12" r="8" stroke-dasharray="2,2" stroke-width="0.5"/>
          </svg><br/>${base.name}</div>`;
          
        const popupHtml = `<div class="enemy-popup">
          <strong style="color:#00ff80">${base.name.toUpperCase()} COMMAND</strong><br/>
          <hr style="border-color:#00ff80; opacity:0.3; margin:4px 0" />
          Fighter Wing: ${base.inv?.FIGHTER || 0}<br/>
          Transport Log: ${base.inv?.TRANSPORT || 0}<br/>
          Total Capacity: ${base.capacity || 0}
        </div>`;

        L.marker([base.lat, base.lng], { icon: L.divIcon({ html: iconHtml, className: '', iconSize: [40, 40], iconAnchor: [20, 20] }) })
          .bindPopup(popupHtml)
          .addTo(map.current!);
    });

    // NAVAL BASES Render
    NAVAL_BASES.forEach(base => {
        // Detailed Anchor SVG
        const iconHtml = `<div style="font-family:monospace;font-size:8px;color:#00a8ff;opacity:0.8;text-align:center;">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#00a8ff">
            <circle cx="12" cy="6" r="3" stroke-width="1.5"/>
            <line x1="12" y1="9" x2="12" y2="20" stroke-width="2"/>
            <line x1="8" y1="12" x2="16" y2="12" stroke-width="1.5"/>
            <path d="M6 16 C 6 22, 18 22, 18 16" stroke-width="2"/>
          </svg><br/>${base.name.split(' (')[0]}</div>`;

        const popupHtml = `<div class="enemy-popup">
          <strong style="color:#00a8ff">${base.name.toUpperCase()}</strong><br/>
          <hr style="border-color:#00a8ff; opacity:0.3; margin:4px 0" />
          Carriers Docked: ${base.inv?.CARRIER || 0}<br/>
          Destroyers: ${base.inv?.DESTROYER || 0}<br/>
          SubFleet: ${base.inv?.SUB || 0}
        </div>`;

        L.marker([base.lat, base.lng], { icon: L.divIcon({ html: iconHtml, className: '', iconSize: [50, 40], iconAnchor: [25, 20] }) })
          .bindPopup(popupHtml)
          .addTo(map.current!);
    });

    // ─── Spatial Partition Grid (Geohash Lines) ───
    for (let lat = 5; lat <= 40; lat += 5) L.polyline([[lat, 60], [lat, 100]], { color: '#00ff80', opacity: 0.1, weight: 1 }).addTo(map.current!);
    for (let lng = 60; lng <= 100; lng += 5) L.polyline([[5, lng], [40, lng]], { color: '#00ff80', opacity: 0.1, weight: 1 }).addTo(map.current!);

    // Tactical Click Event
    map.current!.on('click', (e: any) => {
      window.dispatchEvent(new CustomEvent('map-deploy-click', { detail: { lat: e.latlng.lat, lng: e.latlng.lng } }));
    });

    return () => {
      map.current?.remove();
      map.current = null;
      initialized.current = false;
    };
  }, []);

  // Poll Dynamic SAMs locally since they aren't in Zustand store
  useEffect(() => {
     const i = setInterval(() => {
        if (!map.current) return;
        const sams = websocketService.getDynamicSAMs();
        sams.forEach(sam => {
           // Basic render check, doesn't unmount deleted ones for now
           L.circle([sam.lat, sam.lng], { radius: sam.range * 100000, color: '#ffcc00', weight: 1.5, opacity: 0.6, dashArray: '2, 4', fillColor: '#ffcc00', fillOpacity: 0.02 }).addTo(map.current!);
        });
     }, 2000);
     return () => clearInterval(i);
  }, []);

  useEffect(() => {
    if (!map.current) return;
    aircraft.forEach((ac, id) => {
      let marker = aircraftMarkers.current.get(id);
      if (!marker) {
        const icon = createFriendlyIcon(ac.heading, ac.model);
        marker = L.marker([ac.latitude, ac.longitude], { icon }).addTo(map.current!);
        marker.on('click', () => onAircraftSelect(id));
        aircraftMarkers.current.set(id, marker);
      } else {
        marker.setLatLng([ac.latitude, ac.longitude]);
        marker.setIcon(createFriendlyIcon(ac.heading, ac.model));
      }
    });

    aircraftMarkers.current.forEach((_, id) => {
      if (!aircraft.has(id)) {
        aircraftMarkers.current.get(id)!.remove();
        aircraftMarkers.current.delete(id);
      }
    });
  }, [aircraft, onAircraftSelect]);

  useEffect(() => {
    if (!map.current) return;
    enemies.forEach((enemy, id) => {
      let marker = enemyMarkers.current.get(id);
      if (!marker) {
        const icon = createEnemyIcon(enemy.threatLevel, enemy.type === ('DRONE' as any));
        marker = L.marker([enemy.latitude, enemy.longitude], { icon })
          .bindPopup(`<div style="font-family:monospace;font-size:11px;background:#0a1520;color:#ff2244;padding:8px;border:1px solid #ff2244;border-radius:4px"><b>${enemy.enemyType || enemy.type}</b><br/>Threat: ${enemy.threatLevel}<br/>Speed: ${Math.round(enemy.speed)} kts</div>`, { closeButton: false, className: 'enemy-popup' })
          .addTo(map.current!);
        marker.on('mouseover', () => marker!.openPopup());
        marker.on('mouseout', () => marker!.closePopup());
        enemyMarkers.current.set(id, marker);
      } else {
        marker.setLatLng([enemy.latitude, enemy.longitude]);
        marker.setIcon(createEnemyIcon(enemy.threatLevel, enemy.type === ('DRONE' as any)));
      }
    });

    enemyMarkers.current.forEach((_, id) => {
      if (!enemies.has(id)) {
        enemyMarkers.current.get(id)!.remove();
        enemyMarkers.current.delete(id);
      }
    });
  }, [enemies]);

  useEffect(() => {
    if (!map.current) return;
    predictions.forEach((path, enemyId) => {
      if (path.length < 2) return;
      const latlngs = path.map(p => [p.latitude, p.longitude] as [number, number]);
      let polyline = predictionLines.current.get(enemyId);
      if (!polyline) {
        polyline = L.polyline(latlngs, { color: '#ff2244', opacity: 0.6, weight: 1.5, dashArray: '4, 4' }).addTo(map.current!);
        predictionLines.current.set(enemyId, polyline);
      } else {
        polyline.setLatLngs(latlngs);
      }
    });

    predictionLines.current.forEach((_, enemyId) => {
      if (!predictions.has(enemyId)) { predictionLines.current.get(enemyId)!.remove(); predictionLines.current.delete(enemyId); }
    });
  }, [predictions]);

  return <div ref={mapContainer} style={{ width: '100%', height: '100%' }} id="map" className="scan-overlay leaflet-container" />;
};

function createFriendlyIcon(heading: number, model: string = 'SU-30MKI') {
  let size = 24;
  let offset = 12;
  let shape = '';

  if (model === 'TEJAS') {
    size = 14; offset = 7;
    shape = `<polygon points="7,2 11,12 7,10 3,12" fill="rgba(0,168,255,0.3)" stroke="#00d4ff" stroke-width="1"/>
             <line x1="7" y1="2" x2="7" y2="-1" stroke="#00ff80" stroke-width="1" opacity="0.6" stroke-dasharray="1 1" />`; 
  } else if (model === 'RAFALE') {
    size = 18; offset = 9;
    shape = `<polygon points="9,2 14,14 9,11 4,14" fill="rgba(0,168,255,0.4)" stroke="#00d4ff" stroke-width="1"/>
             <line x1="7" y1="6" x2="3" y2="9" stroke="#00d4ff" stroke-width="1" />
             <line x1="11" y1="6" x2="15" y2="9" stroke="#00d4ff" stroke-width="1" />
             <line x1="9" y1="2" x2="9" y2="0" stroke="#00ff80" stroke-width="1" opacity="0.6" stroke-dasharray="1 1" />`;
  } else if (model === 'SU-30MKI') {
    size = 20; offset = 10;
    shape = `<path d="M10 2 L14 10 L18 16 L12 16 L11 19 L9 19 L8 16 L2 16 L6 10 Z" fill="rgba(0,168,255,0.4)" stroke="#00d4ff" stroke-width="1"/>
             <line x1="10" y1="2" x2="10" y2="-2" stroke="#00ff80" stroke-width="1" opacity="0.6" stroke-dasharray="1 1" />`;
  } else if (model === 'IL-76') {
    size = 24; offset = 12;
    shape = `<path d="M12 3 L14 3 L14 9 L21 12 L21 15 L14 14 L14 20 L18 21 L18 23 L12 22 L6 23 L6 21 L10 20 L10 14 L3 15 L3 12 L10 9 Z" fill="rgba(0,168,255,0.2)" stroke="#ffcc00" stroke-width="1"/>`;
  } else if (model === 'INS_ARIHANT') { 
    size = 14; offset = 7;
    shape = `<ellipse cx="7" cy="7" rx="3" ry="6" fill="rgba(0,40,100,0.8)" stroke="#0055ff" stroke-width="1"/>
             <circle cx="7" cy="5" r="1" fill="#00a8ff" opacity="0.5" />
             <path d="M5 10 L3 13 M9 10 L11 13" stroke="#0055ff" stroke-width="1" />`;
  } else if (model === 'VIKRAMADITYA' || model === 'VISAKHAPATNAM' || model === 'SHIVALIK') {
    size = model === 'VIKRAMADITYA' ? 24 : model === 'VISAKHAPATNAM' ? 20 : 16;
    offset = size / 2;
    shape = `<ellipse cx="${size/2}" cy="${size/2}" rx="${size/6}" ry="${size/2-1}" fill="rgba(20,40,60,0.8)" stroke="#00d4ff" stroke-width="1"/>
             <rect x="${size/2-1}" y="4" width="2" height="${size-8}" fill="${FRIENDLY_COLOR}"/>`;
  }

  const html = `<div style="width:${size}px; height:${size}px; filter:drop-shadow(0 0 6px ${FRIENDLY_COLOR}); transform:rotate(${heading}deg); transition:transform 0.2s ease;">
      <svg viewBox="0 0 ${size} ${size}" fill="none" xmlns="http://www.w3.org/2000/svg">${shape}</svg>
    </div>`;
  return L.divIcon({ html, className: '', iconSize: [size, size], iconAnchor: [offset, offset] });
}

let pulseStyleAdded = false;
function addPulseStyle() {
  if (pulseStyleAdded) return;
  const style = document.createElement('style');
  style.textContent = `@keyframes enemy-pulse-high { 0%,100%{filter:drop-shadow(0 0 6px #ff6600)} 50%{filter:drop-shadow(0 0 12px #ff6600)} }`;
  document.head.appendChild(style);
  pulseStyleAdded = true;
}

function createEnemyIcon(threatLevel: string, isDrone = false) {
  addPulseStyle();
  const color = threatLevel === 'CRITICAL' ? '#ff2244' : '#ff6600';
  const size = isDrone ? 16 : 24;
  const offset = size / 2;
  const shape = isDrone 
    ? `<polygon points="${size/2},4 ${size-4},${size/2} ${size/2},${size-4} 4,${size/2}" fill="${color}" stroke="${color}" stroke-width="1" opacity="0.9"/>` 
    : `<polygon points="${size/2},2 ${size-2},${size-2} ${size/2},${size-8} 2,${size-2}" fill="${color}" stroke="${color}" stroke-width="1" opacity="0.9"/>`;

  return L.divIcon({ 
    html: `<div style="width:${size}px; height:${size}px; filter:drop-shadow(0 0 8px ${color}); animation:enemy-pulse-high 1.5s infinite;"><svg viewBox="0 0 ${size} ${size}" fill="none">${shape}</svg></div>`, 
    className: '', iconSize: [size, size], iconAnchor: [offset, offset] 
  });
}
