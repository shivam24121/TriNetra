import React from 'react';
import { useAircraftStore } from '../store/aircraftStore';
import { useEnemyStore } from '../store/enemyStore';
import { useMissionStore } from '../store/missionStore';
import { useAuthStore } from '../store/authStore';

interface TopBarProps {
  wsConnected: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({ wsConnected }) => {
  const aircraft = useAircraftStore(s => s.aircraft);
  const enemies = useEnemyStore(s => s.enemies);
  const missions = useMissionStore(s => s.missions);
  const { username, role, logout } = useAuthStore();

  const activeMissions = Array.from(missions.values()).filter(m => m.status === 'ACTIVE').length;
  const criticalThreats = Array.from(enemies.values()).filter(e => e.threatLevel === 'CRITICAL').length;

  return (
    <div className="topbar">
      <div>
        <div className="topbar-logo">TRINETRA</div>
        <div className="topbar-subtitle">Airspace Command Center</div>
      </div>

      <div className="topbar-divider" />

      <div className="topbar-stat">
        <div className="topbar-stat-label">Friendly</div>
        <div className="topbar-stat-value friendly">✈ {aircraft.size}</div>
      </div>

      <div className="topbar-stat">
        <div className="topbar-stat-label">Contacts</div>
        <div className="topbar-stat-value enemy">⚠ {enemies.size}</div>
      </div>

      {criticalThreats > 0 && (
        <div className="topbar-stat">
          <div className="topbar-stat-label">CRITICAL</div>
          <div className="topbar-stat-value enemy" style={{ animation: 'pulse-dot 1s infinite' }}>
            🔴 {criticalThreats}
          </div>
        </div>
      )}

      <div className="topbar-stat">
        <div className="topbar-stat-label">Missions</div>
        <div className="topbar-stat-value mission">◉ {activeMissions}</div>
      </div>

      <div className="topbar-spacer" />

      <div className="status-badge">
        <div className="status-dot" style={{ background: wsConnected ? '#00ff80' : '#ff2244' }} />
        {wsConnected ? 'LIVE FEED ACTIVE' : 'CONNECTING...'}
      </div>

      <div className="topbar-divider" />

      <div style={{ textAlign: 'right' }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--color-accent)' }}>
          {username?.toUpperCase()}
        </div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: 'var(--color-text-dim)' }}>
          {role}
        </div>
      </div>

      <button
        onClick={logout}
        style={{
          background: 'transparent', border: '1px solid rgba(255,34,68,0.3)',
          color: 'rgba(255,34,68,0.7)', borderRadius: '4px',
          padding: '4px 10px', cursor: 'pointer',
          fontFamily: 'var(--font-mono)', fontSize: '10px',
          transition: 'all 0.2s'
        }}
        onMouseEnter={e => (e.currentTarget.style.borderColor = '#ff2244')}
        onMouseLeave={e => (e.currentTarget.style.borderColor = 'rgba(255,34,68,0.3)')}
      >
        LOGOUT
      </button>
    </div>
  );
};
