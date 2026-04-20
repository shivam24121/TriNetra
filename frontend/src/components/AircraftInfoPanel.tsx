import React from 'react';
import { useAircraftStore } from '../store/aircraftStore';
import { Aircraft } from '../types/types';

interface AircraftInfoPanelProps {
  aircraftId: string | null;
  onClose: () => void;
}

const StatusColors: Record<string, string> = {
  ACTIVE: '#00ff80',
  PATROLLING: '#00a8ff',
  ENGAGING: '#ff8800',
  RETURNING: '#ffcc00',
  DESTROYED: '#ff2244'
};

export const AircraftInfoPanel: React.FC<AircraftInfoPanelProps> = ({ aircraftId, onClose }) => {
  const aircraft = useAircraftStore(s => aircraftId ? s.aircraft.get(aircraftId) : undefined);

  if (!aircraft) return null;

  return (
    <div style={{
      position: 'absolute',
      bottom: '20px',
      left: '20px',
      width: '280px',
      background: 'rgba(8, 18, 30, 0.95)',
      border: '1px solid rgba(0, 168, 255, 0.4)',
      borderRadius: '8px',
      backdropFilter: 'blur(12px)',
      zIndex: 50,
      overflow: 'hidden',
      boxShadow: '0 0 30px rgba(0, 168, 255, 0.15)'
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '10px 14px',
        background: 'rgba(0, 168, 255, 0.05)',
        borderBottom: '1px solid rgba(0, 168, 255, 0.15)'
      }}>
        <div>
          <div style={{
            fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: '700',
            color: '#00a8ff', letterSpacing: '2px'
          }}>
            {aircraft.callSign}
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: 'var(--color-text-dim)' }}>
            [ {aircraft.model} • {aircraft.type} ]
            {aircraft.pilotName && <><br/>PILOT: <span style={{color: '#00ff80'}}>{aircraft.pilotName}</span></>}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
          <div style={{
            fontFamily: 'var(--font-mono)', fontSize: '9px', padding: '2px 8px',
            background: `${StatusColors[aircraft.status]}15`,
            border: `1px solid ${StatusColors[aircraft.status]}40`,
            borderRadius: '10px', color: StatusColors[aircraft.status]
          }}>
            {aircraft.status}
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent', border: 'none', color: 'var(--color-text-dim)',
              cursor: 'pointer', fontSize: '14px', padding: '2px 4px'
            }}
          >✕</button>
        </div>
      </div>

      {/* Telemetry Grid */}
      <div style={{ padding: '12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
        <TelemetryItem label="SPEED" value={`${Math.round(aircraft.speed)} KTS`} color="#00a8ff" />
        <TelemetryItem label="ALTITUDE" value={`${Math.round(aircraft.altitude / 1000)}K FT`} color="#00a8ff" />
        <TelemetryItem label="HEADING" value={`${Math.round(aircraft.heading)}°`} color="#00a8ff" />
        <TelemetryItem label="FUEL" value={`${Math.round(aircraft.fuelLevel)}%`}
          color={aircraft.fuelLevel < 20 ? '#ff2244' : aircraft.fuelLevel < 50 ? '#ffcc00' : '#00ff80'} />
        <TelemetryItem label="LAT" value={aircraft.latitude.toFixed(4)} color="rgba(0,168,255,0.7)" />
        <TelemetryItem label="LNG" value={aircraft.longitude.toFixed(4)} color="rgba(0,168,255,0.7)" />
        {aircraft.lockedHostileId && (
          <div style={{ gridColumn: '1 / -1', background: 'rgba(255,34,68,0.1)', border: '1px solid #ff2244', padding: '6px', borderRadius: '4px', textAlign: 'center' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#ff2244', marginBottom: '2px' }}>WEAPON SYSTEM LOCK</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '14px', color: '#ff2244', fontWeight: 600 }}>TGT: {aircraft.lockedHostileId}</div>
          </div>
        )}
      </div>

      {/* Fuel bar */}
      <div style={{ padding: '0 12px 12px' }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: 'var(--color-text-dim)', marginBottom: '4px' }}>
          FUEL STATUS
        </div>
        <div style={{ height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '2px' }}>
          <div style={{
            height: '100%', borderRadius: '2px',
            width: `${aircraft.fuelLevel}%`,
            background: aircraft.fuelLevel < 20 ? '#ff2244' : aircraft.fuelLevel < 50 ? '#ffcc00' : '#00ff80',
            transition: 'width 0.5s ease, background 0.3s'
          }} />
        </div>
      </div>
    </div>
  );
};

const TelemetryItem: React.FC<{label: string; value: string; color: string}> = ({ label, value, color }) => (
  <div style={{
    background: 'rgba(0, 168, 255, 0.04)',
    border: '1px solid rgba(0, 168, 255, 0.1)',
    borderRadius: '4px',
    padding: '6px 8px'
  }}>
    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '8px', color: 'var(--color-text-dim)', marginBottom: '3px' }}>
      {label}
    </div>
    <div style={{ fontFamily: 'var(--font-display)', fontSize: '14px', fontWeight: '600', color }}>
      {value}
    </div>
  </div>
);
