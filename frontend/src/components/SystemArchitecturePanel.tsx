import React, { useState } from 'react';
import { Server, Activity, Database, Zap, AlertTriangle, CheckCircle2, RotateCcw, RefreshCw } from 'lucide-react';
import { useSystemStore } from '../store/systemStore';
import { useAircraftStore } from '../store/aircraftStore';
import { useEnemyStore } from '../store/enemyStore';
import { systemApi } from '../services/apiService';
import { websocketService } from '../services/websocketService';

const SERVICES = [
  { name: 'api-gateway', port: 8080, stack: 'Spring Cloud', role: 'JWT Auth, Routing, Rate Limit' },
  { name: 'auth-service', port: 8081, stack: 'Spring Security', role: 'JWT Issuance & RBAC' },
  { name: 'aircraft-service', port: 8082, stack: 'Spring Boot', role: 'Friendly CRUD + Redis Cache' },
  { name: 'radar-service', port: 8083, stack: 'Spring Boot', role: 'Hostile Scan -> Kafka' },
  { name: 'simulation-service', port: 8084, stack: 'Spring Boot', role: '75ms Physics Tick Engine' },
  { name: 'ai-prediction-service', port: 8085, stack: 'Spring Boot', role: 'Trajectory & Threat Rank' },
  { name: 'combat-service', port: 8086, stack: 'Resilience4j', role: 'Intercept + Circuit Breaker' },
  { name: 'mission-service', port: 8087, stack: 'Spring JPA', role: 'Directive Lifecycle' },
  { name: 'websocket-gateway', port: 8088, stack: 'Spring STOMP', role: 'Kafka -> WebSocket Bridge' },
  { name: 'edge-node-service', port: 8089, stack: 'Spring Boot', role: 'Autonomous Border SAM Node' },
];

