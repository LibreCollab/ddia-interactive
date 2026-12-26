import React, { useMemo, useState } from 'react';

/* ============================================================================
   CHAPTER 11: Interactive Map -> Shuffle & Sort -> Reduce Pipeline
   ============================================================================ */
export const Ch11BatchSim: React.FC = () => {
  const [skewed, setSkewed] = useState(true);
  const [combiner, setCombiner] = useState(false);
  const [saltHotKey, setSaltHotKey] = useState(false);

  const data = useMemo(() => {
    const mappers = skewed
      ? [
          { name: 'Mapper 1', records: ['anon', 'anon', 'anon', 'anon', 'u1', 'u2'] },
          { name: 'Mapper 2', records: ['anon', 'anon', 'anon', 'anon', 'u3', 'u1'] },
          { name: 'Mapper 3', records: ['anon', 'anon', 'anon', 'anon', 'u2', 'u3'] },
        ]
      : [
          { name: 'Mapper 1', records: ['u1', 'u2', 'u3', 'u1', 'u2', 'u3'] },
          { name: 'Mapper 2', records: ['u1', 'u2', 'u3', 'u1', 'u2', 'u3'] },
          { name: 'Mapper 3', records: ['u1', 'u2', 'u3', 'u1', 'u2', 'u3'] },
        ];

    // Map + optional combiner + optional salting
    const shuffledPairs: { key: string; count: number; reducer: number }[] = [];
    mappers.forEach((m, mIdx) => {
      const mapped = m.records.map((k, idx) => {
        if (saltHotKey && k === 'anon') {
          return `${k}#${(mIdx + idx) % 3}`;
        }
        return k;
      });
      if (combiner) {
        const counts = new Map<string, number>();
        mapped.forEach((k) => counts.set(k, (counts.get(k) ?? 0) + 1));
        counts.forEach((count, key) => {
          const r = key.includes('#1') || key === 'u2' ? 1 : key.includes('#2') || key === 'u3' || key === 'u4' ? 2 : 0;
          shuffledPairs.push({ key, count, reducer: r });
        });
      } else {
        mapped.forEach((key) => {
          const r = key.includes('#1') || key === 'u2' ? 1 : key.includes('#2') || key === 'u3' || key === 'u4' ? 2 : 0;
          shuffledPairs.push({ key, count: 1, reducer: r });
        });
      }
    });

    const reducers = [0, 1, 2].map((rIdx) => {
      const mine = shuffledPairs.filter((p) => p.reducer === rIdx);
      const totalItems = mine.reduce((acc, p) => acc + p.count, 0);
      const agg = new Map<string, number>();
      mine.forEach((p) => agg.set(p.key, (agg.get(p.key) ?? 0) + p.count));
      return {
        id: rIdx + 1,
        packetsIn: mine.length,
        totalItems,
        groups: Array.from(agg.entries()),
        runtimeSec: Math.round(totalItems * 12),
      };
    });

    return {
      mappers,
      networkPackets: shuffledPairs.length,
      reducers,
      maxRuntime: Math.max(...reducers.map((r) => r.runtimeSec)),
    };
  }, [skewed, combiner, saltHotKey]);

  return (
    <div>
      <div className="sim-controls">
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Input Dataset</label>
          <div className="seg-group">
            <button className={`seg-btn ${!skewed ? 'active' : ''}`} onClick={() => setSkewed(false)}>
              Uniform Keys
            </button>
            <button className={`seg-btn ${skewed ? 'active' : ''}`} onClick={() => setSkewed(true)}>
              Skewed (anon = 67%)
            </button>
          </div>
        </div>
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Map-Side Combiner</label>
          <div className="seg-group">
            <button className={`seg-btn ${!combiner ? 'active' : ''}`} onClick={() => setCombiner(false)}>
              OFF
            </button>
            <button className={`seg-btn ${combiner ? 'active' : ''}`} onClick={() => setCombiner(true)}>
              ON (Pre-aggregate)
            </button>
          </div>
        </div>
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Hot-Key Salting</label>
          <div className="seg-group">
            <button className={`seg-btn ${!saltHotKey ? 'active' : ''}`} onClick={() => setSaltHotKey(false)}>
              OFF
            </button>
            <button className={`seg-btn ${saltHotKey ? 'active' : ''}`} onClick={() => setSaltHotKey(true)}>
              ON (anon#0..2)
            </button>
          </div>
        </div>
      </div>

      <div className="sim-stage">
        <div className="split-3">
          <div className="engine-pane">
            <h4>1. Map Stage (3 Splits)</h4>
            {data.mappers.map((m) => (
              <div key={m.name} style={{ marginBottom: 8 }}>
                <div className="muted" style={{ fontSize: 11.5 }}>
                  {m.name}
                </div>
                <div>
                  {m.records.map((r, i) => (
                    <span key={i} className={`kv-chip ${r === 'anon' ? 'warn' : ''}`}>
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="engine-pane" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
            <div className="section-label">2. Network Shuffle &amp; Sort</div>
            <div className={`metric-val ${data.networkPackets > 12 ? 'warn' : 'good'}`} style={{ fontSize: 28, margin: '8px 0' }}>
              {data.networkPackets} msgs
            </div>
            <div className="muted" style={{ fontSize: 12.5 }}>
              {combiner
                ? 'Map-side combiner collapsed duplicate keys locally before crossing the network!'
                : 'Every single raw (key, 1) pair is sent across the network rack switch.'}
            </div>
          </div>

          <div className="engine-pane">
            <h4>3. Reduce Stage (Job waits for slowest!)</h4>
            {data.reducers.map((r) => {
              const isStraggler = r.runtimeSec > 100;
              return (
                <div key={r.id} style={{ marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <strong>Reducer #{r.id}</strong>
                    <span className="mono" style={{ color: isStraggler ? 'var(--coral)' : 'var(--emerald)' }}>
                      {r.runtimeSec}s {isStraggler ? '🐢 STRAGGLER' : ''}
                    </span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.min(100, (r.runtimeSec / 180) * 100)}%`,
                        background: isStraggler ? 'var(--coral)' : 'var(--emerald)',
                      }}
                    />
                  </div>
                  <div style={{ marginTop: 4 }}>
                    {r.groups.map(([k, v]) => (
                      <span key={k} className={`kv-chip ${k.startsWith('anon') ? 'warn' : 'fresh'}`}>
                        {k}:{v}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="metrics-row">
        <div className="metric-box">
          <div className="metric-label">Shuffle Network Packets</div>
          <div className={`metric-val ${data.networkPackets > 12 ? 'warn' : 'good'}`}>{data.networkPackets}</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Total Stage Wall-Clock Time</div>
          <div className={`metric-val ${data.maxRuntime > 100 ? 'bad' : 'good'}`}>{data.maxRuntime} sec</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Bottleneck</div>
          <div className="metric-val info" style={{ fontSize: 14 }}>
            {data.maxRuntime > 100 ? 'Reducer #1 Skew' : 'Balanced Parallelism'}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   CHAPTER 12: Kafka Partitioned Log, Consumer Groups & Event-Time Windows
   ============================================================================ */
interface StreamEvent {
  id: number;
  partition: number;
  key: string;
  eventMin: number; // 0..9 (window A: 0..4, window B: 5..9)
  procMin: number;
  late: boolean;
}

const INITIAL_STREAM_EVENTS: StreamEvent[] = [
  { id: 1, partition: 0, key: 'ord:1', eventMin: 1, procMin: 1, late: false },
  { id: 2, partition: 1, key: 'ord:2', eventMin: 2, procMin: 2, late: false },
  { id: 3, partition: 2, key: 'ord:3', eventMin: 3, procMin: 3, late: false },
  { id: 4, partition: 3, key: 'ord:4', eventMin: 6, procMin: 6, late: false },
];

export const Ch12StreamSim: React.FC = () => {
  const [consumers, setConsumers] = useState(4);
  const [nextEventId, setNextEventId] = useState(5);
  const [events, setEvents] = useState<StreamEvent[]>(INITIAL_STREAM_EVENTS);

  const produceEvent = (late: boolean) => {
    const id = nextEventId;
    setNextEventId((n) => n + 1);
    const partition = (id - 1) % 4;
    const ev: StreamEvent = late
      ? { id, partition, key: `mob:${id}`, eventMin: 2, procMin: 7, late: true }
      : { id, partition, key: `ord:${id}`, eventMin: 6 + (id % 3), procMin: 6 + (id % 3), late: false };
    setEvents((prev) => [...prev.slice(-15), ev]);
  };

  const resetStream = () => {
    setConsumers(4);
    setNextEventId(5);
    setEvents(INITIAL_STREAM_EVENTS);
  };

  // Partition assignment for 4 partitions across `consumers` pods
  const assignments: number[][] = Array.from({ length: consumers }, () => []);
  for (let p = 0; p < 4; p++) {
    assignments[p % consumers].push(p);
  }

  const idlePods = assignments.filter((a) => a.length === 0).length;
  const evWinA = events.filter((e) => e.eventMin < 5).length;
  const evWinB = events.filter((e) => e.eventMin >= 5).length;
  const procWinA = events.filter((e) => e.procMin < 5).length;
  const procWinB = events.filter((e) => e.procMin >= 5).length;
  const hasLateMismatch = evWinA !== procWinA;

  return (
    <div>
      <div className="sim-controls">
        <div className="control-group">
          <label>
            Consumer Group Pods (Topic = 4 Partitions) <span>{consumers} pods</span>
          </label>
          <input type="range" min={1} max={6} value={consumers} onChange={(e) => setConsumers(Number(e.target.value))} />
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => produceEvent(false)}>
          + Produce On-Time Event (10:06)
        </button>
        <button className="btn btn-amber btn-sm" onClick={() => produceEvent(true)}>
          + Produce Late Mobile Event (occurred 10:02, arrived 10:07)
        </button>
        <button className="btn btn-ghost btn-sm" onClick={resetStream}>
          Reset
        </button>
      </div>

      <div className="sim-stage">
        <div className="split-2">
          {/* Kafka Partitions */}
          <div className="engine-pane">
            <h4>
              Kafka Topic <code>orders</code> (4 Append-Only Partitions)
            </h4>
            <div style={{ display: 'grid', gap: 7 }}>
              {[0, 1, 2, 3].map((p) => {
                const pEvents = events.filter((e) => e.partition === p);
                const ownerPod = (p % consumers) + 1;
                return (
                  <div
                    key={p}
                    style={{
                      padding: '6px 9px',
                      background: 'var(--bg-canvas)',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <span className="mono" style={{ fontSize: 12, fontWeight: 700, minWidth: 28 }}>
                      P{p}
                    </span>
                    <div style={{ flex: 1 }}>
                      {pEvents.map((e) => (
                        <span key={e.id} className={`kv-chip ${e.late ? 'warn' : 'fresh'}`}>
                          #{e.id} {e.late ? '(LATE)' : ''}
                        </span>
                      ))}
                    </div>
                    <span className="badge badge-accent">→ Pod #{ownerPod}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Consumer Group + Event vs Processing Time */}
          <div style={{ display: 'grid', gap: 10 }}>
            <div className="engine-pane">
              <h4>
                Consumer Group Pods ({consumers})
                {idlePods > 0 && <span className="badge badge-coral">{idlePods} IDLE!</span>}
              </h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                {assignments.map((parts, idx) => (
                  <div
                    key={idx}
                    className={`node-card ${parts.length === 0 ? 'down' : 'healthy'}`}
                    style={{ padding: '7px 10px', minWidth: 92 }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 12 }}>Pod #{idx + 1}</div>
                    <div className="mono muted" style={{ fontSize: 11 }}>
                      {parts.length === 0 ? 'IDLE (wasted)' : parts.map((p) => `P${p}`).join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="engine-pane">
              <h4>Tumbling 5-Min Window Count Comparison</h4>
              <div className="split-2" style={{ gap: 8 }}>
                <div style={{ padding: 8, borderRadius: 6, background: 'var(--bg-canvas)', border: '1px solid var(--border)' }}>
                  <div className="metric-label">Event Time (True)</div>
                  <div className="mono" style={{ fontSize: 12.5, marginTop: 4 }}>
                    10:00–10:05: <strong style={{ color: 'var(--emerald)' }}>{evWinA}</strong>
                    <br />
                    10:05–10:10: <strong style={{ color: 'var(--emerald)' }}>{evWinB}</strong>
                  </div>
                </div>
                <div
                  style={{
                    padding: 8,
                    borderRadius: 6,
                    background: 'var(--bg-canvas)',
                    border: `1px solid ${hasLateMismatch ? 'var(--amber)' : 'var(--border)'}`,
                  }}
                >
                  <div className="metric-label">Processing Time (Skewed)</div>
                  <div className="mono" style={{ fontSize: 12.5, marginTop: 4 }}>
                    10:00–10:05: <strong style={{ color: hasLateMismatch ? 'var(--coral)' : 'var(--accent)' }}>{procWinA}</strong>
                    <br />
                    10:05–10:10: <strong style={{ color: hasLateMismatch ? 'var(--coral)' : 'var(--accent)' }}>{procWinB}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={`sim-callout ${idlePods > 0 ? 'bad' : hasLateMismatch ? 'warn' : 'good'}`}>
        {idlePods > 0
          ? `${idlePods} consumer pod(s) are sitting completely idle! In Kafka, a partition can only be owned by 1 consumer per group, so scaling consumers past the partition count (4) adds zero throughput.`
          : hasLateMismatch
          ? 'Look at the window mismatch! The late mobile event occurred at 10:02 but arrived at 10:07—Processing Time put it in the wrong 5-minute billing bucket, while Event Time + Watermarks tracks the real occurrence time.'
          : 'Try scaling Consumers to 6 (past 4 partitions) and producing a Late Mobile Event to see both core stream-processing gotchas!'}
      </div>
    </div>
  );
};

/* ============================================================================
   CHAPTER 13: Dual Writes vs CDC / Derived Data Unbundling Lab
   ============================================================================ */
export const Ch13DerivedDataSim: React.FC = () => {
  const [arch, setArch] = useState<'dual' | 'cdc'>('dual');
  const [dbPrice, setDbPrice] = useState(50);
  const [cachePrice, setCachePrice] = useState(50);
  const [searchPrice, setSearchPrice] = useState(50);
  const [warehousePrice, setWarehousePrice] = useState(50);
  const [cdcLog, setCdcLog] = useState<string[]>(['offset#1: price=$50']);
  const [status, setStatus] = useState('All 4 stores start in sync at $50. Try a Concurrent Race or Mid-Flight Crash!');

  const inSync = dbPrice === cachePrice && dbPrice === searchPrice && dbPrice === warehousePrice;

  const runNormal = () => {
    const next = dbPrice === 50 ? 40 : 50;
    setDbPrice(next);
    setCachePrice(next);
    setSearchPrice(next);
    setWarehousePrice(next);
    if (arch === 'cdc') setCdcLog((l) => [...l.slice(-4), `offset#${l.length + 1}: price=$${next}`]);
    setStatus(`Normal single update to $${next}: all derived stores updated cleanly.`);
  };

  const runConcurrentRace = () => {
    if (arch === 'dual') {
      // Server 1 writes $45, Server 2 writes $35 -> DB applies [45, 35], ES receives [35, 45]!
      setDbPrice(35);
      setCachePrice(35);
      setSearchPrice(45);
      setWarehousePrice(45);
      setStatus(
        'DUAL-WRITE RACE CONDITION! Concurrent servers applied updates in order [$45 → $35] at Postgres, but network jitter delivered [$35 → $45] to Elasticsearch & Analytics. Silent permanent drift!',
      );
    } else {
      setDbPrice(35);
      setCachePrice(35);
      setSearchPrice(35);
      setWarehousePrice(35);
      setCdcLog((l) => [...l.slice(-3), `offset#${l.length + 1}: price=$45`, `offset#${l.length + 2}: price=$35`]);
      setStatus(
        'CDC ORDERED CONVERGENCE! Postgres WAL defines the single global commit order [$45 → $35]; Debezium/Kafka streams both offsets in exact order so every derived store converges on $35.',
      );
    }
  };

  const runCrash = () => {
    if (arch === 'dual') {
      setDbPrice(29);
      setCachePrice(29);
      // App crashes before updating Search & Warehouse!
      setStatus(
        'PARTIAL FAILURE! App server updated Postgres ($29) and Redis ($29), then crashed before calling Elasticsearch ($' +
          searchPrice +
          ') or Warehouse ($' +
          warehousePrice +
          '). Customers see wrong prices in search indefinitely!',
      );
    } else {
      setDbPrice(29);
      setCachePrice(29);
      setSearchPrice(29);
      setWarehousePrice(29);
      setCdcLog((l) => [...l.slice(-4), `offset#${l.length + 1}: price=$29 (replayed after crash ✓)`]);
      setStatus(
        'CRASH RESILIENT! App only commits once to Postgres. Even if a downstream connector crashes mid-flight, it resumes from its last committed Kafka offset and updates every derived store to $29.',
      );
    }
  };

  const reset = () => {
    setDbPrice(50);
    setCachePrice(50);
    setSearchPrice(50);
    setWarehousePrice(50);
    setCdcLog(['offset#1: price=$50']);
    setStatus('Reset all stores to $50.');
  };

  return (
    <div>
      <div className="sim-controls">
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Integration Pattern</label>
          <div className="seg-group">
            <button className={`seg-btn ${arch === 'dual' ? 'active' : ''}`} onClick={() => { setArch('dual'); reset(); }}>
              Application Dual Writes (Fragile)
            </button>
            <button className={`seg-btn ${arch === 'cdc' ? 'active' : ''}`} onClick={() => { setArch('cdc'); reset(); }}>
              CDC + Event Log (Unbundled)
            </button>
          </div>
        </div>
        <button className="btn btn-sm" onClick={runNormal}>
          Normal Price Edit
        </button>
        <button className="btn btn-amber btn-sm" onClick={runConcurrentRace}>
          Simulate Concurrent Race
        </button>
        <button className="btn btn-coral btn-sm" onClick={runCrash}>
          Crash Mid-Flight
        </button>
        <button className="btn btn-ghost btn-sm" onClick={reset}>
          Reset
        </button>
      </div>

      <div className="sim-stage">
        <div className="split-4">
          <div className="node-card leader">
            <div className="section-label">System of Record</div>
            <strong>PostgreSQL</strong>
            <div className="metric-val info" style={{ marginTop: 8 }}>
              ${dbPrice}
            </div>
            <div className="muted" style={{ fontSize: 11.5 }}>
              Source of truth
            </div>
          </div>

          <div className={`node-card ${cachePrice === dbPrice ? 'healthy' : 'down'}`}>
            <div className="section-label">Derived View 1</div>
            <strong>Redis Cache</strong>
            <div className={`metric-val ${cachePrice === dbPrice ? 'good' : 'bad'}`} style={{ marginTop: 8 }}>
              ${cachePrice}
            </div>
            <div className="muted" style={{ fontSize: 11.5 }}>
              {cachePrice === dbPrice ? 'In sync ✓' : 'DRIFTED ✗'}
            </div>
          </div>

          <div className={`node-card ${searchPrice === dbPrice ? 'healthy' : 'down'}`}>
            <div className="section-label">Derived View 2</div>
            <strong>Elasticsearch</strong>
            <div className={`metric-val ${searchPrice === dbPrice ? 'good' : 'bad'}`} style={{ marginTop: 8 }}>
              ${searchPrice}
            </div>
            <div className="muted" style={{ fontSize: 11.5 }}>
              {searchPrice === dbPrice ? 'In sync ✓' : 'DRIFTED ✗'}
            </div>
          </div>

          <div className={`node-card ${warehousePrice === dbPrice ? 'healthy' : 'down'}`}>
            <div className="section-label">Derived View 3</div>
            <strong>Analytics DW</strong>
            <div className={`metric-val ${warehousePrice === dbPrice ? 'good' : 'bad'}`} style={{ marginTop: 8 }}>
              ${warehousePrice}
            </div>
            <div className="muted" style={{ fontSize: 11.5 }}>
              {warehousePrice === dbPrice ? 'In sync ✓' : 'DRIFTED ✗'}
            </div>
          </div>
        </div>

        {arch === 'cdc' && (
          <div style={{ marginTop: 12, padding: '8px 10px', borderRadius: 6, background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <span className="muted" style={{ fontSize: 11.5, marginRight: 8 }}>
              Ordered CDC Log (Debezium → Kafka):
            </span>
            {cdcLog.map((e, i) => (
              <span key={i} className="kv-chip fresh">
                {e}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className={`sim-callout ${inSync ? 'good' : 'bad'}`}>{status}</div>
    </div>
  );
};

/* ============================================================================
   CHAPTER 14: Algorithmic Feedback Loop & Crypto-Shredding Simulator
   ============================================================================ */
export const Ch14EthicsPrivacySim: React.FC = () => {
  const [tab, setTab] = useState<'loop' | 'gdpr'>('loop');

  // Feedback loop state
  const [guardrail, setGuardrail] = useState(false);
  const [cycles, setCycles] = useState(6);

  // Crypto-shredding state
  const [piiMode, setPiiMode] = useState<'plaintext' | 'crypto'>('crypto');
  const [erased, setErased] = useState(false);

  const trajectory = useMemo(() => {
    // Two equally qualified groups starting with slight historical exposure gap (56% vs 44%)
    const pts: { cycle: number; groupA: number; groupB: number }[] = [];
    let a = 56;
    for (let c = 0; c <= cycles; c++) {
      pts.push({ cycle: c, groupA: Math.round(a), groupB: Math.round(100 - a) });
      if (guardrail) {
        // Active exploration + fairness calibration pulls back toward true 50/50 baseline
        a = a + (50 - a) * 0.35;
      } else {
        // Self-reinforcing loop: group getting more exposure generates more positive training clicks
        a = Math.min(96, a + (a - 50) * 0.42);
      }
    }
    return pts;
  }, [guardrail, cycles]);

  const finalPoint = trajectory[trajectory.length - 1];

  return (
    <div>
      <div className="sim-controls">
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Interactive Scenario</label>
          <div className="seg-group">
            <button className={`seg-btn ${tab === 'loop' ? 'active' : ''}`} onClick={() => setTab('loop')}>
              Feedback Loop Amplification
            </button>
            <button className={`seg-btn ${tab === 'gdpr' ? 'active' : ''}`} onClick={() => setTab('gdpr')}>
              GDPR Erasure (Crypto-Shredding)
            </button>
          </div>
        </div>

        {tab === 'loop' ? (
          <>
            <div className="control-group">
              <label>
                Retraining Cycles <span>{cycles} cycles</span>
              </label>
              <input type="range" min={1} max={10} value={cycles} onChange={(e) => setCycles(Number(e.target.value))} />
            </div>
            <div className="control-group" style={{ minWidth: 'auto' }}>
              <label>Model Policy</label>
              <div className="seg-group">
                <button className={`seg-btn ${!guardrail ? 'active' : ''}`} onClick={() => setGuardrail(false)}>
                  Unchecked Exploitation
                </button>
                <button className={`seg-btn ${guardrail ? 'active' : ''}`} onClick={() => setGuardrail(true)}>
                  Exploration + Fairness Audit
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="control-group" style={{ minWidth: 'auto' }}>
              <label>Immutable Archive Design</label>
              <div className="seg-group">
                <button
                  className={`seg-btn ${piiMode === 'plaintext' ? 'active' : ''}`}
                  onClick={() => {
                    setPiiMode('plaintext');
                    setErased(false);
                  }}
                >
                  Plaintext PII in S3/Kafka
                </button>
                <button
                  className={`seg-btn ${piiMode === 'crypto' ? 'active' : ''}`}
                  onClick={() => {
                    setPiiMode('crypto');
                    setErased(false);
                  }}
                >
                  Crypto-Shredding (Per-User KMS Key)
                </button>
              </div>
            </div>
            <button className="btn btn-coral btn-sm" onClick={() => setErased(true)} disabled={erased}>
              Execute GDPR Delete (User #42)
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setErased(false)}>
              Reset
            </button>
          </>
        )}
      </div>

      {tab === 'loop' ? (
        <>
          <div className="sim-stage">
            <div className="muted" style={{ fontSize: 12.5, marginBottom: 10 }}>
              Both cohorts are equally qualified (50/50), but Cycle 0 starts with a small 56%/44% historical training skew:
            </div>
            <div style={{ display: 'grid', gap: 7 }}>
              {trajectory.map((pt) => (
                <div key={pt.cycle} style={{ display: 'grid', gridTemplateColumns: '72px 1fr 78px', gap: 10, alignItems: 'center' }}>
                  <span className="mono muted" style={{ fontSize: 12 }}>
                    Cycle {pt.cycle}
                  </span>
                  <div style={{ display: 'flex', height: 18, borderRadius: 999, overflow: 'hidden', background: 'var(--bg-subtle)' }}>
                    <div
                      style={{
                        width: `${pt.groupA}%`,
                        background: pt.groupA > 75 ? 'var(--coral)' : 'var(--accent)',
                        transition: 'width 0.25s',
                      }}
                    />
                    <div
                      style={{
                        width: `${pt.groupB}%`,
                        background: 'var(--emerald)',
                        transition: 'width 0.25s',
                      }}
                    />
                  </div>
                  <span className="mono" style={{ fontSize: 12, textAlign: 'right' }}>
                    {pt.groupA}% / {pt.groupB}%
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className={`sim-callout ${finalPoint.groupA > 75 ? 'bad' : 'good'}`}>
            {guardrail
              ? `Balanced at ${finalPoint.groupA}% / ${finalPoint.groupB}%! Introducing controlled exploration and measuring outcome parity breaks the self-fulfilling prophecy.`
              : `Runaway feedback loop (${finalPoint.groupA}% / ${finalPoint.groupB}%)! Because the model only observes outcomes on users it selected, a tiny 6% initial skew snowballs into near-total exclusion.`}
          </div>
        </>
      ) : (
        <>
          <div className="sim-stage">
            <div className="split-2">
              <div className={`node-card ${erased && piiMode === 'crypto' ? 'down' : 'leader'}`}>
                <strong>Key Store (KMS / Vault)</strong>
                <div className="mono" style={{ fontSize: 12.5, marginTop: 8 }}>
                  {piiMode === 'plaintext'
                    ? 'No per-user key (PII written raw to every event)'
                    : erased
                    ? 'key_user_42 = [DESTROYED ✕]'
                    : 'key_user_42 = "aes256:9f82a1...c4" (ACTIVE)'}
                </div>
              </div>

              <div className={`node-card ${erased && piiMode === 'plaintext' ? 'partitioned' : 'healthy'}`}>
                <strong>Immutable 5-Year S3 Parquet Archive (240 TB)</strong>
                <pre className="code-block" style={{ marginTop: 8 }}>
                  {piiMode === 'plaintext'
                    ? erased
                      ? `{ "event": "order", "user_id": 42,\n  "email": "alice@example.com" }  // STILL EXPOSED!\n// Must rewrite 240 TB of historical Parquet files!`
                      : `{ "event": "order", "user_id": 42,\n  "email": "alice@example.com", "amount": 49 }`
                    : erased
                    ? `{ "event": "order", "user_id": 42,\n  "pii": "enc:7a8f2c..." } // PERMANENTLY UNREADABLE ✓\n// Zero S3 files rewritten; aggregate revenue intact!`
                    : `{ "event": "order", "user_id": 42,\n  "pii": decrypt(key_user_42) -> "alice@example.com",\n  "amount": 49 }`}
                </pre>
              </div>
            </div>
          </div>
          <div className={`sim-callout ${erased && piiMode === 'plaintext' ? 'bad' : erased ? 'good' : ''}`}>
            {!erased
              ? 'Click "Execute GDPR Delete (User #42)" under both designs to see how crypto-shredding reconciles immutable logs with privacy erasure.'
              : piiMode === 'crypto'
              ? 'Clean erasure in milliseconds! Deleting User #42’s encryption key renders all historical PII across Kafka and 5 years of S3 backups permanently unrecoverable without touching immutable files.'
              : 'Operational nightmare! Storing raw PII inside immutable archives forces expensive, error-prone full-lake rewrites for every single user deletion request.'}
          </div>
        </>
      )}
    </div>
  );
};
