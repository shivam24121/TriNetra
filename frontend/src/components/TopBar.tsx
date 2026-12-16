import React, { useEffect, useState } from 'react';
import { Radar, Plane, AlertTriangle, Activity, Pause, Play, RotateCcw, LogOut, Clock } from 'lucide-react';
import { useAircraftStore } from '../store/aircraftStore';
import { useEnemyStore } from '../store/enemyStore';
import { useAuthStore } from '../store/authStore';
import { useSystemStore } from '../store/systemStore';
import { formatUtcTime } from '../utils/tacticalMath';

interface TopBarProps {
  wsConnected: boolean;
  simRunning: boolean;
  activeMissionsCount: number;
  onToggleSim: () => void;
  onResetSim: () => void;
  onSwitchMode: (mode: 'simulation' | 'live') => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  wsConnected,
  simRunning,
  activeMissionsCount,
  onToggleSim,
  onResetSim,
  onSwitchMode
}) => {
  const aircraft = useAircraftStore(s => s.aircraft);
  const enemies = useEnemyStore(s => s.enemies);
  const { username, role, logout } = useAuthStore();
  const { dataMode, liveBackendStatus } = useSystemStore();
  const [zuluTime, setZuluTime] = useState(() => formatUtcTime());

  useEffect(() => {
    const timer = setInterval(() => setZuluTime(formatUtcTime()), 1000);
    return () => clearInterval(timer);
  }, []);

  const criticalThreats = Array.from(enemies.values()).filter(e => e.threatLevel === 'CRITICAL').length;

  return (
    <div className="topbar">
      <div className="topbar-brand">
        <div className="topbar-brand-icon">
          <Radar size={16} />
        </div>
        <div>
          <div className="topbar-logo">TRINETRA</div>
          <div className="topbar-subtitle">C4ISR Airspace Surveillance</div>
        </div>
      </div>

      <div className="topbar-divider" />

      <div className="topbar-stat">
        <div className="topbar-stat-label">Friendly Assets</div>
        <div className="topbar-stat-value friendly">
          <Plane size={13} />
          {aircraft.size}
        </div>
      </div>

      <div className="topbar-stat">
        <div className="topbar-stat-label">Hostile Tracks</div>
        <div className="topbar-stat-value enemy">
          <AlertTriangle size={13} />
          {enemies.size}
        </div>
      </div>

      {criticalThreats > 0 && (
        <div className="topbar-stat">
          <div className="topbar-stat-label">Critical</div>
          <div className="topbar-stat-value enemy">
            {criticalThreats}
          </div>
        </div>
      )}

      <div className="topbar-stat">
        <div className="topbar-stat-label">Directives</div>
        <div className="topbar-stat-value mission">
          <Activity size={13} />
          {activeMissionsCount}
        </div>
      </div>

      <div className="topbar-spacer" />

      <div className="tabular" style={{
        display: 'flex', alignItems: 'center', gap: '5px',
        fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#94a3b8'
      }}>
        <Clock size={12} color="#64748b" />
        {zuluTime}
      </div>

      <button
        onClick={() => onSwitchMode(dataMode === 'simulation' ? 'live' : 'simulation')}
        title="Toggle between Local Simulation Engine and Live Spring Boot Gateway"
        className={`tactical-btn ${dataMode === 'live' ? 'info' : 'success'}`}
      >
        {dataMode === 'live'
          ? `LIVE (${liveBackendStatus})`
          : 'MODE: SIM (150MS)'}
      </button>

      <div className={`status-badge ${!simRunning ? 'paused' : ''}`}>
        <div
          className="status-dot"
          style={{
            background: !wsConnected ? '#f43f5e' : simRunning ? '#10b981' : '#f59e0b',
            animation: simRunning ? 'pulse-dot 2s infinite' : 'none'
          }}
        />
        {!wsConnected ? 'OFFLINE' : simRunning ? 'STREAM ACTIVE' : 'PAUSED'}
      </div>

      <div style={{ display: 'flex', gap: '6px' }}>
        <button
          onClick={onToggleSim}
          title={simRunning ? 'Pause simulation' : 'Resume simulation'}
          className={`tactical-btn ${simRunning ? 'danger' : 'success'}`}
        >
          {simRunning ? <Pause size={12} /> : <Play size={12} />}
          {simRunning ? 'PAUSE' : 'RESUME'}
        </button>

        <button
          onClick={onResetSim}
          title="Reset simulation state"
          className="tactical-btn info"
        >
          <RotateCcw size={12} />
          RESET
        </button>
      </div>

      <div className="topbar-divider" />

      <div style={{ textAlign: 'right' }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--color-text-primary)' }}>
          {username?.toUpperCase()}
        </div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: 'var(--color-text-dim)' }}>
          {role}
        </div>
      </div>

      <button onClick={logout} className="tactical-btn" title="Sign out">
        <LogOut size={12} />
        SIGN OUT
      </button>
    </div>
  );
};
