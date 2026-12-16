import React, { useEffect, useState, useRef } from 'react';
import { Shield, AlertTriangle, Radio, RotateCw, OctagonX } from 'lucide-react';
import { useEnemyStore } from '../store/enemyStore';
import { EnemyAircraft } from '../types/types';

interface EdgeNodeStatus {
  nodeId: string;
  sector: string;
  lat: number;
  lng: number;
  radarRangeKm: number;
  availableSAMs: number;
  maxSAMs: number;
  samType: string;
  operationalMode: 'AUTONOMOUS_AP' | 'HOLD_ALL_FIRE';
  centralConnected: boolean;
}

interface EdgeThreat {
  id: string;
  type: string;
  threatLevel: string;
  threatScore: number;
  distanceKm: number;
  speedKnots: number;
  altitude: number;
  heading: number;
  engagementDecision: string;
  centralDirective: string;
  agingSeconds: number;
  heatSignature: number;
}

interface InterceptIntent {
  intentId: string;
  targetId: string;
  targetType: string;
  threatLevel: string;
  salvoCount: number;
  vetoSecondsLeft: number;
  fired: boolean;
  vetoed: boolean;
}

interface LogEntry {
  time: string;
  msg: string;
  color: string;
}

const NODE_LAT = 33.5;
const NODE_LNG = 74.5;
const DEFENSE_RADIUS_DEG = 2.0;
const KM_PER_DEG = 111.32;

function distToNode(lat: number, lng: number): number {
  return Math.hypot(lat - NODE_LAT, lng - NODE_LNG) * KM_PER_DEG;
}

function computeThreatScore(e: EnemyAircraft, ageSec: number): number {
  const tlScore = e.threatLevel === 'CRITICAL' ? 100 : e.threatLevel === 'HIGH' ? 75
    : e.threatLevel === 'MEDIUM' ? 50 : 25;
  const speedScore = Math.min(100, e.speed / 20);
  const distKm = distToNode(e.latitude, e.longitude);
  const proximityScore = Math.max(0, 100 - distKm / 2);
  const agingBonus = Math.min(20, ageSec / 60 * 0.5);
  return Math.min(100, 0.40 * tlScore + 0.25 * speedScore + 0.20 * proximityScore + 0.15 * 60 + agingBonus);
}

function levelColor(level: string): string {
  return level === 'CRITICAL' ? '#f43f5e' : level === 'HIGH' ? '#fb923c'
    : level === 'MEDIUM' ? '#f59e0b' : '#10b981';
}

function decisionColor(d: string): string {
  if (d.includes('FIRE') || d.includes('PENDING')) return '#fb7185';
  if (d.includes('HOLD') || d.includes('VETO')) return '#f59e0b';
  if (d.includes('DESTROYED')) return '#10b981';
  if (d.includes('CENTRAL')) return '#38bdf8';
  return '#94a3b8';
}

