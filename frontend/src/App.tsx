import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useAuthStore } from './store/authStore';
import { LoginPage } from './components/LoginPage';
import { AirspaceMap } from './components/AirspaceMap';
import { TopBar } from './components/TopBar';
import { AlertPanel } from './components/AlertPanel';
import { EventLog } from './components/EventLog';
import { AircraftInfoPanel } from './components/AircraftInfoPanel';
import { websocketService } from './services/websocketService';
import { useEnemyStore } from './store/enemyStore';
import { useAircraftStore } from './store/aircraftStore';
import { EventLogEntry } from './types/types';

const WS_URL = 'http://localhost:8088/ws';
const MAX_LOG_ENTRIES = 200;

// ─── MISSION TYPES ──────────────────────────────────────────────────────────
interface Mission {
  id: string;
  title: string;
  description: string;
  objective: string;
  type: 'INTERCEPT' | 'PATROL' | 'DEFEND' | 'STRIKE';
  status: 'ACTIVE' | 'COMPLETED' | 'FAILED';
  progress: number; // 0-100
  target?: number;  // target count
  current?: number;
  reward: string;
  timeLimit?: number; // seconds
  elapsed?: number;
}

const MISSION_TEMPLATES: Omit<Mission, 'id' | 'status' | 'progress' | 'current' | 'elapsed'>[] = [
  { title: 'Operation Steel Curtain', description: 'Intercept incoming Pakistani F-16s before they breach Indian airspace', objective: 'Neutralize 3 F-16 contacts', type: 'INTERCEPT', target: 3, reward: '⭐ IRON CROSS RIBBON', timeLimit: 120 },
  { title: 'Operation Ghost Drone', description: 'Eliminate drone swarm penetrating the western sector', objective: 'Destroy 5 drone units', type: 'INTERCEPT', target: 5, reward: '⭐ VALOR MEDAL', timeLimit: 90 },
  { title: 'Operation Blue Shield', description: 'Maintain full radar coverage over Northern India', objective: 'No hostile reaches Delhi airspace', type: 'DEFEND', target: 1, reward: '⭐ DEFENDER CITATION', timeLimit: 180 },
  { title: 'Operation Thunderstrike', description: 'Deploy and scramble 3 aircraft to patrol the LOC', objective: 'Deploy 3 aircraft on patrol', type: 'PATROL', target: 3, reward: '⭐ COMBAT PATROL MEDAL', timeLimit: 60 },
  { title: 'Operation Trident', description: 'Deploy naval fleet to guard the Arabian Sea approach', objective: 'Position naval assets in Arabian Sea', type: 'PATROL', target: 1, reward: '⭐ NAVAL DISTINCTION', timeLimit: 60 },
];

let missionKillCount = 0;
let missionDeployCount = 0;
export const incrementMissionKill = () => { missionKillCount++; };
export const incrementMissionDeploy = () => { missionDeployCount++; };

