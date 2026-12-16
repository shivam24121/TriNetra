import React from 'react';
import { Crosshair, X } from 'lucide-react';
import { useAircraftStore } from '../store/aircraftStore';

interface AircraftInfoPanelProps {
  aircraftId: string | null;
  onClose: () => void;
  onOpenCockpit?: (id: string) => void;
}

const StatusColors: Record<string, string> = {
  ACTIVE: '#10b981',
  PATROLLING: '#38bdf8',
  ENGAGING: '#f59e0b',
  RETURNING: '#eab308',
  DESTROYED: '#f43f5e',
  STATIONARY: '#94a3b8'
};

export const AircraftInfoPanel: React.FC<AircraftInfoPanelProps> = ({ aircraftId, onClose, onOpenCockpit }) => {
  const aircraft = useAircraftStore(s => aircraftId ? s.aircraft.get(aircraftId) : undefined);

  if (!aircraft) return null;

  const statusColor = StatusColors[aircraft.status] || '#38bdf8';

  return (
    <div style={{
      position: 'absolute',
      bottom: '16px',
      left: '16px',
      width: '286px',
      background: 'rgba(10, 16, 24, 0.95)',
      border: '1px solid rgba(148, 163, 184, 0.22)',
      borderRadius: '8px',
      backdropFilter: 'blur(12px)',
      zIndex: 50,
      overflow: 'hidden',
      boxShadow: '0 12px 32px rgba(0, 0, 0, 0.55)'
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        padding: '12px 14px',
        background: 'rgba(15, 23, 42, 0.75)',
        borderBottom: '1px solid rgba(148, 163, 184, 0.14)'
      }}>
        <div>
          <div style={{
            fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700,
            color: '#38bdf8', letterSpacing: '1.5px', lineHeight: 1.1
          }}>
            {aircraft.callSign}
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: 'var(--color-text-secondary)', marginTop: 3 }}>
            {aircraft.model} &middot; {aircraft.type}
            {aircraft.pilotName && <div style={{ color: '#94a3b8', marginTop: 2 }}>OPERATOR: {aircraft.pilotName}</div>}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{
            fontFamily: 'var(--font-mono)', fontSize: '9px', padding: '2px 7px',
            background: `${statusColor}18`,
            border: `1px solid ${statusColor}45`,
            borderRadius: '4px', color: statusColor, fontWeight: 600
          }}>
            {aircraft.status}
          </div>
          <button
            onClick={onClose}
            aria-label="Close telemetry panel"
            style={{
              background: 'transparent', border: 'none', color: 'var(--color-text-dim)',
              cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center'
            }}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Telemetry Grid */}
      <div style={{ padding: '12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
        <TelemetryItem label="SPEED" value={`${Math.round(aircraft.speed)} KTS`} color="#e2e8f0" />
        <TelemetryItem label="ALTITUDE" value={`${Math.round(aircraft.altitude / 1000)}K FT`} color="#e2e8f0" />
        <TelemetryItem label="HEADING" value={`${Math.round(aircraft.heading)}°`} color="#38bdf8" />
        <TelemetryItem label="FUEL" value={`${Math.round(aircraft.fuelLevel)}%`}
          color={aircraft.fuelLevel < 20 ? '#f43f5e' : aircraft.fuelLevel < 50 ? '#f59e0b' : '#10b981'} />
        <TelemetryItem label="LATITUDE" value={aircraft.latitude.toFixed(4)} color="#94a3b8" />
        <TelemetryItem label="LONGITUDE" value={aircraft.longitude.toFixed(4)} color="#94a3b8" />
        {aircraft.lockedHostileId && (
          <div style={{
            gridColumn: '1 / -1', background: 'rgba(244, 63, 94, 0.1)',
            border: '1px solid rgba(244, 63, 94, 0.4)', padding: '6px 8px',
            borderRadius: '4px', textAlign: 'center'
          }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#fb7185', marginBottom: '2px', letterSpacing: '1px' }}>
              FIRE CONTROL LOCK
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: '#e2e8f0', fontWeight: 600 }}>
              TGT // {aircraft.lockedHostileId.slice(0, 18)}
            </div>
          </div>
        )}
      </div>

      {/* Fuel bar */}
      <div style={{ padding: '0 12px 12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '9px', color: 'var(--color-text-dim)', marginBottom: '4px' }}>
          <span>FUEL RESERVE</span>
          <span className="tabular">{Math.round(aircraft.fuelLevel)}%</span>
        </div>
        <div style={{ height: '4px', background: 'rgba(148, 163, 184, 0.12)', borderRadius: '2px', overflow: 'hidden' }}>
          <div style={{
            height: '100%', borderRadius: '2px',
            width: `${aircraft.fuelLevel}%`,
            background: aircraft.fuelLevel < 20 ? '#f43f5e' : aircraft.fuelLevel < 50 ? '#f59e0b' : '#10b981',
            transition: 'width 0.4s ease, background 0.3s'
          }} />
        </div>
      </div>

      {/* Cockpit HUD Launch */}
      {onOpenCockpit && (
        <div style={{ padding: '0 12px 12px' }}>
          <button
            onClick={() => onOpenCockpit(aircraft.id)}
            style={{
              width: '100%', padding: '8px 0',
              background: 'rgba(56, 189, 248, 0.12)',
              border: '1px solid rgba(56, 189, 248, 0.4)',
              color: '#38bdf8', fontFamily: 'var(--font-mono)',
              fontSize: '10px', fontWeight: 600, letterSpacing: '1.5px',
              cursor: 'pointer', borderRadius: '4px',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              transition: 'all 0.15s'
            }}
          >
            <Crosshair size={13} />
            OPEN COCKPIT HUD
          </button>
        </div>
      )}
    </div>
  );
};

const TelemetryItem: React.FC<{label: string; value: string; color: string}> = ({ label, value, color }) => (
  <div style={{
    background: 'rgba(15, 23, 42, 0.6)',
    border: '1px solid rgba(148, 163, 184, 0.12)',
    borderRadius: '4px',
    padding: '6px 8px'
  }}>
    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '8px', color: 'var(--color-text-dim)', marginBottom: '2px', letterSpacing: '0.8px' }}>
      {label}
    </div>
    <div className="tabular" style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', fontWeight: 600, color }}>
      {value}
    </div>
  </div>
);