export const EdgeNodeDashboard: React.FC = () => {
  const enemies = useEnemyStore(s => s.enemies);

  const [status] = useState<EdgeNodeStatus>({
    nodeId: 'BORDER-NORTH-01',
    sector: 'NORTHERN-LOC',
    lat: NODE_LAT, lng: NODE_LNG,
    radarRangeKm: 150, availableSAMs: 6, maxSAMs: 6,
    samType: 'AKASH MK-II', operationalMode: 'AUTONOMOUS_AP',
    centralConnected: true,
  });

  const [availableSAMs, setAvailableSAMs] = useState(6);
  const [threats, setThreats] = useState<EdgeThreat[]>([]);
  const [intents, setIntents] = useState<InterceptIntent[]>([]);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [holdAllFire, setHoldAllFire] = useState(false);
  const [totalIntercepted, setTotalIntercepted] = useState(0);
  const firstSeenRef = useRef<Map<string, number>>(new Map());
  const enemiesRef = useRef(enemies);
  const intentsRef = useRef(intents);
  const threatsRef = useRef(threats);
  const holdAllFireRef = useRef(holdAllFire);
  const availableSAMsRef = useRef(availableSAMs);

  enemiesRef.current = enemies;
  intentsRef.current = intents;
  threatsRef.current = threats;
  holdAllFireRef.current = holdAllFire;
  availableSAMsRef.current = availableSAMs;

  const addLog = (msg: string, color = '#94a3b8') => {
    const time = new Date().toTimeString().slice(0, 8);
    setLog(prev => [{ time, msg, color }, ...prev.slice(0, 29)]);
  };

  useEffect(() => {
    const tick = setInterval(() => {
      const now = Date.now();
      const updatedThreats: EdgeThreat[] = [];
      const curEnemies = enemiesRef.current;
      const curIntents = intentsRef.current;
      const curHold = holdAllFireRef.current;
      const curSAMs = availableSAMsRef.current;

      curEnemies.forEach((e) => {
        if (!firstSeenRef.current.has(e.id)) {
          firstSeenRef.current.set(e.id, now);
          addLog(`NEW CONTACT: ${e.enemyType} [${e.id.slice(0, 12)}]`, '#f59e0b');
        }
        const ageSec = (now - (firstSeenRef.current.get(e.id) ?? now)) / 1000;
        const distKm = distToNode(e.latitude, e.longitude);
        const score = computeThreatScore(e, ageSec);
        const inRange = distKm <= DEFENSE_RADIUS_DEG * KM_PER_DEG;

        const pendingIntent = curIntents.find(i => i.targetId === e.id && !i.fired && !i.vetoed);

        let decision: string;
        let centralDirective = 'NONE';

        if (curHold) {
          decision = 'HOLD_ALL_FIRE';
        } else if (pendingIntent) {
          decision = `INTERCEPT_PENDING_VETO (${pendingIntent.vetoSecondsLeft}s)`;
        } else if (curSAMs <= 0) {
          decision = 'SAM_DEPLETED -> ESCALATED_TO_CENTRAL';
          centralDirective = 'ESCALATED';
        } else if (!inRange) {
          decision = 'OUT_OF_RANGE -> TRACKED_FOR_CENTRAL';
        } else if ((e.threatLevel === 'LOW' || e.threatLevel === 'MEDIUM') && distKm > DEFENSE_RADIUS_DEG * KM_PER_DEG * 0.25) {
          decision = 'HOLDING -> SAVING_AMMO (LOW_VALUE)';
        } else {
          decision = 'TRACKING -> ASSESSING';
        }

        updatedThreats.push({
          id: e.id,
          type: e.enemyType ?? e.type,
          threatLevel: e.threatLevel,
          threatScore: parseFloat(score.toFixed(1)),
          distanceKm: parseFloat(distKm.toFixed(1)),
          speedKnots: e.speed,
          altitude: e.altitude,
          heading: e.heading ?? e.direction,
          engagementDecision: decision,
          centralDirective,
          agingSeconds: Math.round(ageSec),
          heatSignature: e.threatLevel === 'CRITICAL' ? 90 : e.threatLevel === 'HIGH' ? 65 : 40,
        });
      });

      updatedThreats.sort((a, b) => b.threatScore - a.threatScore);
      setThreats(updatedThreats);

      firstSeenRef.current.forEach((_, id) => {
        if (!curEnemies.has(id)) firstSeenRef.current.delete(id);
      });
    }, 500);

    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    const vetoTick = setInterval(() => {
      setIntents(prev => prev.map(intent => {
        if (intent.fired || intent.vetoed) return intent;
        const newSec = intent.vetoSecondsLeft - 1;
        if (newSec <= 0) {
          setAvailableSAMs(s => Math.max(0, s - intent.salvoCount));
          setTotalIntercepted(t => t + 1);
          addLog(`SAM SALVO FIRED: ${intent.salvoCount}x AKASH -> ${intent.targetType} [${intent.targetId.slice(0, 10)}]`, '#fb7185');
          return { ...intent, fired: true, vetoSecondsLeft: 0 };
        }
        return { ...intent, vetoSecondsLeft: newSec };
      }));
    }, 1000);
    return () => clearInterval(vetoTick);
  }, []);

  useEffect(() => {
    const autoTrigger = setInterval(() => {
      const curHold = holdAllFireRef.current;
      const curSAMs = availableSAMsRef.current;
      const curThreats = threatsRef.current;
      const curIntents = intentsRef.current;
      if (curHold || curSAMs <= 0) return;
      curThreats.forEach(t => {
        if (t.threatLevel !== 'CRITICAL' && t.threatLevel !== 'HIGH') return;
        const inRange = t.distanceKm <= DEFENSE_RADIUS_DEG * KM_PER_DEG;
        if (!inRange) return;
        const alreadyTargeted = curIntents.some(i => i.targetId === t.id && !i.fired && !i.vetoed);
        if (alreadyTargeted) return;

        const pSingle = t.threatLevel === 'CRITICAL' ? 0.30 : 0.55;
        const targetP = t.threatLevel === 'CRITICAL' ? 0.85 : 0.75;
        const salvoCount = Math.min(
          Math.ceil(Math.log(1 - targetP) / Math.log(1 - pSingle)),
          curSAMs, 3
        );

        const intentId = 'INT-' + Math.random().toString(36).slice(2, 8).toUpperCase();
        const newIntent: InterceptIntent = {
          intentId, targetId: t.id, targetType: t.type,
          threatLevel: t.threatLevel, salvoCount,
          vetoSecondsLeft: 3, fired: false, vetoed: false,
        };
        setIntents(prev => [newIntent, ...prev.slice(0, 9)]);
        addLog(`INTERCEPT INTENT: ${t.type} [${salvoCount}x SAM] — 3s operator veto window`, '#f59e0b');
      });
    }, 3000);
    return () => clearInterval(autoTrigger);
  }, []);

  const handleVeto = (intentId: string) => {
    setIntents(prev => prev.map(i => i.intentId === intentId ? { ...i, vetoed: true } : i));
    addLog(`OPERATOR VETO: SAM launch aborted (${intentId})`, '#38bdf8');
  };

  const handleSimIncursion = () => {
    addLog('Simulated perimeter telemetry check dispatched to edge tracker', '#f59e0b');
  };

  const critCount = threats.filter(t => t.threatLevel === 'CRITICAL').length;
  const inRangeCount = threats.filter(t => t.distanceKm <= DEFENSE_RADIUS_DEG * KM_PER_DEG).length;
  const pendingVetos = intents.filter(i => !i.fired && !i.vetoed);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflowY: 'auto' }}>
      {/* Node Status Header */}
      <div style={{
        background: 'rgba(15, 23, 42, 0.7)', borderBottom: '1px solid var(--border-primary)',
        padding: '12px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: '#38bdf8', letterSpacing: '1.2px', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Shield size={13} />
              {status.nodeId}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: '#64748b', letterSpacing: '0.8px', marginTop: 2 }}>
              {status.sector} &middot; {status.lat}N {status.lng}E
            </div>
          </div>
          <div style={{
            fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700,
            color: holdAllFire ? '#fb7185' : '#34d399',
            background: holdAllFire ? 'rgba(244,63,94,0.12)' : 'rgba(16,185,129,0.1)',
            border: `1px solid ${holdAllFire ? 'rgba(244,63,94,0.45)' : 'rgba(16,185,129,0.35)'}`,
            borderRadius: 4, padding: '3px 8px'
          }}>
            {holdAllFire ? 'HOLD ALL FIRE' : 'AUTONOMOUS_AP'}
          </div>
        </div>

        {/* SAM Battery Bar */}
        <div style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: '#64748b', letterSpacing: '0.8px' }}>
              {status.samType} BATTERY
            </span>
            <span className="tabular" style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: availableSAMs <= 2 ? '#f43f5e' : '#f59e0b', fontWeight: 700 }}>
              {availableSAMs}/{status.maxSAMs} READY
            </span>
          </div>
          <div style={{ display: 'flex', gap: 3 }}>
            {Array.from({ length: status.maxSAMs }, (_, i) => (
              <div key={i} style={{
                flex: 1, height: 5, borderRadius: 2,
                background: i < availableSAMs
                  ? (availableSAMs <= 2 ? '#f43f5e' : '#f59e0b')
                  : 'rgba(148,163,184,0.12)',
                transition: 'all 0.25s'
              }} />
            ))}
          </div>
        </div>

        {/* Quick stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 5 }}>
          {[
            { label: 'TRACKS', value: threats.length, color: '#e2e8f0' },
            { label: 'CRITICAL', value: critCount, color: '#f43f5e' },
            { label: 'IN-RANGE', value: inRangeCount, color: '#f59e0b' },
            { label: 'FIRED', value: totalIntercepted, color: '#10b981' },
          ].map(s => (
            <div key={s.label} style={{
              background: 'rgba(10, 16, 24, 0.7)', borderRadius: 4,
              padding: '5px 0', textAlign: 'center',
              border: '1px solid rgba(148,163,184,0.12)'
            }}>
              <div className="tabular" style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: s.color }}>{s.value}</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8, color: '#64748b', letterSpacing: '0.8px' }}>{s.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', gap: 6, padding: '8px 12px', borderBottom: '1px solid var(--border-primary)' }}>
        <button
          onClick={() => {
            setHoldAllFire(h => !h);
            addLog(holdAllFire ? 'HOLD ALL FIRE lifted by operator' : 'HOLD ALL FIRE engaged by operator', holdAllFire ? '#10b981' : '#f43f5e');
          }}
          className={`tactical-btn ${holdAllFire ? 'danger' : ''}`}
          style={{ flex: 1, justifyContent: 'center', fontSize: 9 }}
        >
          <OctagonX size={11} />
          {holdAllFire ? 'LIFT HOLD' : 'HOLD FIRE'}
        </button>
        <button
          onClick={handleSimIncursion}
          className="tactical-btn"
          style={{ flex: 1, justifyContent: 'center', fontSize: 9, color: '#f59e0b', borderColor: 'rgba(245,158,11,0.3)' }}
        >
          <Radio size={11} />
          PING EDGE
        </button>
        <button
          onClick={() => setAvailableSAMs(status.maxSAMs)}
          className="tactical-btn info"
          style={{ flex: 1, justifyContent: 'center', fontSize: 9 }}
        >
          <RotateCw size={11} />
          RELOAD
        </button>
      </div>

      {/* Pending Veto Window Alerts */}
      {pendingVetos.length > 0 && (
        <div style={{ padding: '8px 12px', borderBottom: '1px solid rgba(244,63,94,0.25)', background: 'rgba(244,63,94,0.04)' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: '#fb7185', letterSpacing: '1.2px', marginBottom: 6, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
            <AlertTriangle size={11} />
            INTERCEPT INTENT — VETO WINDOW OPEN
          </div>
          {pendingVetos.map(intent => (
            <div key={intent.intentId} style={{
              background: 'rgba(244,63,94,0.08)', border: '1px solid rgba(244,63,94,0.4)',
              borderRadius: 4, padding: '8px 10px', marginBottom: 6,
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: '#fb7185', fontWeight: 700 }}>
                  {intent.targetType} &middot; {intent.salvoCount}x SAM &middot; {intent.threatLevel}
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: '#94a3b8' }}>
                  ID: {intent.targetId.slice(0, 12)}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div className="tabular" style={{
                  fontFamily: 'var(--font-mono)', fontSize: 16, fontWeight: 700,
                  color: intent.vetoSecondsLeft <= 1 ? '#f43f5e' : '#f59e0b',
                  minWidth: 24, textAlign: 'center'
                }}>
                  {intent.vetoSecondsLeft}s
                </div>
                <button
                  onClick={() => handleVeto(intent.intentId)}
                  className="tactical-btn danger"
                  style={{ padding: '4px 8px', fontSize: 9 }}
                >
                  VETO
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tracked Threats Table */}
      <div style={{ padding: '10px 12px', flex: 1 }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: '#64748b', letterSpacing: '1.2px', marginBottom: 8 }}>
          LOCAL EDGE TRACKER ({threats.length}) — RANKED BY SCORE
        </div>
        {threats.length === 0 && (
          <div style={{ textAlign: 'center', padding: '20px 0', color: '#64748b', fontFamily: 'var(--font-mono)', fontSize: 10 }}>
            Radar scanning sector. No contacts in queue.
          </div>
        )}
        {threats.map(t => (
          <div key={t.id} style={{
            background: 'rgba(15, 23, 42, 0.6)', border: '1px solid rgba(148,163,184,0.14)',
            borderLeft: `3px solid ${levelColor(t.threatLevel)}`,
            borderRadius: 4, padding: '8px', marginBottom: 6
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, color: levelColor(t.threatLevel) }}>
                  {t.type}
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 8, color: '#64748b', marginLeft: 6 }}>
                  {t.id.slice(0, 14)}
                </span>
              </div>
              <div className="tabular" style={{
                fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
                color: t.threatScore >= 75 ? '#f43f5e' : t.threatScore >= 50 ? '#f59e0b' : '#eab308'
              }}>
                {t.threatScore.toFixed(0)} PTS
              </div>
            </div>

            <div style={{ height: 3, background: 'rgba(148,163,184,0.12)', borderRadius: 2, marginBottom: 6 }}>
              <div style={{
                height: '100%', borderRadius: 2, width: `${t.threatScore}%`,
                background: t.threatScore >= 75 ? '#f43f5e' : t.threatScore >= 50 ? '#f59e0b' : '#eab308'
              }} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 3, marginBottom: 5 }} className="tabular">
              {[
                { l: 'DIST', v: `${t.distanceKm}km` },
                { l: 'SPD', v: `${t.speedKnots.toFixed(0)}kts` },
                { l: 'ALT', v: `${(t.altitude / 1000).toFixed(0)}kft` },
                { l: 'HDG', v: `${t.heading.toFixed(0)}°` },
                { l: 'AGE', v: `${t.agingSeconds}s` },
                { l: 'HEAT', v: `${t.heatSignature}%` },
              ].map(({ l, v }) => (
                <div key={l} style={{ textAlign: 'center' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 7, color: '#64748b' }}>{l}</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: '#cbd5e1' }}>{v}</div>
                </div>
              ))}
            </div>

            <div style={{
              fontFamily: 'var(--font-mono)', fontSize: 8, color: decisionColor(t.engagementDecision),
              borderTop: '1px solid rgba(148,163,184,0.1)', paddingTop: 4
            }}>
              STATE: {t.engagementDecision}
            </div>
          </div>
        ))}
      </div>

      {/* Edge Combat Log */}
      <div style={{
        borderTop: '1px solid var(--border-primary)', padding: '8px 12px',
        maxHeight: 150, overflowY: 'auto',
        background: 'rgba(6, 10, 15, 0.8)'
      }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: '#64748b', letterSpacing: '1.2px', marginBottom: 5 }}>
          EDGE EVENT LOG
        </div>
        {log.length === 0
          ? <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: '#475569', textAlign: 'center' }}>
              Awaiting radar contacts...
            </div>
          : log.map((entry, i) => (
            <div key={i} style={{
              fontFamily: 'var(--font-mono)', fontSize: 9, color: entry.color,
              marginBottom: 3, borderBottom: '1px solid rgba(148,163,184,0.06)', paddingBottom: 2
            }}>
              <span className="tabular" style={{ color: '#475569', marginRight: 6 }}>[{entry.time}]</span>
              {entry.msg}
            </div>
          ))
        }
      </div>
    </div>
  );
};
