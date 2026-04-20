import React from 'react';
import { useEnemyStore } from '../store/enemyStore';

export const AlertPanel: React.FC = () => {
  const enemies = useEnemyStore(s => s.enemies);
  const criticals = Array.from(enemies.values()).filter(e => e.threatLevel === 'CRITICAL' || e.threatLevel === 'HIGH');

  if (criticals.length === 0) return null;

  return (
    <div className="panel-section">
      <div className="panel-header">
        <div className="panel-title" style={{ color: '#ff2244' }}>⚠ THREAT ALERTS</div>
        <div className="panel-badge" style={{ background: 'rgba(255,34,68,0.1)', borderColor: 'rgba(255,34,68,0.3)', color: '#ff2244' }}>
          {criticals.length}
        </div>
      </div>
      <div className="alert-panel">
        {criticals.map(enemy => (
          <div key={enemy.id} className={`alert-item ${enemy.threatLevel}`}>
            <div className="alert-text">
              <span style={{ color: enemy.threatLevel === 'CRITICAL' ? '#ff2244' : '#ff8800' }}>
                [{enemy.threatLevel}]
              </span>{' '}
              {enemy.type} detected at ({enemy.latitude.toFixed(2)}, {enemy.longitude.toFixed(2)})
              – {Math.round(enemy.speed)} kts
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
