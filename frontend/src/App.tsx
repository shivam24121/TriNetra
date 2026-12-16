import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  ClipboardList,
  Radio,
  Cpu,
  ShieldAlert,
  Server,
  Plus,
  Crosshair,
  Plane,
  Anchor,
  Shield,
  Navigation,
  Target,
  MapPin
} from 'lucide-react';
import { useAuthStore } from './store/authStore';
import { useSystemStore, DataMode } from './store/systemStore';
import { LoginPage } from './components/LoginPage';
import { AirspaceMap } from './components/AirspaceMap';
import { TopBar } from './components/TopBar';
import { EventLog } from './components/EventLog';
import { AircraftInfoPanel } from './components/AircraftInfoPanel';
import { PilotCockpitView } from './components/PilotCockpitView';
import { EdgeNodeDashboard } from './components/EdgeNodeDashboard';
import { SystemArchitecturePanel } from './components/SystemArchitecturePanel';
import { websocketService } from './services/websocketService';
import { useEnemyStore } from './store/enemyStore';
import { useAircraftStore } from './store/aircraftStore';
import { EventLogEntry } from './types/types';
import { computeAiThreatScore, toDisplayKnots } from './utils/tacticalMath';

const WS_URL = (import.meta as any).env?.VITE_WS_URL || 'http://localhost:8088/ws';
const MAX_LOG_ENTRIES = 200;

interface Mission {
  id: string;
  code: string;
  title: string;
  description: string;
  objective: string;
  type: 'INTERCEPT' | 'PATROL' | 'DEFEND' | 'STRIKE';
  status: 'ACTIVE' | 'COMPLETED' | 'FAILED';
  progress: number;
  target?: number;
  current?: number;
  timeLimit?: number;
  elapsed?: number;
}

const MISSION_TEMPLATES: Omit<Mission, 'id' | 'status' | 'progress' | 'current' | 'elapsed'>[] = [
  {
    code: 'CAP-NORTH-01',
    title: 'Northern Airspace Barrier',
    description: 'Vector QRA interceptors to neutralize hostile fighter tracks entering Sector North.',
    objective: 'Neutralize 3 hostile fighter tracks',
    type: 'INTERCEPT',
    target: 3,
    timeLimit: 120
  },
  {
    code: 'QRA-WEST-02',
    title: 'UAS Swarm Containment',
    description: 'Engage and clear low-altitude unmanned aerial contacts along the western corridor.',
    objective: 'Neutralize 5 unmanned contacts',
    type: 'INTERCEPT',
    target: 5,
    timeLimit: 90
  },
  {
    code: 'ADIZ-ALPHA',
    title: 'Command Perimeter Defense',
    description: 'Maintain multi-layer SAM and radar overwatch across the Delhi ADIZ perimeter.',
    objective: 'Zero hostile penetrations of inner ADIZ',
    type: 'DEFEND',
    target: 1,
    timeLimit: 180
  },
  {
    code: 'PATROL-LOC-03',
    title: 'Forward Combat Air Patrol',
    description: 'Deploy and scramble 3 additional air assets to reinforce forward sector coverage.',
    objective: 'Deploy 3 air assets on patrol',
    type: 'PATROL',
    target: 3,
    timeLimit: 60
  },
  {
    code: 'MARITIME-04',
    title: 'Western Maritime Overwatch',
    description: 'Position surface carrier assets along the Arabian Sea surveillance corridor.',
    objective: 'Deploy 1 maritime strike asset',
    type: 'PATROL',
    target: 1,
    timeLimit: 60
  },
];

const DEPLOY_GROUPS = [
  [
    { key: 'SU-30MKI', label: 'SU-30MKI', icon: Plane, color: '#38bdf8' },
    { key: 'TEJAS', label: 'TEJAS', icon: Plane, color: '#38bdf8' },
    { key: 'RAFALE', label: 'RAFALE', icon: Plane, color: '#38bdf8' },
  ],
  [
    { key: 'HAROP', label: 'HAROP UAV', icon: Navigation, color: '#c084fc' },
    { key: 'RUSTOM_II', label: 'RUSTOM-II', icon: Radio, color: '#38bdf8' },
  ],
  [
    { key: 'BRAHMOS_LAUNCHER', label: 'BRAHMOS', icon: Target, color: '#f59e0b' },
    { key: 'AKASH_SAM', label: 'AKASH SAM', icon: Shield, color: '#10b981' },
  ],
  [
    { key: 'VIKRAMADITYA', label: 'CARRIER', icon: Anchor, color: '#38bdf8' },
    { key: 'INS_ARIHANT', label: 'SUBMARINE', icon: Anchor, color: '#60a5fa' },
  ],
] as const;

