import React, { useEffect, useState, useRef } from 'react';
import { Crosshair, Radio, X, AlertTriangle, Lock } from 'lucide-react';
import { useAircraftStore } from '../store/aircraftStore';
import { useEnemyStore } from '../store/enemyStore';
import { Aircraft, EnemyAircraft } from '../types/types';
import { websocketService } from '../services/websocketService';
import { haversineKm, bearingDeg, knotsToMach } from '../utils/tacticalMath';

interface PilotCockpitViewProps {
  pilotAircraftId: string;
  onClose: () => void;
}

const RadarScope: React.FC<{
  aircraft: Aircraft;
  target: EnemyAircraft | null;
  radarRange: number;
}> = ({ aircraft, target, radarRange }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sweepAngle = useRef(0);
  const aircraftRef = useRef(aircraft);
  const targetRef = useRef(target);
  const radarRangeRef = useRef(radarRange);

  aircraftRef.current = aircraft;
  targetRef.current = target;
  radarRangeRef.current = radarRange;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const r = cx - 10;
    let frameId = 0;

    const animate = () => {
      const curAircraft = aircraftRef.current;
      const curTarget = targetRef.current;
      const curRange = radarRangeRef.current;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#050a0e';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      [0.25, 0.5, 0.75, 1.0].forEach(factor => {
        ctx.beginPath();
        ctx.arc(cx, cy, r * factor, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.18)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
        ctx.font = '9px monospace';
        ctx.fillText(`${(curRange * factor).toFixed(0)}km`, cx + 4, cy - r * factor + 12);
      });

      ctx.strokeStyle = 'rgba(16, 185, 129, 0.15)';
      ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, canvas.height); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(canvas.width, cy); ctx.stroke();

      ['N', 'E', 'S', 'W'].forEach((dir, i) => {
        const a = (i * 90 - 90) * Math.PI / 180;
        const lx = cx + Math.cos(a) * (r + 8);
        const ly = cy + Math.sin(a) * (r + 8);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
        ctx.font = 'bold 9px monospace';
        ctx.fillText(dir, lx - 4, ly + 4);
      });

      sweepAngle.current = (sweepAngle.current + 2) % 360;
      const sweepRad = (sweepAngle.current - 90) * Math.PI / 180;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      const sweepWidth = 40 * Math.PI / 180;
      ctx.arc(cx, cy, r, sweepRad - sweepWidth, sweepRad);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(sweepRad) * r, cy + Math.sin(sweepRad) * r);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (curTarget) {
        const distKm = haversineKm(curAircraft.latitude, curAircraft.longitude, curTarget.latitude, curTarget.longitude);
        const bearingRad = (bearingDeg(curAircraft.latitude, curAircraft.longitude, curTarget.latitude, curTarget.longitude) - 90) * Math.PI / 180;
        const plotR = Math.min((distKm / curRange) * r, r - 5);
        const px = cx + Math.cos(bearingRad) * plotR;
        const py = cy + Math.sin(bearingRad) * plotR;

        ctx.beginPath();
        ctx.arc(px, py, 8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(244, 63, 94, 0.2)';
        ctx.fill();

        const lockRadius = 10 + Math.sin(Date.now() / 300) * 2;
        ctx.beginPath();
        ctx.arc(px, py, lockRadius, 0, Math.PI * 2);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#f43f5e';
        ctx.fill();

        ctx.fillStyle = '#fb7185';
        ctx.font = 'bold 9px monospace';
        ctx.fillText(`${curTarget.enemyType}`, px + 10, py - 4);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
        ctx.font = '8px monospace';
        ctx.fillText(`${distKm.toFixed(1)}km`, px + 10, py + 6);
      }

      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();

      frameId = requestAnimationFrame(animate);
    };
    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={220}
      height={220}
      style={{ borderRadius: '50%', border: '1px solid rgba(16, 185, 129, 0.35)' }}
    />
  );
};

