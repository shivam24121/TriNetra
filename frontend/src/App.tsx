import React, { useEffect, useState, useCallback } from 'react';
import { useAuthStore } from './store/authStore';
import { LoginPage } from './components/LoginPage';
import { AirspaceMap } from './components/AirspaceMap';
import { TopBar } from './components/TopBar';
import { MissionPanel } from './components/MissionPanel';
import { AlertPanel } from './components/AlertPanel';
import { EventLog } from './components/EventLog';
import { AircraftInfoPanel } from './components/AircraftInfoPanel';
import { websocketService } from './services/websocketService';
import { missionApi } from './services/apiService';
import { useMissionStore } from './store/missionStore';
import { EventLogEntry } from './types/types';

const WS_URL = import.meta.env.VITE_WS_URL || 'http://localhost:8088/ws';
const MAX_LOG_ENTRIES = 200;

const App: React.FC = () => {
  const { isAuthenticated } = useAuthStore();
  const [wsConnected, setWsConnected] = useState(false);
  const [selectedAircraftId, setSelectedAircraftId] = useState<string | null>(null);
  const [eventLog, setEventLog] = useState<EventLogEntry[]>([]);
  const [deployMode, setDeployMode] = useState<string | null>(null);
  const addMission = useMissionStore(s => s.addMission);

  // ─── Map Click Deploy Handler ──────────────────────────────────────
  useEffect(() => {
    const handleMapClick = (e: any) => {
      if (!deployMode) return;
      websocketService.deployAsset(deployMode as any, e.detail.lat, e.detail.lng);
      setDeployMode(null); // Reset after deploy
    };
    window.addEventListener('map-deploy-click', handleMapClick);
    return () => window.removeEventListener('map-deploy-click', handleMapClick);
  }, [deployMode]);

  // ─── Append to event log ──────────────────────────────────────────
  const appendEvent = useCallback((entry: EventLogEntry) => {
    setEventLog(prev => {
      const next = [...prev, entry];
      return next.length > MAX_LOG_ENTRIES ? next.slice(-MAX_LOG_ENTRIES) : next;
    });
  }, []);

  // ─── Connect WebSocket on login ───────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated) return;

    // Load existing missions
    missionApi.getActive().then(missions => {
      missions.forEach(addMission);
    }).catch(() => {});

    // Connect WebSocket
    websocketService.connect(WS_URL);

    // Check connection status
    const checkInterval = setInterval(() => {
      setWsConnected(websocketService.isConnected());
    }, 1000);

    // Subscribe to events
    const unsubscribe = websocketService.onEvent(appendEvent);

    // Seed system event
    appendEvent({
      id: crypto.randomUUID(),
      type: 'SYSTEM',
      message: '⚡ Trinetra Command System initialized. Connecting to live feeds...',
      timestamp: Date.now(),
      severity: 'INFO'
    });

    return () => {
      clearInterval(checkInterval);
      unsubscribe();
      websocketService.disconnect();
    };
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <div className="app-layout">
      <TopBar wsConnected={wsConnected} />

      <div className="main-area">
        {/* ─── Tactical Map ─────────────────────────────────────── */}
        <div className="map-container">
          <AirspaceMap onAircraftSelect={setSelectedAircraftId} />

          {/* Aircraft info popup (click-to-select) */}
          {selectedAircraftId && (
            <AircraftInfoPanel
              aircraftId={selectedAircraftId}
              onClose={() => setSelectedAircraftId(null)}
            />
          )}

          {/* Map legend */}
          <div style={{
            position: 'absolute', top: '16px', left: '16px',
            background: 'rgba(8,18,30,0.85)', border: '1px solid rgba(0,255,128,0.15)',
            borderRadius: '6px', padding: '10px 14px', backdropFilter: 'blur(8px)',
            zIndex: 10
          }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: 'var(--color-text-dim)', marginBottom: '8px', letterSpacing: '1px' }}>
              MAP LEGEND
            </div>
            {[
              { color: '#00a8ff', label: 'Friendly Aircraft' },
              { color: '#ff2244', label: 'Enemy / Hostile' },
              { color: '#ffcc00', label: 'Missile Track' },
              { color: 'rgba(0,255,128,0.5)', label: 'Radar Coverage' },
              { color: '#ff2244', label: '– – Predicted Path', dashed: true }
            ].map(item => (
              <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <div style={{
                  width: '16px', height: '2px',
                  background: item.dashed ? 'none' : item.color,
                  borderTop: item.dashed ? `2px dashed ${item.color}` : 'none'
                }} />
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: 'var(--color-text-secondary)' }}>
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* ─── Right Control Panel ─────────────────────────────── */}
        <div className="right-panel">
          <AlertPanel />
          <MissionPanel />
          <EventLog entries={eventLog} />
        </div>
      </div>

      {/* ─── Tactical Deployment Toolbar ────────────────────────────── */}
      <div style={{
        height: '60px', background: 'var(--bg-panel)', borderTop: '1px solid var(--border-primary)',
        display: 'flex', alignItems: 'center', padding: '0 20px', gap: '15px'
      }}>
        <div style={{ fontFamily: 'var(--font-display)', color: 'var(--color-accent)', fontWeight: 600, letterSpacing: '2px', fontSize: '16px' }}>
          TACTICAL DEPLOYMENT:
        </div>
        {[ 'SU-30MKI', 'TEJAS', 'RAFALE', 'VIKRAMADITYA', 'INS_ARIHANT', 'AKASH_SAM' ].map(type => (
          <button 
            key={type}
            onClick={() => setDeployMode(deployMode === type ? null : type)}
            style={{
              background: deployMode === type ? 'rgba(0,255,128,0.2)' : 'rgba(0,255,128,0.05)',
              border: `1px solid ${deployMode === type ? '#00ff80' : 'rgba(0,255,128,0.3)'}`,
              color: deployMode === type ? '#00ff80' : 'var(--color-text-secondary)',
              padding: '6px 12px', borderRadius: '4px', cursor: 'pointer', fontFamily: 'var(--font-mono)', fontSize: '12px'
            }}>
            {type}
          </button>
        ))}
        {deployMode && (
          <div style={{ marginLeft: 'auto', color: '#ffcc00', fontFamily: 'var(--font-mono)', fontSize: '13px', animation: 'enemy-pulse-medium 1s infinite' }}>
            [CLICK MAP SECTOR TO DEPLOY {deployMode}]
          </div>
        )}
      </div>

    </div>
  );
};

export default App;
