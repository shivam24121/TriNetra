import React from 'react';
import { useMissionStore } from '../store/missionStore';

export const MissionPanel: React.FC = () => {
  const missions = useMissionStore(s => s.missions);
  const all = Array.from(missions.values())
    .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime())
    .slice(0, 10);

  const active = all.filter(m => m.status === 'ACTIVE').length;

  return (
    <div className="panel-section">
      <div className="panel-header">
        <div className="panel-title">Mission Status</div>
        <div className="panel-badge">{active} ACTIVE</div>
      </div>
      <div className="mission-list">
        {all.length === 0 ? (
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--color-text-dim)', textAlign: 'center', padding: '12px' }}>
            No missions assigned
          </div>
        ) : all.map(m => (
          <div key={m.id} className="mission-item">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="mission-type">{m.missionType}</div>
              <div className={`mission-status-badge ${m.status}`}>{m.status}</div>
            </div>
            <div className="mission-details">
              Aircraft: {m.assignedAircraftId.slice(0, 8)}...
            </div>
            {m.targetEnemyId && (
              <div className="mission-details">
                Target: {m.targetEnemyId.slice(0, 8)}...
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