const ArcGauge: React.FC<{
  value: number; max: number; label: string; unit: string;
  color: string; warningAt?: number;
}> = ({ value, max, label, unit, color, warningAt }) => {
  const pct = Math.min(1, value / max);
  const isWarn = warningAt !== undefined && value <= warningAt;
  const displayColor = isWarn ? '#f43f5e' : color;
  const angle = pct * 270 - 135;
  const cx = 60, cy = 60, r = 48;
  const toXY = (deg: number) => ({
    x: cx + r * Math.cos((deg * Math.PI) / 180),
    y: cy + r * Math.sin((deg * Math.PI) / 180),
  });
  const start = toXY(-135);
  const end = toXY(angle);
  const largeArc = pct > 0.5 ? 1 : 0;

  return (
    <div style={{ textAlign: 'center', position: 'relative' }}>
      <svg width={120} height={80} viewBox="0 0 120 80" style={{ overflow: 'visible' }}>
        <path
          d={`M ${cx + r * Math.cos(-135 * Math.PI / 180)} ${cy + r * Math.sin(-135 * Math.PI / 180)}
              A ${r} ${r} 0 1 1 ${cx + r * Math.cos(135 * Math.PI / 180)} ${cy + r * Math.sin(135 * Math.PI / 180)}`}
          fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth={6} strokeLinecap="round"
        />
        {pct > 0 && (
          <path
            d={`M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`}
            fill="none" stroke={displayColor} strokeWidth={6} strokeLinecap="round"
            style={{ transition: 'all 0.3s ease' }}
          />
        )}
        <text x={cx} y={cy - 4} textAnchor="middle" fill={displayColor}
          fontSize={14} fontWeight="bold" fontFamily="monospace">
          {typeof value === 'number' ? (value >= 100 ? value.toFixed(0) : value.toFixed(1)) : value}
        </text>
        <text x={cx} y={cy + 10} textAnchor="middle" fill="#64748b"
          fontSize={8} fontFamily="monospace">
          {unit}
        </text>
      </svg>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#64748b', marginTop: -8, letterSpacing: '1px' }}>
        {label}
      </div>
    </div>
  );
};

const HeadingCompass: React.FC<{ heading: number; targetBearing?: number }> = ({ heading, targetBearing }) => {
  const size = 110;
  const cx = size / 2, cy = size / 2, r = 46;

  return (
    <svg width={size} height={size} style={{ overflow: 'visible' }}>
      <circle cx={cx} cy={cy} r={r + 6} fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth={1} />
      <circle cx={cx} cy={cy} r={r} fill="rgba(6,10,15,0.9)" stroke="rgba(16,185,129,0.28)" strokeWidth={1.5} />

      {[{ d: 'N', a: -90 }, { d: 'E', a: 0 }, { d: 'S', a: 90 }, { d: 'W', a: 180 }].map(({ d, a }) => {
        const rad = (a * Math.PI) / 180;
        return (
          <text key={d} x={cx + (r - 12) * Math.cos(rad)} y={cy + (r - 12) * Math.sin(rad) + 4}
            textAnchor="middle" fill={d === 'N' ? '#f43f5e' : '#94a3b8'}
            fontSize={9} fontWeight="bold" fontFamily="monospace">{d}</text>
        );
      })}

      {Array.from({ length: 36 }, (_, i) => {
        const a = (i * 10 - 90) * Math.PI / 180;
        const inner = i % 3 === 0 ? r - 16 : r - 10;
        return (
          <line key={i} x1={cx + inner * Math.cos(a)} y1={cy + inner * Math.sin(a)}
            x2={cx + (r - 4) * Math.cos(a)} y2={cy + (r - 4) * Math.sin(a)}
            stroke={i % 3 === 0 ? 'rgba(148,163,184,0.5)' : 'rgba(148,163,184,0.2)'}
            strokeWidth={i % 3 === 0 ? 1.5 : 0.8} />
        );
      })}

      {targetBearing !== undefined && (
        <line
          x1={cx} y1={cy}
          x2={cx + (r - 6) * Math.cos(((targetBearing - 90) * Math.PI) / 180)}
          y2={cy + (r - 6) * Math.sin(((targetBearing - 90) * Math.PI) / 180)}
          stroke="#f43f5e" strokeWidth={1.5} strokeDasharray="3,3"
        />
      )}

      <line x1={cx} y1={cy}
        x2={cx + (r - 8) * Math.cos(((heading - 90) * Math.PI) / 180)}
        y2={cy + (r - 8) * Math.sin(((heading - 90) * Math.PI) / 180)}
        stroke="#38bdf8" strokeWidth={2.5}
      />
      <circle cx={cx} cy={cy} r={3} fill="#38bdf8" />

      <text x={cx} y={cy + r + 18} textAnchor="middle"
        fill="#38bdf8" fontSize={13} fontWeight="bold" fontFamily="monospace">
        {heading.toFixed(0).padStart(3, '0')}°
      </text>
    </svg>
  );
};