const App: React.FC = () => {
  const { isAuthenticated } = useAuthStore();
  const { dataMode, setDataMode, circuitBreaker } = useSystemStore();
  const [wsConnected, setWsConnected] = useState(false);
  const [selectedAircraftId, setSelectedAircraftId] = useState<string | null>(null);
  const [eventLog, setEventLog] = useState<EventLogEntry[]>([]);
  const [eventFilter, setEventFilter] = useState<'ALL' | 'COMBAT' | 'ALERT' | 'MISSION' | 'SYSTEM'>('ALL');
  const [threatFilter, setThreatFilter] = useState<'ALL' | 'CRITICAL' | 'HIGH'>('ALL');
  const [deployMode, setDeployMode] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'missions' | 'events' | 'intel' | 'edge' | 'system'>('missions');
  const [simRunning, setSimRunning] = useState(true);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [neutralized, setNeutralized] = useState(0);
  const [alert, setAlert] = useState<{ text: string; tone: 'success' | 'danger' | 'info' } | null>(null);
  const [cockpitPilotId, setCockpitPilotId] = useState<string | null>(null);
  const prevEnemyCount = useRef(0);
  const prevAircraftCount = useRef(0);
  const missionTimerRef = useRef<number | null>(null);

  const enemies = useEnemyStore(s => s.enemies);
  const aircraft = useAircraftStore(s => s.aircraft);

  const showAlert = (text: string, tone: 'success' | 'danger' | 'info' = 'info') => {
    setAlert({ text, tone });
    setTimeout(() => setAlert(null), 3500);
  };

  useEffect(() => {
    const cur = enemies.size;
    const prev = prevEnemyCount.current;
    if (prev > cur) {
      const delta = prev - cur;
      setNeutralized(k => k + delta);
      setMissions(ms => ms.map(m => {
        if (m.status !== 'ACTIVE') return m;
        if (m.type === 'INTERCEPT') {
          const newCurrent = (m.current || 0) + delta;
          const newProgress = Math.min(100, Math.round((newCurrent / (m.target || 1)) * 100));
          if (newProgress >= 100) {
            showAlert(`DIRECTIVE COMPLETE: ${m.code} — ${m.title}`, 'success');
            return { ...m, status: 'COMPLETED', progress: 100, current: newCurrent };
          }
          return { ...m, current: newCurrent, progress: newProgress };
        }
        return m;
      }));
    }
    prevEnemyCount.current = cur;
  }, [enemies.size]);

  useEffect(() => {
    const cur = aircraft.size;
    const prev = prevAircraftCount.current;
    if (cur > prev) {
      setMissions(ms => ms.map(m => {
        if (m.status !== 'ACTIVE' || m.type !== 'PATROL') return m;
        const newCurrent = (m.current || 0) + (cur - prev);
        const newProgress = Math.min(100, Math.round((newCurrent / (m.target || 1)) * 100));
        if (newProgress >= 100) {
          showAlert(`DIRECTIVE COMPLETE: ${m.code} — ${m.title}`, 'success');
          return { ...m, status: 'COMPLETED', progress: 100, current: newCurrent };
        }
        return { ...m, current: newCurrent, progress: newProgress };
      }));
    }
    prevAircraftCount.current = cur;
  }, [aircraft.size]);

  useEffect(() => {
    missionTimerRef.current = window.setInterval(() => {
      setMissions(ms => ms.map(m => {
        if (m.status !== 'ACTIVE' || !m.timeLimit) return m;
        const newElapsed = (m.elapsed || 0) + 1;
        if (newElapsed >= m.timeLimit && m.status === 'ACTIVE') {
          showAlert(`DIRECTIVE EXPIRED: ${m.code} — ${m.title}`, 'danger');
          return { ...m, status: 'FAILED', elapsed: newElapsed };
        }
        return { ...m, elapsed: newElapsed };
      }));
    }, 1000);
    return () => { if (missionTimerRef.current) clearInterval(missionTimerRef.current); };
  }, []);

  const issueMission = () => {
    const remaining = MISSION_TEMPLATES.filter(t => !missions.find(m => m.code === t.code && m.status !== 'FAILED'));
    if (remaining.length === 0) { showAlert('All tactical directives currently issued or completed.', 'info'); return; }
    const template = remaining[Math.floor(Math.random() * remaining.length)];
    const newMission: Mission = { ...template, id: `MSN-${Date.now()}`, status: 'ACTIVE', progress: 0, current: 0, elapsed: 0 };
    setMissions(ms => [newMission, ...ms]);
    showAlert(`TASKING ISSUED: ${template.code} — ${template.title}`, 'info');
  };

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
    });
    appendEvent({
      id: crypto.randomUUID(),
      type: 'SYSTEM',
      message: `TRINETRA C4ISR console active (${dataMode.toUpperCase()} mode).`,
      timestamp: Date.now(),
      severity: 'INFO'
    });
    const t = setTimeout(() => {
      const m1 = MISSION_TEMPLATES[0];
      const m2 = MISSION_TEMPLATES[1];
      setMissions([
        { ...m1, id: 'MSN-001', status: 'ACTIVE', progress: 0, current: 0, elapsed: 0 },
        { ...m2, id: 'MSN-002', status: 'ACTIVE', progress: 0, current: 0, elapsed: 0 },
      ]);
    }, 1500);
    return () => {
      clearTimeout(t);
      clearInterval(checkInterval);
      unsubscribe();
      websocketService.disconnect();
    };
  }, [isAuthenticated, dataMode, appendEvent]);

  const handleSwitchMode = (nextMode: DataMode) => {
    if (nextMode === dataMode) return;
    websocketService.disconnect();
    setDataMode(nextMode);
    setSimRunning(nextMode === 'simulation');
    showAlert(
      nextMode === 'live'
        ? 'Switched to LIVE mode (Spring Gateway :8080 & STOMP :8088)'
        : 'Switched to LOCAL SIMULATION mode (150ms deterministic tick)',
      'info'
    );
  };

  const rankedThreats = useMemo(() => {
    return Array.from(enemies.values())
      .map(enemy => ({ enemy, ...computeAiThreatScore(enemy) }))
      .filter(({ enemy }) => threatFilter === 'ALL' || enemy.threatLevel === threatFilter)
      .sort((a, b) => b.score - a.score);
  }, [enemies, threatFilter]);

  const filteredEvents = useMemo(() => {
    if (eventFilter === 'ALL') return eventLog;
    return eventLog.filter(e => e.type === eventFilter);
  }, [eventLog, eventFilter]);

  if (!isAuthenticated) return <LoginPage />;

  if (cockpitPilotId) {
    return <PilotCockpitView pilotAircraftId={cockpitPilotId} onClose={() => setCockpitPilotId(null)} />;
  }

  const activeMissions = missions.filter(m => m.status === 'ACTIVE').length;
  const completedMissions = missions.filter(m => m.status === 'COMPLETED').length;
  const topThreatScore = rankedThreats.length > 0 ? Math.round(rankedThreats[0].score) : 0;

  return (
    <div className="app-layout">
      <TopBar
        wsConnected={wsConnected}
        simRunning={simRunning}
        activeMissionsCount={activeMissions}
        onSwitchMode={handleSwitchMode}
        onToggleSim={() => {
          if (simRunning) websocketService.pause();
          else websocketService.resume();
          setSimRunning(!simRunning);
        }}
        onResetSim={() => {
          websocketService.reset();
          setNeutralized(0);
          setMissions([]);
          setEventLog([{
            id: crypto.randomUUID(),
            type: 'SYSTEM',
            message: 'Simulation state reset by operator.',
            timestamp: Date.now(),
            severity: 'WARNING'
          }]);
          setSimRunning(true);
          setTimeout(() => {
            const m1 = MISSION_TEMPLATES[0];
            const m2 = MISSION_TEMPLATES[1];
            setMissions([
              { ...m1, id: `MSN-001-${Date.now()}`, status: 'ACTIVE', progress: 0, current: 0, elapsed: 0 },
              { ...m2, id: `MSN-002-${Date.now()}`, status: 'ACTIVE', progress: 0, current: 0, elapsed: 0 },
            ]);
          }, 1500);
        }}
      />

      {alert && (
        <div style={{
          position: 'fixed', top: '68px', left: '50%', transform: 'translateX(-50%)',
          background: 'rgba(10, 16, 24, 0.96)',
          border: `1px solid ${alert.tone === 'danger' ? 'rgba(244, 63, 94, 0.5)' : alert.tone === 'success' ? 'rgba(16, 185, 129, 0.5)' : 'rgba(56, 189, 248, 0.5)'}`,
          color: alert.tone === 'danger' ? '#fb7185' : alert.tone === 'success' ? '#34d399' : '#38bdf8',
          padding: '9px 20px', borderRadius: '6px', fontFamily: 'var(--font-mono)',
          fontSize: '12px', fontWeight: 600, zIndex: 9999,
          boxShadow: '0 10px 30px rgba(0, 0, 0, 0.6)', backdropFilter: 'blur(10px)',
          letterSpacing: '0.8px'
        }}>
          {alert.text}
        </div>
      )}

      <div className="main-area">
        {/* Tactical Map */}
        <div className="map-container">
          <AirspaceMap onAircraftSelect={setSelectedAircraftId} />
          {selectedAircraftId && (
            <AircraftInfoPanel
              aircraftId={selectedAircraftId}
              onClose={() => setSelectedAircraftId(null)}
              onOpenCockpit={(id) => setCockpitPilotId(id)}
            />
          )}

          {/* Sector Telemetry HUD */}
          <div style={{
            position: 'absolute', top: '14px', right: '14px', zIndex: 10,
            background: 'rgba(10, 16, 24, 0.92)', border: '1px solid rgba(148, 163, 184, 0.18)',
            borderRadius: '6px', padding: '10px 14px', backdropFilter: 'blur(10px)',
            fontFamily: 'var(--font-mono)', minWidth: '195px'
          }}>
            <div style={{ color: '#94a3b8', fontSize: '9px', letterSpacing: '1.5px', marginBottom: '8px', borderBottom: '1px solid rgba(148,163,184,0.12)', paddingBottom: '4px' }}>
              SECTOR TELEMETRY
            </div>
            <div style={{ display: 'grid', gap: '5px', fontSize: '11px' }} className="tabular">
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>THREAT INDEX</span>
                <span style={{ color: topThreatScore >= 75 ? '#f43f5e' : topThreatScore >= 50 ? '#f59e0b' : '#10b981', fontWeight: 600 }}>
                  {topThreatScore}/100
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>NEUTRALIZED</span>
                <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{neutralized}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>DIRECTIVES</span>
                <span style={{ color: '#38bdf8', fontWeight: 600 }}>{completedMissions}/{missions.length}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>CIRCUIT BREAKER</span>
                <span style={{
                  color: circuitBreaker.state === 'CLOSED' ? '#10b981' : circuitBreaker.state === 'HALF_OPEN' ? '#f59e0b' : '#f43f5e',
                  fontWeight: 600
                }}>
                  {circuitBreaker.state}
                </span>
              </div>
            </div>
          </div>

          {/* Map Legend */}
          <div style={{
            position: 'absolute', top: '14px', left: '14px',
            background: 'rgba(10, 16, 24, 0.92)', border: '1px solid rgba(148, 163, 184, 0.18)',
            borderRadius: '6px', padding: '10px 12px', backdropFilter: 'blur(10px)', zIndex: 10
          }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748b', marginBottom: '7px', letterSpacing: '1.2px' }}>
              SYMBOLOGY
            </div>
            {[
              { color: '#38bdf8', dashed: false, label: 'Friendly Track' },
              { color: '#f43f5e', dashed: false, label: 'Hostile Contact' },
              { color: '#38bdf8', dashed: true, label: 'Projected Vector' },
              { color: '#10b981', dashed: true, label: 'Radar Coverage' },
              { color: '#f59e0b', dashed: true, label: 'AI Threat Trajectory' }
            ].map(item => (
              <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <div style={{
                  width: '16px',
                  height: 0,
                  borderTop: `2px ${item.dashed ? 'dashed' : 'solid'} ${item.color}`
                }} />
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#94a3b8' }}>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Command Panel */}
        <div className="right-panel">
          <div style={{ display: 'flex', borderBottom: '1px solid var(--border-primary)', background: 'rgba(15, 23, 42, 0.5)' }}>
            {([
              { id: 'missions', label: `TASK (${activeMissions})`, icon: ClipboardList, accent: '#38bdf8' },
              { id: 'events', label: 'EVENTS', icon: Radio, accent: '#10b981' },
              { id: 'intel', label: 'INTEL/AI', icon: Cpu, accent: '#38bdf8' },
              { id: 'edge', label: 'EDGE', icon: ShieldAlert, accent: '#f43f5e' },
              { id: 'system', label: 'SYSTEM', icon: Server, accent: '#f59e0b' },
            ] as const).map(({ id, label, icon: Icon, accent }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  style={{
                    flex: 1,
                    padding: '10px 2px',
                    background: isActive ? 'rgba(148, 163, 184, 0.08)' : 'transparent',
                    border: 'none',
                    borderBottom: isActive ? `2px solid ${accent}` : '2px solid transparent',
                    color: isActive ? accent : '#64748b',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '9px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    letterSpacing: '0.4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    transition: 'all 0.15s'
                  }}
                >
                  <Icon size={11} />
                  {label}
                </button>
              );
            })}
          </div>

          {/* DIRECTIVES TAB */}
          {activeTab === 'missions' && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
              <button
                onClick={issueMission}
                style={{
                  width: '100%', padding: '9px 12px', marginBottom: '12px',
                  background: 'rgba(56, 189, 248, 0.1)',
                  border: '1px solid rgba(56, 189, 248, 0.35)', color: '#38bdf8',
                  fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600,
                  borderRadius: '4px', cursor: 'pointer', letterSpacing: '1px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                }}
              >
                <Plus size={13} />
                ISSUE TACTICAL DIRECTIVE
              </button>

              {missions.length === 0 && (
                <div style={{ color: '#64748b', fontFamily: 'var(--font-mono)', fontSize: '11px', textAlign: 'center', marginTop: '30px' }}>
                  No active directives. Click ISSUE TACTICAL DIRECTIVE to assign tasking.
                </div>
              )}

              {missions.map(m => {
                const timeRemaining = m.timeLimit ? Math.max(0, m.timeLimit - (m.elapsed || 0)) : null;
                const urgentTime = timeRemaining !== null && timeRemaining < 30;
                const statusColor = m.status === 'COMPLETED' ? '#10b981' : m.status === 'FAILED' ? '#f43f5e' : '#38bdf8';
                return (
                  <div key={m.id} style={{
                    background: 'rgba(15, 23, 42, 0.65)',
                    border: '1px solid rgba(148, 163, 184, 0.14)',
                    borderLeft: `3px solid ${statusColor}`,
                    borderRadius: '6px', padding: '11px 12px', marginBottom: '10px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px', gap: '8px' }}>
                      <div>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748b', letterSpacing: '1px' }}>{m.code}</div>
                        <div style={{ fontFamily: 'var(--font-body)', fontSize: '13px', fontWeight: 600, color: '#e2e8f0' }}>{m.title}</div>
                      </div>
                      <div style={{
                        fontSize: '9px', fontFamily: 'var(--font-mono)', padding: '2px 6px', borderRadius: '3px',
                        background: `${statusColor}18`, border: `1px solid ${statusColor}40`, color: statusColor, fontWeight: 600
                      }}>
                        {m.status}
                      </div>
                    </div>
                    <div style={{ fontFamily: 'var(--font-body)', fontSize: '11px', color: '#94a3b8', marginBottom: '8px', lineHeight: 1.4 }}>
                      {m.description}
                    </div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#cbd5e1', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Target size={11} color="#f59e0b" />
                      {m.objective}
                    </div>

                    <div style={{ background: 'rgba(148, 163, 184, 0.12)', borderRadius: '2px', height: '4px', marginBottom: '6px', overflow: 'hidden' }}>
                      <div style={{
                        height: '100%', borderRadius: '2px', transition: 'width 0.4s ease',
                        width: `${m.progress}%`,
                        background: statusColor
                      }} />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '10px' }} className="tabular">
                      <span style={{ color: '#64748b' }}>PROGRESS {m.progress}% ({m.current || 0}/{m.target})</span>
                      {timeRemaining !== null && m.status === 'ACTIVE' && (
                        <span style={{ color: urgentTime ? '#f43f5e' : '#94a3b8', fontWeight: urgentTime ? 700 : 400 }}>
                          T-{Math.floor(timeRemaining / 60)}:{String(timeRemaining % 60).padStart(2, '0')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* EVENTS TAB */}
          {activeTab === 'events' && (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <div style={{ display: 'flex', gap: '4px', padding: '8px 10px', borderBottom: '1px solid var(--border-primary)', flexWrap: 'wrap' }}>
                {(['ALL', 'COMBAT', 'ALERT', 'MISSION', 'SYSTEM'] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => setEventFilter(f)}
                    className={`tactical-btn ${eventFilter === f ? 'info' : ''}`}
                    style={{ padding: '3px 7px', fontSize: '9px' }}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <EventLog entries={filteredEvents} />
            </div>
          )}

          {/* EDGE NODE TAB */}
          {activeTab === 'edge' && (
            <div style={{ flex: 1, overflowY: 'auto' }}>
              <EdgeNodeDashboard />
            </div>
          )}

          {/* SYSTEM & RESILIENCE TAB */}
          {activeTab === 'system' && <SystemArchitecturePanel onSwitchMode={handleSwitchMode} />}

          {/* INTEL & AI TAB */}
          {activeTab === 'intel' && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#94a3b8', letterSpacing: '1.5px', marginBottom: '10px' }}>
                SECTOR METRICS
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '12px' }}>
                {[
                  { label: 'Friendly Assets', value: aircraft.size, color: '#38bdf8' },
                  { label: 'Hostile Tracks', value: enemies.size, color: '#f43f5e' },
                  { label: 'Neutralized', value: neutralized, color: '#10b981' },
                  { label: 'Engine Tick', value: simRunning ? '150ms' : 'PAUSED', color: '#e2e8f0' },
                ].map(stat => (
                  <div key={stat.label} style={{ background: 'rgba(15, 23, 42, 0.65)', border: '1px solid rgba(148, 163, 184, 0.14)', borderRadius: '6px', padding: '10px', textAlign: 'center' }}>
                    <div className="tabular" style={{ color: stat.color, fontFamily: 'var(--font-mono)', fontSize: '18px', fontWeight: 700 }}>{stat.value}</div>
                    <div style={{ color: '#64748b', fontFamily: 'var(--font-mono)', fontSize: '9px', marginTop: '3px', textTransform: 'uppercase' }}>{stat.label}</div>
                  </div>
                ))}
              </div>

              <div style={{
                fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#94a3b8',
                background: 'rgba(15, 23, 42, 0.65)', border: '1px solid rgba(148, 163, 184, 0.14)',
                borderRadius: '6px', padding: '10px', marginBottom: '12px', lineHeight: 1.5
              }}>
                <div style={{ color: '#38bdf8', fontSize: '9px', letterSpacing: '1.2px', marginBottom: '4px' }}>
                  AI THREAT PRIORITIZATION MODEL
                </div>
                <div style={{ color: '#cbd5e1', fontSize: '10px' }}>
                  Score = 0.50(Threat) + 0.30(Velocity) + 0.20(ADIZ Proximity)
                </div>
                <div style={{ color: '#64748b', fontSize: '9px', marginTop: '3px' }}>
                  Dead-reckoning trajectory horizon: +60s (6 waypoints)
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#94a3b8', letterSpacing: '1.2px' }}>
                  PRIORITY QUEUE ({rankedThreats.length})
                </div>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {(['ALL', 'CRITICAL', 'HIGH'] as const).map(f => (
                    <button
                      key={f}
                      onClick={() => setThreatFilter(f)}
                      className={`tactical-btn ${threatFilter === f ? 'danger' : ''}`}
                      style={{ padding: '2px 6px', fontSize: '8px' }}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {rankedThreats.length === 0 ? (
                <div style={{ color: '#64748b', fontFamily: 'var(--font-mono)', fontSize: '10px', textAlign: 'center', padding: '16px' }}>
                  No matching hostile contacts in sector.
                </div>
              ) : (
                rankedThreats.slice(0, 8).map(({ enemy, score, distKm }) => {
                  const color = enemy.threatLevel === 'CRITICAL' ? '#f43f5e'
                    : enemy.threatLevel === 'HIGH' ? '#fb923c'
                    : '#f59e0b';
                  return (
                    <div key={enemy.id} style={{
                      background: 'rgba(15, 23, 42, 0.65)',
                      border: '1px solid rgba(148, 163, 184, 0.14)',
                      borderLeft: `3px solid ${color}`,
                      borderRadius: '5px', padding: '8px 10px', marginBottom: '6px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600, color: '#e2e8f0' }}>
                          {enemy.enemyType || enemy.type}{' '}
                          <span style={{ color: '#64748b', fontSize: '9px' }}>// {enemy.threatLevel}</span>
                        </div>
                        <div className="tabular" style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color }}>
                          {Math.round(score)} PTS
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#94a3b8' }} className="tabular">
                        <span>DIST: {distKm.toFixed(0)} km &middot; SPD: {Math.round(toDisplayKnots(enemy.speed))} kts</span>
                        <button
                          onClick={() => websocketService.targetEnemy(enemy.id)}
                          style={{
                            background: 'rgba(244, 63, 94, 0.14)', border: '1px solid rgba(244, 63, 94, 0.4)',
                            color: '#fb7185', padding: '2px 7px', borderRadius: '3px',
                            fontFamily: 'var(--font-mono)', fontSize: '9px', cursor: 'pointer', fontWeight: 600
                          }}
                        >
                          ENGAGE
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Tactical Asset Deployment Dock */}
      <div className="deploy-bar">
        <div style={{ fontFamily: 'var(--font-mono)', color: '#64748b', fontWeight: 600, letterSpacing: '1.5px', fontSize: '10px', whiteSpace: 'nowrap', marginRight: '4px' }}>
          ASSET DISPATCH
        </div>

        {selectedAircraftId && (
          <button
            onClick={() => setCockpitPilotId(selectedAircraftId)}
            title="Open Fighter Pilot Cockpit HUD"
            className="tactical-btn info"
          >
            <Crosshair size={12} />
            COCKPIT HUD
          </button>
        )}

        {DEPLOY_GROUPS.map((group, gIdx) => (
          <React.Fragment key={gIdx}>
            {gIdx > 0 && <div style={{ width: '1px', height: '18px', background: 'rgba(148,163,184,0.16)' }} />}
            {group.map(({ key, label, icon: Icon, color }) => {
              const active = deployMode === key;
              return (
                <button
                  key={key}
                  onClick={() => setDeployMode(active ? null : key)}
                  className="deploy-btn"
                  style={active ? {
                    borderColor: color,
                    color,
                    background: 'rgba(56, 189, 248, 0.12)'
                  } : undefined}
                >
                  <Icon size={11} color={active ? color : '#64748b'} />
                  {label}
                </button>
              );
            })}
          </React.Fragment>
        ))}

        {deployMode && (
          <div style={{
            marginLeft: 'auto', color: '#f59e0b', fontFamily: 'var(--font-mono)',
            fontSize: '10px', letterSpacing: '1px', display: 'flex', alignItems: 'center', gap: '5px'
          }}>
            <MapPin size={12} />
            SELECT MAP COORDINATE TO DEPLOY {deployMode}
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