export const SystemArchitecturePanel: React.FC<{ onSwitchMode: (mode: 'simulation' | 'live') => void }> = ({
  onSwitchMode,
}) => {
  const {
    dataMode,
    liveBackendStatus,
    circuitBreaker,
    recordMissionCall,
    transitionHalfOpen,
    resetCircuitBreaker,
  } = useSystemStore();

  const aircraftCount = useAircraftStore(s => s.aircraft.size);
  const enemyCount = useEnemyStore(s => s.enemies.size);
  const [probing, setProbing] = useState(false);

  const handleProbe = async () => {
    setProbing(true);
    await systemApi.checkGatewayHealth();
    setProbing(false);
  };

  const handleSimulatedCall = (success: boolean) => {
    const nextState = recordMissionCall(success);
    if (!success) {
      websocketService.emitEvent({
        id: `cb-${Date.now()}`,
        type: 'COMBAT',
        message:
          nextState === 'OPEN'
            ? 'CIRCUIT OPEN (combat -> mission): Fallback published INTERCEPTION_FAILED to Kafka'
            : 'Mission Service RPC timeout recorded in Resilience4j sliding window',
        timestamp: Date.now(),
        severity: nextState === 'OPEN' ? 'CRITICAL' : 'WARNING',
      });
    } else if (nextState === 'CLOSED') {
      websocketService.emitEvent({
        id: `cb-ok-${Date.now()}`,
        type: 'SYSTEM',
        message: 'Mission Service RPC healthy (Resilience4j circuit CLOSED)',
        timestamp: Date.now(),
        severity: 'INFO',
      });
    }
  };

  const cbColor =
    circuitBreaker.state === 'CLOSED'
      ? '#10b981'
      : circuitBreaker.state === 'HALF_OPEN'
      ? '#f59e0b'
      : '#f43f5e';

  const telemetryRate = Math.round((aircraftCount + enemyCount) * (1000 / 150));

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Data Transport Mode */}
      <div style={cardStyle}>
        <div style={cardHeaderStyle}>
          <span style={cardTitleStyle}>
            <Server size={11} />
            TRANSPORT &amp; BACKEND LINK
          </span>
          <span style={{
            fontSize: '9px',
            fontFamily: 'var(--font-mono)',
            padding: '2px 6px',
            borderRadius: '3px',
            color: dataMode === 'live' ? '#38bdf8' : '#10b981',
            background: dataMode === 'live' ? 'rgba(56,189,248,0.12)' : 'rgba(16,185,129,0.12)',
            border: `1px solid ${dataMode === 'live' ? 'rgba(56,189,248,0.35)' : 'rgba(16,185,129,0.35)'}`,
          }}>
            {dataMode === 'live' ? 'LIVE STOMP/REST' : 'LOCAL SIMULATOR'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
          <button
            onClick={() => onSwitchMode('simulation')}
            className={`tactical-btn ${dataMode === 'simulation' ? 'success' : ''}`}
            style={{ flex: 1, justifyContent: 'center', fontSize: '9px' }}
          >
            SIMULATION MODE
          </button>
          <button
            onClick={() => onSwitchMode('live')}
            className={`tactical-btn ${dataMode === 'live' ? 'info' : ''}`}
            style={{ flex: 1, justifyContent: 'center', fontSize: '9px' }}
          >
            LIVE GATEWAY (:8080)
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#94a3b8' }}>
          <span>
            GATEWAY STATUS:{' '}
            <b style={{
              color: liveBackendStatus === 'ONLINE' ? '#10b981' : liveBackendStatus === 'UNREACHABLE' ? '#f43f5e' : '#94a3b8'
            }}>
              {liveBackendStatus}
            </b>
          </span>
          <button onClick={handleProbe} disabled={probing} className="tactical-btn" style={{ padding: '3px 8px', fontSize: '9px' }}>
            <RefreshCw size={10} />
            {probing ? 'PROBING...' : 'PROBE /ACTUATOR'}
          </button>
        </div>
      </div>

      {/* Interactive Resilience4j Circuit Breaker */}
      <div style={cardStyle}>
        <div style={cardHeaderStyle}>
          <span style={cardTitleStyle}>
            <Zap size={11} color="#f59e0b" />
            RESILIENCE4J CIRCUIT BREAKER
          </span>
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '9px',
            fontWeight: 700,
            padding: '2px 7px',
            borderRadius: '3px',
            color: cbColor,
            background: `${cbColor}18`,
            border: `1px solid ${cbColor}45`,
          }}>
            {circuitBreaker.state}
          </span>
        </div>

        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#94a3b8', marginBottom: '8px' }}>
          Route: <span style={{ color: '#e2e8f0' }}>combat-service &rarr; mission-service</span> &middot; Threshold: 50% / 5 calls
        </div>

        {/* Sliding Window Visualization */}
        <div style={{ display: 'flex', gap: '4px', marginBottom: '8px' }}>
          {circuitBreaker.recentCalls.map((ok, idx) => (
            <div
              key={idx}
              style={{
                flex: 1,
                padding: '4px 0',
                textAlign: 'center',
                borderRadius: '3px',
                fontFamily: 'var(--font-mono)',
                fontSize: '8px',
                fontWeight: 700,
                background: ok ? 'rgba(16,185,129,0.12)' : 'rgba(244,63,94,0.15)',
                border: `1px solid ${ok ? 'rgba(16,185,129,0.35)' : 'rgba(244,63,94,0.45)'}`,
                color: ok ? '#34d399' : '#fb7185',
              }}
            >
              {ok ? '200 OK' : '503 ERR'}
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#94a3b8', marginBottom: '8px' }} className="tabular">
          <span>FAILURE RATE: <b style={{ color: circuitBreaker.failureRatePct >= 50 ? '#f43f5e' : '#e2e8f0' }}>{circuitBreaker.failureRatePct}%</b></span>
          <span>FALLBACKS: <b style={{ color: '#f59e0b' }}>{circuitBreaker.fallbackCount}</b></span>
        </div>

        <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
          <button onClick={() => handleSimulatedCall(true)} className="tactical-btn success" style={{ flex: 1, justifyContent: 'center', fontSize: '9px', padding: '4px 6px' }}>
            <CheckCircle2 size={10} />
            CALL OK
          </button>
          <button onClick={() => handleSimulatedCall(false)} className="tactical-btn danger" style={{ flex: 1, justifyContent: 'center', fontSize: '9px', padding: '4px 6px' }}>
            <AlertTriangle size={10} />
            INJECT FAIL
          </button>
          {circuitBreaker.state === 'OPEN' && (
            <button onClick={transitionHalfOpen} className="tactical-btn" style={{ fontSize: '9px', padding: '4px 6px', color: '#f59e0b' }}>
              HALF-OPEN
            </button>
          )}
          <button onClick={resetCircuitBreaker} className="tactical-btn" style={{ fontSize: '9px', padding: '4px 6px' }} title="Reset circuit breaker">
            <RotateCcw size={10} />
          </button>
        </div>
      </div>

      {/* Kafka & Redis Pipeline Metrics */}
      <div style={cardStyle}>
        <div style={cardHeaderStyle}>
          <span style={cardTitleStyle}>
            <Activity size={11} color="#38bdf8" />
            STREAMING &amp; CACHE PIPELINE
          </span>
          <span className="tabular" style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: '#38bdf8' }}>
            ~{telemetryRate} MSG/S
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginBottom: '8px', fontFamily: 'var(--font-mono)', fontSize: '9px' }}>
          {[
            { topic: 'aircraft-telemetry', key: 'aircraft:{id} (30s TTL)' },
            { topic: 'radar-detections', key: 'enemy:{id} (30s TTL)' },
            { topic: 'combat-events', key: 'prediction:{id} (30s TTL)' },
            { topic: 'mission-events', key: 'mission:{id} (5m TTL)' },
          ].map(row => (
            <div key={row.topic} style={{ background: 'rgba(6,10,15,0.6)', border: '1px solid rgba(148,163,184,0.1)', borderRadius: '4px', padding: '6px' }}>
              <div style={{ color: '#e2e8f0', fontWeight: 600 }}>{row.topic}</div>
              <div style={{ color: '#64748b', fontSize: '8px', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '3px' }}>
                <Database size={8} />
                {row.key}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Microservices Mesh */}
      <div style={cardStyle}>
        <div style={cardHeaderStyle}>
          <span style={cardTitleStyle}>
            <Server size={11} color="#10b981" />
            MICROSERVICES MESH (10 SERVICES)
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {SERVICES.map(svc => (
            <div
              key={svc.name}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '5px 7px',
                background: 'rgba(6,10,15,0.55)',
                border: '1px solid rgba(148,163,184,0.08)',
                borderRadius: '4px',
                fontFamily: 'var(--font-mono)',
                fontSize: '9px',
              }}
            >
              <div>
                <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{svc.name}</span>
                <span style={{ color: '#64748b', marginLeft: '6px', fontSize: '8px' }}>{svc.role}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} className="tabular">
                <span style={{ color: '#64748b', fontSize: '8px' }}>{svc.stack}</span>
                <span style={{ color: '#38bdf8' }}>:{svc.port}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const cardStyle: React.CSSProperties = {
  background: 'rgba(15, 23, 42, 0.65)',
  border: '1px solid rgba(148, 163, 184, 0.14)',
  borderRadius: '6px',
  padding: '10px',
};

const cardHeaderStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  marginBottom: '8px',
  paddingBottom: '6px',
  borderBottom: '1px solid rgba(148, 163, 184, 0.1)',
};

const cardTitleStyle: React.CSSProperties = {
  fontFamily: 'var(--font-mono)',
  fontSize: '9px',
  fontWeight: 700,
  color: '#cbd5e1',
  letterSpacing: '1.2px',
  display: 'flex',
  alignItems: 'center',
  gap: '5px',
};