const App: React.FC = () => {
  const { isAuthenticated } = useAuthStore();
  const [wsConnected, setWsConnected] = useState(false);
  const [selectedAircraftId, setSelectedAircraftId] = useState<string | null>(null);
  const [eventLog, setEventLog] = useState<EventLogEntry[]>([]);
  const [deployMode, setDeployMode] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'events' | 'missions' | 'intel'>('missions');
  const [simRunning, setSimRunning] = useState(true);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [score, setScore] = useState(0);
  const [kills, setKills] = useState(0);
  const [alert, setAlert] = useState<string | null>(null);
  const prevEnemyCount = useRef(0);
  const prevAircraftCount = useRef(0);
  const missionTimerRef = useRef<number | null>(null);

  const enemies = useEnemyStore(s => s.enemies);
  const aircraft = useAircraftStore(s => s.aircraft);

  // ─── Track kills by comparing enemy count drop ─────────────────────────
  useEffect(() => {
    const cur = enemies.size;
    const prev = prevEnemyCount.current;
    if (prev > cur) {
      const killsDelta = prev - cur;
      setKills(k => k + killsDelta);
      setScore(s => s + killsDelta * 150);
      setMissions(ms => ms.map(m => {
        if (m.status !== 'ACTIVE') return m;
        if (m.type === 'INTERCEPT') {
          const newCurrent = (m.current || 0) + killsDelta;
          const newProgress = Math.min(100, Math.round((newCurrent / (m.target || 1)) * 100));
          if (newProgress >= 100) {
            showAlert(`✅ MISSION COMPLETE: ${m.title}!`);
            setScore(s => s + 500);
            return { ...m, status: 'COMPLETED', progress: 100, current: newCurrent };
          }
          return { ...m, current: newCurrent, progress: newProgress };
        }
        return m;
      }));
    }
    prevEnemyCount.current = cur;
  }, [enemies.size]);

  // ─── Track deploy missions ──────────────────────────────────────────────
  useEffect(() => {
    const cur = aircraft.size;
    const prev = prevAircraftCount.current;
    if (cur > prev) {
      setScore(s => s + 50);
      setMissions(ms => ms.map(m => {
        if (m.status !== 'ACTIVE' || m.type !== 'PATROL') return m;
        const newCurrent = (m.current || 0) + (cur - prev);
        const newProgress = Math.min(100, Math.round((newCurrent / (m.target || 1)) * 100));
        if (newProgress >= 100) {
          showAlert(`✅ MISSION COMPLETE: ${m.title}!`);
          setScore(s => s + 300);
          return { ...m, status: 'COMPLETED', progress: 100, current: newCurrent };
        }
        return { ...m, current: newCurrent, progress: newProgress };
      }));
    }
    prevAircraftCount.current = cur;
  }, [aircraft.size]);

  const showAlert = (msg: string) => {
    setAlert(msg);
    setTimeout(() => setAlert(null), 4000);
  };

  // ─── Mission Timer ──────────────────────────────────────────────────────
  useEffect(() => {
    missionTimerRef.current = window.setInterval(() => {
      setMissions(ms => ms.map(m => {
        if (m.status !== 'ACTIVE' || !m.timeLimit) return m;
        const newElapsed = (m.elapsed || 0) + 1;
        if (newElapsed >= m.timeLimit && m.status === 'ACTIVE') {
          showAlert(`❌ MISSION FAILED: ${m.title} — Time expired!`);
          return { ...m, status: 'FAILED', elapsed: newElapsed };
        }
        return { ...m, elapsed: newElapsed };
      }));
    }, 1000);
    return () => { if (missionTimerRef.current) clearInterval(missionTimerRef.current); };
  }, []);

  const issueMission = () => {
    const remaining = MISSION_TEMPLATES.filter(t => !missions.find(m => m.title === t.title && m.status !== 'FAILED'));
    if (remaining.length === 0) { showAlert('✅ All available missions completed!'); return; }
    const template = remaining[Math.floor(Math.random() * remaining.length)];
    const newMission: Mission = { ...template, id: `MSN-${Date.now()}`, status: 'ACTIVE', progress: 0, current: 0, elapsed: 0 };
    setMissions(ms => [newMission, ...ms]);
    showAlert(`📋 NEW MISSION ISSUED: ${template.title}`);
  };

  // ─── Map Click Deploy Handler ──────────────────────────────────────────
  useEffect(() => {
    const handleMapClick = (e: any) => {
      if (!deployMode) return;
      websocketService.deployAsset(deployMode as any, e.detail.lat, e.detail.lng);
      setDeployMode(null);
    };
    window.addEventListener('map-deploy-click', handleMapClick);
    return () => window.removeEventListener('map-deploy-click', handleMapClick);
  }, [deployMode]);

  const appendEvent = useCallback((entry: EventLogEntry) => {
    setEventLog(prev => {
      const next = [...prev, entry];
      return next.length > MAX_LOG_ENTRIES ? next.slice(-MAX_LOG_ENTRIES) : next;
    });
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    websocketService.connect(WS_URL);
    const checkInterval = setInterval(() => setWsConnected(websocketService.isConnected()), 1000);
    const unsubscribe = websocketService.onEvent(e => {
      appendEvent(e);
      // Count kills for score from events
      if (e.type === 'COMBAT' && (e.message.includes('splashed') || e.message.includes('neutralized'))) {
        setKills(k => k + 1);
        setScore(s => s + 150);
      }
    });
    appendEvent({ id: crypto.randomUUID(), type: 'SYSTEM', message: '⚡ Trinetra Command System initialized. Connecting to live feeds...', timestamp: Date.now(), severity: 'INFO' });
    // Auto-issue first 2 missions
    setTimeout(() => {
      const m1 = MISSION_TEMPLATES[0];
      const m2 = MISSION_TEMPLATES[1];
      setMissions([
        { ...m1, id: `MSN-001`, status: 'ACTIVE', progress: 0, current: 0, elapsed: 0 },
        { ...m2, id: `MSN-002`, status: 'ACTIVE', progress: 0, current: 0, elapsed: 0 },
      ]);
    }, 2000);
    return () => { clearInterval(checkInterval); unsubscribe(); websocketService.disconnect(); };
  }, [isAuthenticated]);

  if (!isAuthenticated) return <LoginPage />;

  const activeMissions = missions.filter(m => m.status === 'ACTIVE').length;
  const completedMissions = missions.filter(m => m.status === 'COMPLETED').length;

  return (
    <div className="app-layout">
      <TopBar 
        wsConnected={wsConnected} 
        simRunning={simRunning}
        onToggleSim={() => {
          if (simRunning) websocketService.pause();
          else websocketService.resume();
          setSimRunning(!simRunning);
        }}
        onResetSim={() => {
          websocketService.reset();
          setScore(0);
          setKills(0);
          setMissions([]);
          setEventLog([{ id: crypto.randomUUID(), type: 'SYSTEM', message: '🔄 Simulation reset by Command.', timestamp: Date.now(), severity: 'WARNING' }]);
          setSimRunning(true);
          
          // Re-issue first missions naturally
          setTimeout(() => {
            const m1 = MISSION_TEMPLATES[0];
            const m2 = MISSION_TEMPLATES[1];
            setMissions([
              { ...m1, id: `MSN-001-${Date.now()}`, status: 'ACTIVE', progress: 0, current: 0, elapsed: 0 },
              { ...m2, id: `MSN-002-${Date.now()}`, status: 'ACTIVE', progress: 0, current: 0, elapsed: 0 },
            ]);
          }, 2000);
        }}
      />

      {/* ─── MISSION COMPLETE ALERT OVERLAY ────────────────────── */}
      {alert && (
        <div style={{
          position: 'fixed', top: '70px', left: '50%', transform: 'translateX(-50%)',
          background: alert.includes('❌') ? 'rgba(255,34,68,0.95)' : 'rgba(0,255,128,0.12)',
          border: `1px solid ${alert.includes('❌') ? '#ff2244' : '#00ff80'}`,
          color: alert.includes('❌') ? '#fff' : '#00ff80',
          padding: '12px 28px', borderRadius: '6px', fontFamily: 'monospace',
          fontSize: '15px', fontWeight: 700, zIndex: 9999,
          boxShadow: '0 0 30px rgba(0,255,128,0.3)', backdropFilter: 'blur(10px)',
          animation: 'none', letterSpacing: '1px'
        }}>
          {alert}
        </div>
      )}

      <div className="main-area">
        {/* ─── Tactical Map ─────────────────────────────────────── */}
        <div className="map-container">
          <AirspaceMap onAircraftSelect={setSelectedAircraftId} />
          {selectedAircraftId && (
            <AircraftInfoPanel aircraftId={selectedAircraftId} onClose={() => setSelectedAircraftId(null)} />
          )}

          {/* Score HUD */}
          <div style={{
            position: 'absolute', top: '16px', right: '16px', zIndex: 10,
            background: 'rgba(8,18,30,0.88)', border: '1px solid rgba(0,255,128,0.2)',
            borderRadius: '8px', padding: '10px 16px', backdropFilter: 'blur(8px)',
            fontFamily: 'monospace', minWidth: '160px'
          }}>
            <div style={{ color: '#00ff80', fontSize: '10px', letterSpacing: '2px', marginBottom: '8px' }}>⚡ COMMAND SCORE</div>
            <div style={{ color: '#ffcc00', fontSize: '24px', fontWeight: 700 }}>{score.toLocaleString()}</div>
            <div style={{ color: '#ff2244', fontSize: '11px', marginTop: '4px' }}>🎯 Kills: {kills}</div>
            <div style={{ color: '#00a8ff', fontSize: '11px' }}>📋 Missions: {completedMissions}/{missions.length}</div>
          </div>

          {/* Map Legend */}
          <div style={{
            position: 'absolute', top: '16px', left: '16px',
            background: 'rgba(8,18,30,0.85)', border: '1px solid rgba(0,255,128,0.15)',
            borderRadius: '6px', padding: '10px 14px', backdropFilter: 'blur(8px)', zIndex: 10
          }}>
            <div style={{ fontFamily: 'monospace', fontSize: '9px', color: 'rgba(255,255,255,0.4)', marginBottom: '8px', letterSpacing: '1px' }}>MAP LEGEND</div>
            {[
              { color: '#00a8ff', label: 'Friendly Aircraft' },
              { color: '#ff2244', label: 'Enemy / Hostile' },
              { color: '#00d4ff', label: '- - Friendly Path' },
              { color: 'rgba(0,255,128,0.5)', label: 'Radar Coverage' },
              { color: '#ff2244', label: '– – Threat Trajectory' }
            ].map(item => (
              <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <div style={{ width: '16px', height: '2px', background: item.color }} />
                <span style={{ fontFamily: 'monospace', fontSize: '9px', color: 'rgba(255,255,255,0.6)' }}>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ─── Right Control Panel ─────────────────────────────── */}
        <div className="right-panel" style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>

          {/* Tab Bar */}
          <div style={{ display: 'flex', borderBottom: '1px solid rgba(0,255,128,0.15)' }}>
            {([['missions', `📋 MISSIONS (${activeMissions})`], ['events', '📡 EVENT LOG'], ['intel', '🛰 INTEL']] as const).map(([tab, label]) => (
              <button key={tab} onClick={() => setActiveTab(tab as any)} style={{
                flex: 1, padding: '10px 4px', background: activeTab === tab ? 'rgba(0,255,128,0.08)' : 'transparent',
                border: 'none', borderBottom: activeTab === tab ? '2px solid #00ff80' : '2px solid transparent',
                color: activeTab === tab ? '#00ff80' : 'rgba(255,255,255,0.4)',
                fontFamily: 'monospace', fontSize: '10px', cursor: 'pointer', letterSpacing: '1px', transition: 'all 0.2s'
              }}>{label}</button>
            ))}
          </div>

          {/* ─── MISSIONS TAB ──────────────────────────────────────── */}
          {activeTab === 'missions' && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
              <button onClick={issueMission} style={{
                width: '100%', padding: '10px', marginBottom: '12px',
                background: 'linear-gradient(135deg,rgba(0,255,128,0.15),rgba(0,168,255,0.1))',
                border: '1px solid #00ff80', color: '#00ff80',
                fontFamily: 'monospace', fontSize: '12px', fontWeight: 700,
                borderRadius: '4px', cursor: 'pointer', letterSpacing: '1px',
                transition: 'all 0.2s'
              }}>+ ISSUE NEW MISSION ORDER</button>

              {missions.length === 0 && (
                <div style={{ color: 'rgba(255,255,255,0.3)', fontFamily: 'monospace', fontSize: '11px', textAlign: 'center', marginTop: '30px' }}>
                  No active missions.<br />Click ISSUE MISSION to begin.
                </div>
              )}

              {missions.map(m => {
                const timeRemaining = m.timeLimit ? m.timeLimit - (m.elapsed || 0) : null;
                const urgentTime = timeRemaining !== null && timeRemaining < 30;
                return (
                  <div key={m.id} style={{
                    background: m.status === 'COMPLETED' ? 'rgba(0,255,128,0.05)' : m.status === 'FAILED' ? 'rgba(255,34,68,0.05)' : 'rgba(0,168,255,0.05)',
                    border: `1px solid ${m.status === 'COMPLETED' ? 'rgba(0,255,128,0.3)' : m.status === 'FAILED' ? 'rgba(255,34,68,0.3)' : 'rgba(0,168,255,0.2)'}`,
                    borderRadius: '6px', padding: '12px', marginBottom: '10px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
                      <div style={{ fontFamily: 'monospace', fontSize: '12px', fontWeight: 700, color: m.status === 'COMPLETED' ? '#00ff80' : m.status === 'FAILED' ? '#ff2244' : '#00d4ff' }}>{m.title}</div>
                      <div style={{
                        fontSize: '10px', fontFamily: 'monospace', padding: '2px 6px', borderRadius: '3px',
                        background: m.status === 'COMPLETED' ? 'rgba(0,255,128,0.15)' : m.status === 'FAILED' ? 'rgba(255,34,68,0.15)' : 'rgba(0,168,255,0.1)',
                        color: m.status === 'COMPLETED' ? '#00ff80' : m.status === 'FAILED' ? '#ff2244' : '#00a8ff'
                      }}>{m.status}</div>
                    </div>
                    <div style={{ fontFamily: 'monospace', fontSize: '10px', color: 'rgba(255,255,255,0.5)', marginBottom: '8px' }}>{m.description}</div>
                    <div style={{ fontFamily: 'monospace', fontSize: '10px', color: '#ffcc00', marginBottom: '8px' }}>🎯 {m.objective}</div>

                    {/* Progress Bar */}
                    <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: '3px', height: '6px', marginBottom: '6px', overflow: 'hidden' }}>
                      <div style={{
                        height: '100%', borderRadius: '3px', transition: 'width 0.5s ease',
                        width: `${m.progress}%`,
                        background: m.status === 'COMPLETED' ? 'linear-gradient(90deg,#00ff80,#00d4ff)' : m.status === 'FAILED' ? '#ff2244' : 'linear-gradient(90deg,#00a8ff,#00ff80)'
                      }} />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'monospace', fontSize: '9px' }}>
                      <span style={{ color: 'rgba(255,255,255,0.4)' }}>Progress: {m.progress}% ({m.current || 0}/{m.target})</span>
                      {timeRemaining !== null && m.status === 'ACTIVE' && (
                        <span style={{ color: urgentTime ? '#ff2244' : 'rgba(255,255,255,0.4)', fontWeight: urgentTime ? 700 : 400 }}>
                          ⏱ {Math.floor(timeRemaining / 60)}:{String(timeRemaining % 60).padStart(2, '0')}
                        </span>
                      )}
                    </div>

                    {m.status === 'COMPLETED' && (
                      <div style={{ marginTop: '6px', color: '#ffcc00', fontFamily: 'monospace', fontSize: '10px' }}>🏆 {m.reward}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* ─── EVENTS TAB ────────────────────────────────────────── */}
          {activeTab === 'events' && (
            <div style={{ flex: 1, overflowY: 'auto' }}>
              <EventLog entries={eventLog} />
            </div>
          )}

          {/* ─── INTEL TAB ─────────────────────────────────────────── */}
          {activeTab === 'intel' && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
              <div style={{ fontFamily: 'monospace', fontSize: '10px', color: '#00ff80', letterSpacing: '2px', marginBottom: '12px' }}>🛰 LIVE INTEL SUMMARY</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '12px' }}>
                {[
                  { label: 'Friendly Assets', value: aircraft.size, color: '#00a8ff' },
                  { label: 'Hostile Contacts', value: enemies.size, color: '#ff2244' },
                  { label: 'Confirmed Kills', value: kills, color: '#00ff80' },
                  { label: 'Command Score', value: score.toLocaleString(), color: '#ffcc00' },
                ].map(stat => (
                  <div key={stat.label} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '6px', padding: '10px', textAlign: 'center' }}>
                    <div style={{ color: stat.color, fontFamily: 'monospace', fontSize: '20px', fontWeight: 700 }}>{stat.value}</div>
                    <div style={{ color: 'rgba(255,255,255,0.4)', fontFamily: 'monospace', fontSize: '9px', marginTop: '4px' }}>{stat.label}</div>
                  </div>
                ))}
              </div>
              <div style={{ fontFamily: 'monospace', fontSize: '10px', color: 'rgba(255,255,255,0.5)', lineHeight: '1.7', background: 'rgba(255,255,255,0.03)', borderRadius: '4px', padding: '10px', border: '1px solid rgba(0,255,128,0.08)' }}>
                <div style={{ color: '#ffcc00', marginBottom: '6px' }}>⚠ THREAT ASSESSMENT</div>
                {enemies.size > 5 ? '🔴 HIGH THREAT: Multiple hostile contacts approaching' :
                  enemies.size > 2 ? '🟡 ELEVATED: Hostile activity detected on western front' :
                    '🟢 LOW: Border secure. Monitor LOC sector Alpha.'}
                <br /><br />
                <div style={{ color: '#00a8ff', marginBottom: '4px' }}>📍 PRIMARY THREATS</div>
                F-16 and JF-17 units operating from PAF Sargodha and Kamra. Drone swarms launched from forward operating bases near Rahim Yar Khan.
                <br /><br />
                <div style={{ color: '#00ff80', marginBottom: '4px' }}>🛡 DEFENSIVE STATUS</div>
                SAM batteries DELHI and MUMBAI online. Radar coverage nominal across northern sector.
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─── Tactical Deployment Toolbar ─────────────────────────────── */}
      <div style={{
        height: '60px', background: 'var(--bg-panel)', borderTop: '1px solid var(--border-primary)',
        display: 'flex', alignItems: 'center', padding: '0 20px', gap: '12px'
      }}>
        <div style={{ fontFamily: 'var(--font-display)', color: 'var(--color-accent)', fontWeight: 600, letterSpacing: '2px', fontSize: '13px', whiteSpace: 'nowrap' }}>
          TACTICAL DEPLOY:
        </div>
        {[
          { key: 'SU-30MKI', label: '✈ SU-30MKI', color: '#00d4ff' },
          { key: 'TEJAS', label: '✈ TEJAS', color: '#00d4ff' },
          { key: 'RAFALE', label: '✈ RAFALE', color: '#00d4ff' },
          { key: 'HAROP', label: '💀 HAROP', color: '#ff00ff' },
          { key: 'RUSTOM_II', label: '🛸 RUSTOM-II', color: '#00a8ff' },
          { key: 'BRAHMOS_LAUNCHER', label: '🚀 BRAHMOS', color: '#ff9900' },
          { key: 'VIKRAMADITYA', label: '⚓ CARRIER', color: '#00a8ff' },
          { key: 'INS_ARIHANT', label: '🌊 SUBMARINE', color: '#0055ff' },
          { key: 'AKASH_SAM', label: '🛡 AKASH SAM', color: '#ffcc00' },
        ].map(({ key, label, color }) => (
          <button
            key={key}
            onClick={() => setDeployMode(deployMode === key ? null : key)}
            style={{
              background: deployMode === key ? `rgba(${color === '#ffcc00' ? '255,204,0' : '0,168,255'},0.15)` : 'rgba(255,255,255,0.04)',
              border: `1px solid ${deployMode === key ? color : 'rgba(255,255,255,0.12)'}`,
              color: deployMode === key ? color : 'rgba(255,255,255,0.5)',
              padding: '6px 12px', borderRadius: '4px', cursor: 'pointer',
              fontFamily: 'monospace', fontSize: '11px', whiteSpace: 'nowrap',
              transition: 'all 0.2s', boxShadow: deployMode === key ? `0 0 12px ${color}40` : 'none'
            }}>
            {label}
          </button>
        ))}
        {deployMode && (
          <div style={{ marginLeft: 'auto', color: '#ffcc00', fontFamily: 'monospace', fontSize: '12px', letterSpacing: '1px' }}>
            📍 CLICK MAP → DEPLOY {deployMode}
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