export const PilotCockpitView: React.FC<PilotCockpitViewProps> = ({ pilotAircraftId, onClose }) => {
  const aircraft = useAircraftStore(s => s.aircraft.get(pilotAircraftId));
  const enemies = useEnemyStore(s => s.enemies);
  const [eventLog, setEventLog] = useState<string[]>([]);
  const [missilesFired, setMissilesFired] = useState(0);
  const [missilesRemaining, setMissilesRemaining] = useState(4);
  const [gcas, setGcas] = useState(false);
  const [radarRange] = useState(150);
  const [weaponMode, setWeaponMode] = useState<'AAM' | 'BVR' | 'GUNS'>('AAM');
  const [lockProgress, setLockProgress] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const lockIntervalRef = useRef<number | null>(null);

  const target: EnemyAircraft | null = aircraft?.lockedHostileId
    ? (enemies.get(aircraft.lockedHostileId) ?? null)
    : null;

  const distToTarget = target && aircraft
    ? haversineKm(aircraft.latitude, aircraft.longitude, target.latitude, target.longitude)
    : null;

  const bearingToTarget = target && aircraft
    ? bearingDeg(aircraft.latitude, aircraft.longitude, target.latitude, target.longitude)
    : null;

  const machNumber = aircraft ? knotsToMach(aircraft.speed) : 0;
  const gLoad = aircraft ? Math.min(9.0, (aircraft.speed / 500) * 2.5) : 0;

  const addLog = (msg: string) => {
    const time = new Date().toTimeString().slice(0, 8);
    setEventLog(prev => [`[${time}] ${msg}`, ...prev.slice(0, 14)]);
  };

  useEffect(() => {
    if (aircraft && aircraft.altitude < 5000) {
      setGcas(true);
      addLog('GCAS ALERT: LOW ALTITUDE TERRAIN WARNING');
    } else {
      setGcas(false);
    }
  }, [aircraft?.altitude]);

  useEffect(() => {
    if (target && !isLocked) {
      setLockProgress(0);
      if (lockIntervalRef.current) clearInterval(lockIntervalRef.current);
      lockIntervalRef.current = window.setInterval(() => {
        setLockProgress(p => {
          if (p >= 100) {
            clearInterval(lockIntervalRef.current!);
            setIsLocked(true);
            addLog(`RADAR LOCK: ${target.enemyType} @ ${distToTarget?.toFixed(1)}km`);
            return 100;
          }
          return p + 5;
        });
      }, 100);
    } else if (!target) {
      setIsLocked(false);
      setLockProgress(0);
      if (lockIntervalRef.current) clearInterval(lockIntervalRef.current);
    }
    return () => { if (lockIntervalRef.current) clearInterval(lockIntervalRef.current); };
  }, [target?.id]);

  const fireMissile = () => {
    if (!target || !isLocked || missilesRemaining <= 0) return;
    setMissilesRemaining(r => r - 1);
    setMissilesFired(f => f + 1);
    addLog(`FOX-3 (${weaponMode}) LAUNCHED: ${target.enemyType} @ ${distToTarget?.toFixed(1)}km BRG ${bearingToTarget?.toFixed(0)}°`);
    websocketService.targetEnemy(target.id);
    setTimeout(() => {
      setIsLocked(false);
      setLockProgress(0);
      addLog('POST-LAUNCH: Resuming sector radar scan');
    }, 2000);
  };

  if (!aircraft) {
    return (
      <div style={{ ...cockpitOverlay, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: '#94a3b8', fontFamily: 'var(--font-mono)', textAlign: 'center' }}>
          <Radio size={28} style={{ marginBottom: 12, color: '#38bdf8' }} />
          <div>Aircraft telemetry unavailable or offline.</div>
          <button onClick={onClose} className="tactical-btn info" style={{ marginTop: 16 }}>RETURN TO MAP</button>
        </div>
      </div>
    );
  }

  const fuelCritical = aircraft.fuelLevel < 15;
  const altitudeCritical = aircraft.altitude < 5000;
  const missilesCritical = missilesRemaining === 0;

  return (
    <div style={cockpitOverlay}>
      {/* Top HUD Bar */}
      <div style={topBar}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ color: '#38bdf8', fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, letterSpacing: '1.5px' }}>
            {aircraft.callSign}
          </div>
          <div style={{ color: '#64748b', fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.8px' }}>
            {aircraft.type} &middot; {aircraft.model}
          </div>
          <div style={{ color: aircraft.status === 'ENGAGING' ? '#f59e0b' : '#10b981', fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600 }}>
            STATUS // {aircraft.status}
          </div>
        </div>

        <div style={{ textAlign: 'center' }}>
          <div style={{ color: '#64748b', fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '2px', marginBottom: 4 }}>COCKPIT TELEMETRY HUD</div>
          {target ? (
            <div style={{
              background: target.threatLevel === 'CRITICAL' ? 'rgba(244,63,94,0.14)' : 'rgba(245,158,11,0.14)',
              border: `1px solid ${target.threatLevel === 'CRITICAL' ? 'rgba(244,63,94,0.45)' : 'rgba(245,158,11,0.45)'}`,
              borderRadius: 4, padding: '4px 12px',
              color: target.threatLevel === 'CRITICAL' ? '#fb7185' : '#fbbf24',
              fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 600, letterSpacing: '1px',
              display: 'inline-flex', alignItems: 'center', gap: 6
            }}>
              <Crosshair size={12} />
              {target.threatLevel} CONTACT // {target.enemyType}
            </div>
          ) : (
            <div style={{ color: '#64748b', fontFamily: 'var(--font-mono)', fontSize: 11 }}>SCANNING SECTOR // NO TARGET LOCKED</div>
          )}
        </div>

        <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
          <button onClick={onClose} className="tactical-btn" style={{ padding: '4px 10px', fontSize: 10 }}>
            <X size={12} />
            EXIT COCKPIT
          </button>
          <div style={{ color: '#64748b', fontFamily: 'var(--font-mono)', fontSize: 9 }}>
            OPERATOR: {aircraft.pilotName ?? 'UNKNOWN'}
          </div>
        </div>
      </div>

      {gcas && (
        <div style={{
          background: 'rgba(244,63,94,0.9)', padding: '6px 20px', textAlign: 'center',
          fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color: '#fff',
          letterSpacing: '2px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8
        }}>
          <AlertTriangle size={14} />
          GCAS WARNING — LOW ALTITUDE TERRAIN PROXIMITY
        </div>
      )}

      <div style={mainArea}>
        {/* LEFT PANEL */}
        <div style={sidePanel}>
          <div style={panelLabel}>FLIGHT TELEMETRY</div>
          <ArcGauge value={machNumber} max={2.5} label="MACH" unit="M" color="#38bdf8" />
          <ArcGauge value={aircraft.altitude / 1000} max={60} label="ALTITUDE" unit="kft" color="#10b981" warningAt={5} />
          <ArcGauge value={aircraft.fuelLevel} max={100} label="FUEL" unit="%" color="#f59e0b" warningAt={15} />
          <ArcGauge value={gLoad} max={9} label="G-LOAD" unit="G" color="#fb923c" warningAt={8} />
          <div style={{ marginTop: 8 }}>
            <div style={panelLabel}>NAVIGATION</div>
            <div style={dataRow}><span style={dataLabel}>LAT</span><span style={dataValue}>{aircraft.latitude.toFixed(4)}°</span></div>
            <div style={dataRow}><span style={dataLabel}>LNG</span><span style={dataValue}>{aircraft.longitude.toFixed(4)}°</span></div>
            <div style={dataRow}><span style={dataLabel}>TAS</span><span style={dataValue}>{aircraft.speed.toFixed(0)} kts</span></div>
          </div>
        </div>

        {/* CENTER */}
        <div style={centerPanel}>
          <div style={{ marginBottom: 14 }}>
            <div style={{ ...panelLabel, textAlign: 'center', marginBottom: 8 }}>
              FIRE CONTROL RADAR — {radarRange}KM
            </div>
            <RadarScope aircraft={aircraft} target={target} radarRange={radarRange} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
            <div>
              <div style={{ ...panelLabel, textAlign: 'center', marginBottom: 4 }}>HEADING</div>
              <HeadingCompass
                heading={aircraft.heading}
                targetBearing={bearingToTarget ?? undefined}
              />
            </div>
          </div>

          <div style={{ width: '100%', maxWidth: 320, marginBottom: 12 }}>
            <div style={{ ...panelLabel, display: 'flex', justifyContent: 'space-between' }}>
              <span>RADAR LOCK</span>
              <span style={{ color: isLocked ? '#10b981' : '#f59e0b', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                {isLocked ? <><Lock size={10} /> LOCKED</> : `${lockProgress}%`}
              </span>
            </div>
            <div style={{ background: 'rgba(148,163,184,0.12)', borderRadius: 3, height: 5, overflow: 'hidden' }}>
              <div style={{
                height: '100%', width: `${lockProgress}%`, borderRadius: 3,
                background: isLocked ? '#10b981' : '#f59e0b',
                transition: 'width 0.1s ease'
              }} />
            </div>
          </div>

          <div style={{ width: '100%', maxWidth: 320, marginBottom: 12 }}>
            <div style={panelLabel}>ORDNANCE MODE</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['AAM', 'BVR', 'GUNS'] as const).map(mode => (
                <button key={mode} onClick={() => setWeaponMode(mode)} style={{
                  flex: 1, padding: '6px 0', fontFamily: 'var(--font-mono)', fontSize: 10,
                  background: weaponMode === mode ? 'rgba(244,63,94,0.16)' : 'rgba(15,23,42,0.7)',
                  border: `1px solid ${weaponMode === mode ? 'rgba(244,63,94,0.55)' : 'rgba(148,163,184,0.18)'}`,
                  color: weaponMode === mode ? '#fb7185' : '#94a3b8',
                  cursor: 'pointer', borderRadius: 4, fontWeight: 600
                }}>{mode}</button>
              ))}
            </div>
          </div>

          <button
            onClick={fireMissile}
            disabled={!isLocked || missilesRemaining <= 0}
            style={{
              width: '100%', maxWidth: 320, padding: '12px 0', fontFamily: 'var(--font-mono)',
              fontSize: 12, fontWeight: 700, letterSpacing: '2px',
              cursor: isLocked && missilesRemaining > 0 ? 'pointer' : 'not-allowed',
              background: isLocked && missilesRemaining > 0 ? 'rgba(244,63,94,0.2)' : 'rgba(15,23,42,0.7)',
              border: `1px solid ${isLocked && missilesRemaining > 0 ? '#f43f5e' : 'rgba(148,163,184,0.16)'}`,
              color: isLocked && missilesRemaining > 0 ? '#fb7185' : '#475569',
              borderRadius: 6
            }}
          >
            {isLocked && missilesRemaining > 0 ? `RELEASE ${weaponMode}` : 'AWAITING RADAR LOCK'}
          </button>
          <div style={{ width: '100%', maxWidth: 320, display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: missilesCritical ? '#f43f5e' : '#94a3b8' }}>
              {missilesRemaining}x {weaponMode} REMAINING
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: '#64748b' }}>
              EXPENDED: {missilesFired}
            </span>
          </div>
        </div>

        {/* RIGHT PANEL */}
        <div style={{ ...sidePanel, borderRight: 'none', borderLeft: '1px solid var(--border-primary)', width: 250 }}>
          <div style={{ marginBottom: 12 }}>
            <div style={panelLabel}>TARGET TELEMETRY</div>
            {target ? (
              <>
                <div style={dataRow}><span style={dataLabel}>CLASS</span><span style={{ ...dataValue, color: '#fb7185' }}>{target.enemyType}</span></div>
                <div style={dataRow}><span style={dataLabel}>RANGE</span><span style={dataValue}>{distToTarget?.toFixed(1)} km</span></div>
                <div style={dataRow}><span style={dataLabel}>RANGE NM</span><span style={dataValue}>{((distToTarget ?? 0) * 0.539957).toFixed(1)} nm</span></div>
                <div style={dataRow}><span style={dataLabel}>BEARING</span><span style={dataValue}>{bearingToTarget?.toFixed(0)}°</span></div>
                <div style={dataRow}><span style={dataLabel}>SPEED</span><span style={dataValue}>{target.speed.toFixed(0)} kts</span></div>
                <div style={dataRow}><span style={dataLabel}>ALT</span><span style={dataValue}>{(target.altitude / 1000).toFixed(1)} kft</span></div>
                <div style={dataRow}><span style={dataLabel}>THREAT</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
                    color: target.threatLevel === 'CRITICAL' ? '#f43f5e' : target.threatLevel === 'HIGH' ? '#fb923c' : '#f59e0b' }}>
                    {target.threatLevel}
                  </span>
                </div>
                <div style={dataRow}><span style={dataLabel}>HEADING</span><span style={dataValue}>{(target.heading ?? target.direction ?? 0).toFixed(0)}°</span></div>
              </>
            ) : (
              <div style={{ color: '#64748b', fontFamily: 'var(--font-mono)', fontSize: 10, textAlign: 'center', padding: '16px 0' }}>
                NO TARGET LOCKED
              </div>
            )}
          </div>

          <div style={{ marginBottom: 12 }}>
            <div style={panelLabel}>AVIONICS HEALTH</div>
            {[
              { name: 'RADAR', ok: true },
              { name: 'IFF', ok: true },
              { name: 'ECM', ok: aircraft.status !== 'DESTROYED' },
              { name: 'FUEL', ok: !fuelCritical },
              { name: 'GCAS', ok: !gcas },
              { name: 'DATALINK', ok: true },
            ].map(sys => (
              <div key={sys.name} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: '#94a3b8' }}>{sys.name}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 600, color: sys.ok ? '#10b981' : '#f43f5e' }}>
                  {sys.ok ? 'NOMINAL' : 'FAULT'}
                </span>
              </div>
            ))}
          </div>

          <div>
            <div style={panelLabel}>ENGAGEMENT LOG</div>
            <div style={{ maxHeight: 160, overflowY: 'auto', background: 'rgba(6,10,15,0.6)', borderRadius: 4, padding: 6 }}>
              {eventLog.length === 0
                ? <div style={{ color: '#475569', fontFamily: 'var(--font-mono)', fontSize: 9, textAlign: 'center' }}>
                    Awaiting events...
                  </div>
                : eventLog.map((entry, i) => (
                  <div key={i} style={{
                    fontFamily: 'var(--font-mono)', fontSize: 9, color: '#94a3b8',
                    marginBottom: 3, borderBottom: '1px solid rgba(148,163,184,0.06)', paddingBottom: 3
                  }}>{entry}</div>
                ))
              }
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Status Strip */}
      <div style={bottomStrip} className="tabular">
        {[
          { label: 'MACH', value: machNumber.toFixed(2), warn: false },
          { label: 'ALT', value: `${(aircraft.altitude / 1000).toFixed(1)}k ft`, warn: altitudeCritical },
          { label: 'FUEL', value: `${aircraft.fuelLevel.toFixed(1)}%`, warn: fuelCritical },
          { label: 'HDG', value: `${aircraft.heading.toFixed(0)}°`, warn: false },
          { label: 'G-LOAD', value: `${gLoad.toFixed(1)}G`, warn: gLoad > 8 },
          { label: 'ORDNANCE', value: `${missilesRemaining}x ${weaponMode}`, warn: missilesCritical },
          { label: 'LOCK', value: isLocked ? 'LOCKED' : `${lockProgress}%`, warn: false },
        ].map(item => (
          <div key={item.label} style={{ textAlign: 'center' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8, color: '#64748b', letterSpacing: '1px' }}>{item.label}</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: item.warn ? '#f43f5e' : '#38bdf8' }}>{item.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

const cockpitOverlay: React.CSSProperties = {
  position: 'fixed', inset: 0, zIndex: 9990,
  background: 'rgba(6, 10, 15, 0.98)',
  backdropFilter: 'blur(16px)',
  display: 'flex', flexDirection: 'column',
  borderTop: '1px solid var(--border-primary)'
};
const topBar: React.CSSProperties = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  padding: '10px 24px', background: 'rgba(10, 16, 24, 0.94)',
  borderBottom: '1px solid var(--border-primary)',
};
const mainArea: React.CSSProperties = {
  display: 'flex', flex: 1, overflow: 'hidden', gap: 0
};
const sidePanel: React.CSSProperties = {
  width: 220, minWidth: 200,
  background: 'rgba(10, 16, 24, 0.9)',
  borderRight: '1px solid var(--border-primary)',
  padding: '14px 12px', overflowY: 'auto',
  display: 'flex', flexDirection: 'column', gap: 4
};
const centerPanel: React.CSSProperties = {
  flex: 1, padding: '16px 20px', overflowY: 'auto',
  display: 'flex', flexDirection: 'column', alignItems: 'center'
};
const bottomStrip: React.CSSProperties = {
  display: 'flex', justifyContent: 'space-around', alignItems: 'center',
  padding: '10px 24px', background: 'rgba(10, 16, 24, 0.96)',
  borderTop: '1px solid var(--border-primary)'
};
const panelLabel: React.CSSProperties = {
  fontFamily: 'var(--font-mono)', fontSize: '9px',
  color: '#64748b', letterSpacing: '1.5px',
  marginBottom: 6, textTransform: 'uppercase',
  borderBottom: '1px solid rgba(148,163,184,0.12)', paddingBottom: 4
};
const dataRow: React.CSSProperties = {
  display: 'flex', justifyContent: 'space-between',
  marginBottom: 4, padding: '2px 0',
  borderBottom: '1px solid rgba(148,163,184,0.08)'
};
const dataLabel: React.CSSProperties = {
  fontFamily: 'var(--font-mono)', fontSize: 9, color: '#64748b'
};
const dataValue: React.CSSProperties = {
  fontFamily: 'var(--font-mono)', fontSize: 10, color: '#e2e8f0', fontWeight: 600
};
