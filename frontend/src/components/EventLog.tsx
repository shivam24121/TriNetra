import React, { useState, useEffect, useRef } from 'react';
import { EventLogEntry } from '../types/types';

interface EventLogProps {
  entries: EventLogEntry[];
}

export const EventLog: React.FC<EventLogProps> = ({ entries }) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries]);

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}`;
  };

  return (
    <div className="panel-section" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div className="panel-header">
        <div className="panel-title">Event Stream</div>
        <div className="panel-badge">{entries.length}</div>
      </div>
      <div className="event-log">
        {entries.length === 0 ? (
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--color-text-dim)', textAlign: 'center', padding: '12px' }}>
            Awaiting events...
          </div>
        ) : entries.map(entry => (
          <div key={entry.id} className="event-entry">
            <span className="event-time">{formatTime(entry.timestamp)}</span>
            <span className={`event-type-tag ${entry.type}`}>{entry.type}</span>
            <span style={{ flex: 1 }}>{entry.message}</span>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};
