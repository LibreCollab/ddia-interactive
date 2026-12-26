import React, { useMemo, useState } from 'react';
import { InlineCode } from '../components/InlineCode';

/* ============================================================================
   CHAPTER 1: Tail Latency & Fan-Out Amplification Lab
   ============================================================================ */
interface CallSample {
  id: number;
  ms: number;
  hedgedMs?: number;
  isSlow: boolean;
}

function generateRun(fanout: number, tailProbPct: number, hedged: boolean): CallSample[] {
  const p = tailProbPct / 100;
  const arr: CallSample[] = [];
  for (let i = 1; i <= fanout; i++) {
    const slow = Math.random() < p;
    const base = slow ? 260 + Math.round(Math.random() * 240) : 12 + Math.round(Math.random() * 26);
    let hedgedMs: number | undefined;
    if (hedged && base > 50) {
      const backupSlow = Math.random() < p;
      const backup = backupSlow ? 260 + Math.round(Math.random() * 200) : 14 + Math.round(Math.random() * 24);
      hedgedMs = Math.min(base, 50 + backup);
    }
    const finalMs = hedgedMs ?? base;
    arr.push({ id: i, ms: base, hedgedMs, isSlow: finalMs >= 200 });
  }
  return arr;
}

export const Ch01TailLatencySim: React.FC = () => {
  const [fanout, setFanout] = useState(25);
  const [tailProb, setTailProb] = useState(1.5);
  const [hedged, setHedged] = useState(false);
  const [samples, setSamples] = useState<CallSample[]>(() => generateRun(25, 1.5, false));

  const fireRequest = (f = fanout, tp = tailProb, h = hedged) => {
    setSamples(generateRun(f, tp, h));
  };

  const pSingle = tailProb / 100;
  const effectiveSlowProb = hedged ? pSingle * pSingle : pSingle;
  const endToEndSlowPct = (1 - Math.pow(1 - effectiveSlowProb, fanout)) * 100;

  const effectiveLatencies = samples.map((s) => s.hedgedMs ?? s.ms);
  const userWaitMs = Math.max(...effectiveLatencies);
  const stragglerIdx = effectiveLatencies.indexOf(userWaitMs);
  const hedgedCount = samples.filter((s) => s.hedgedMs !== undefined).length;
  const extraTrafficPct = hedged ? tailProb.toFixed(1) : '0.0';

  return (
    <div>
      <div className="sim-controls">
        <div className="control-group">
          <label>
            Parallel Fan-Out (N) <span>{fanout} calls</span>
          </label>
          <input
            type="range"
            min={1}
            max={60}
            value={fanout}
            onChange={(e) => {
              const v = Number(e.target.value);
              setFanout(v);
              fireRequest(v, tailProb, hedged);
            }}
          />
        </div>
        <div className="control-group">
          <label>
            Single-Call Slow Tail <span>{tailProb.toFixed(1)}%</span>
          </label>
          <input
            type="range"
            min={0.5}
            max={5}
            step={0.5}
            value={tailProb}
            onChange={(e) => {
              const v = Number(e.target.value);
              setTailProb(v);
              fireRequest(fanout, v, hedged);
            }}
          />
        </div>
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Hedged Requests (after 50ms)</label>
          <div className="seg-group">
            <button
              className={`seg-btn ${!hedged ? 'active' : ''}`}
              onClick={() => {
                setHedged(false);
                fireRequest(fanout, tailProb, false);
              }}
            >
              OFF
            </button>
            <button
              className={`seg-btn ${hedged ? 'active' : ''}`}
              onClick={() => {
                setHedged(true);
                fireRequest(fanout, tailProb, true);
              }}
            >
              ON (Backup Call)
            </button>
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => fireRequest()}>
          Fire Page Request
        </button>
      </div>

      <div className="sim-stage">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, fontSize: 12.5 }}>
          <span className="muted">
            API Gateway fans out to <strong>{fanout}</strong> parallel services — user waits for the{' '}
            <strong>slowest</strong> bar:
          </span>
          <span className="mono" style={{ color: userWaitMs >= 200 ? 'var(--coral)' : 'var(--emerald)' }}>
            End-to-End Wait: {userWaitMs} ms (Service #{stragglerIdx + 1})
          </span>
        </div>

        <svg viewBox="0 0 820 175" width="100%" style={{ display: 'block', minWidth: 520 }}>
          {/* SLA threshold line */}
          <line x1="0" y1="65" x2="820" y2="65" stroke="var(--coral)" strokeDasharray="4 4" opacity="0.6" />
          <text x="6" y="58" fill="var(--coral)" fontSize="11" fontFamily="monospace">
            200ms SLA Breach Threshold
          </text>
          <line x1="0" y1="150" x2="820" y2="150" stroke="var(--border-strong)" />

          {samples.map((s, i) => {
            const eff = s.hedgedMs ?? s.ms;
            const slotW = 800 / samples.length;
            const barW = Math.max(4, Math.min(26, slotW - 3));
            const x = 10 + i * slotW + (slotW - barW) / 2;
            const h = Math.min(135, (eff / 500) * 135);
            const rawH = Math.min(135, (s.ms / 500) * 135);
            const isMax = i === stragglerIdx;
            const fill = eff >= 200 ? 'var(--coral)' : isMax ? 'var(--amber)' : 'var(--accent)';
            return (
              <g key={s.id}>
                {s.hedgedMs !== undefined && s.ms > s.hedgedMs && (
                  <rect
                    x={x}
                    y={150 - rawH}
                    width={barW}
                    height={rawH}
                    rx={2}
                    fill="var(--coral)"
                    opacity={0.22}
                  />
                )}
                <rect
                  x={x}
                  y={150 - h}
                  width={barW}
                  height={h}
                  rx={2}
                  fill={fill}
                  stroke={isMax ? 'var(--text)' : 'none'}
                  strokeWidth={isMax ? 1.5 : 0}
                />
              </g>
            );
          })}
          <text x="10" y="168" fill="var(--text-dim)" fontSize="11" fontFamily="monospace">
            Service #1 ────────────────────────── parallel calls ────────────────────────── Service #{fanout}
          </text>
        </svg>
      </div>

      <div className="metrics-row">
        <div className="metric-box">
          <div className="metric-label">P(End-to-End Slow)</div>
          <div className={`metric-val ${endToEndSlowPct > 15 ? 'bad' : endToEndSlowPct > 5 ? 'warn' : 'good'}`}>
            {endToEndSlowPct.toFixed(1)}%
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-label">This Request Latency</div>
          <div className={`metric-val ${userWaitMs >= 200 ? 'bad' : 'good'}`}>{userWaitMs} ms</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Extra Hedged Load</div>
          <div className="metric-val info">
            +{extraTrafficPct}% {hedged ? `(${hedgedCount} sent)` : ''}
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Formula</div>
          <div className="metric-val" style={{ fontSize: 13.5, marginTop: 6 }}>
            1 − (1 − p)<sup>{fanout}</sup>
          </div>
        </div>
      </div>

      <div className={`sim-callout ${endToEndSlowPct > 15 ? 'bad' : hedged ? 'good' : ''}`}>
        {hedged
          ? `Hedged requests fire a backup read if a backend hasn't replied by 50ms. Both primary AND backup must hit the slow tail simultaneously (p² = ${(effectiveSlowProb * 100).toFixed(3)}%), slashing end-to-end slow requests to ${endToEndSlowPct.toFixed(1)}% for only ~${extraTrafficPct}% extra load.`
          : `At N=${fanout} parallel calls and ${tailProb.toFixed(1)}% single-service tail latency, ${endToEndSlowPct.toFixed(1)}% of users experience a slow page load—even though every individual service looks 98–99% healthy on its own dashboard!`}
      </div>
    </div>
  );
};

/* ============================================================================
   CHAPTER 2: Saturation, Retry Storm & Load Shedding Simulator
   ============================================================================ */
type RetryMode = 'none' | 'blind' | 'resilient';

export const Ch02ScalabilitySim: React.FC = () => {
  const [incomingQps, setIncomingQps] = useState(18000);
  const [capacityQps, setCapacityQps] = useState(20000);
  const [payloadKb, setPayloadKb] = useState(4);
  const [mode, setMode] = useState<RetryMode>('blind');

  const sim = useMemo(() => {
    // Simulate 10 time ticks with a 3-tick burst at ticks 3..5 (+35% spike)
    const ticks: {
      tick: number;
      externalQps: number;
      totalQps: number;
      goodput: number;
      latencyMs: number;
      shed: number;
      timeouts: number;
    }[] = [];

    let retryCarry = 0;
    for (let t = 1; t <= 10; t++) {
      const burstMult = t >= 3 && t <= 5 ? 1.38 : 1.0;
      const externalQps = Math.round(incomingQps * burstMult);

      let totalQps = externalQps;
      let shed = 0;
      if (mode === 'blind') {
        totalQps = externalQps + retryCarry;
      } else if (mode === 'resilient') {
        // Retry budget caps retries at 10% + edge load shedding caps offered load at 96% capacity
        const offered = externalQps + Math.min(retryCarry, Math.round(externalQps * 0.1));
        const maxAdmit = Math.round(capacityQps * 0.96);
        if (offered > maxAdmit) {
          shed = offered - maxAdmit;
          totalQps = maxAdmit;
        } else {
          totalQps = offered;
        }
      }

      const util = totalQps / capacityQps;
      let latencyMs: number;
      let goodput: number;
      let timeouts = 0;

      if (util < 0.8) {
        latencyMs = Math.round(14 / (1 - util * 0.85));
        goodput = totalQps;
      } else if (util < 1.0) {
        latencyMs = Math.round(35 + Math.pow((util - 0.78) * 10, 2.3) * 18);
        goodput = totalQps;
      } else {
        // Saturated! Queue explodes -> timeouts & throughput degradation under contention
        const overload = util - 1.0;
        latencyMs = Math.min(5000, Math.round(480 + overload * 3400));
        const collapsePenalty = mode === 'blind' ? Math.max(0.28, 1 - overload * 0.45) : 0.92;
        goodput = Math.round(capacityQps * collapsePenalty);
        timeouts = Math.max(0, totalQps - goodput);
      }

      retryCarry = mode === 'blind' ? Math.min(capacityQps * 2.5, Math.round(timeouts * 2.2)) : Math.round(timeouts * 0.25);

      ticks.push({ tick: t, externalQps, totalQps, goodput, latencyMs, shed, timeouts });
    }
    return ticks;
  }, [incomingQps, capacityQps, mode]);

  const peakLatency = Math.max(...sim.map((s) => s.latencyMs));
  const finalTick = sim[sim.length - 1];
  const recovered = finalTick.latencyMs < 200;
  const networkMBs = ((incomingQps * payloadKb) / 1024).toFixed(1);
  const dailyStorageGB = ((incomingQps * 0.2 * payloadKb * 86400) / (1024 * 1024)).toFixed(0);

  return (
    <div>
      <div className="sim-controls">
        <div className="control-group">
          <label>
            Baseline QPS <span>{incomingQps.toLocaleString()}/s</span>
          </label>
          <input
            type="range"
            min={6000}
            max={28000}
            step={1000}
            value={incomingQps}
            onChange={(e) => setIncomingQps(Number(e.target.value))}
          />
        </div>
        <div className="control-group">
          <label>
            Cluster Capacity <span>{capacityQps.toLocaleString()}/s</span>
          </label>
          <input
            type="range"
            min={10000}
            max={35000}
            step={1000}
            value={capacityQps}
            onChange={(e) => setCapacityQps(Number(e.target.value))}
          />
        </div>
        <div className="control-group">
          <label>
            Avg Payload <span>{payloadKb} KB</span>
          </label>
          <input
            type="range"
            min={1}
            max={32}
            value={payloadKb}
            onChange={(e) => setPayloadKb(Number(e.target.value))}
          />
        </div>
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Overload Strategy (3-tick +38% Burst at T3–T5)</label>
          <div className="seg-group">
            <button className={`seg-btn ${mode === 'none' ? 'active' : ''}`} onClick={() => setMode('none')}>
              No Retries
            </button>
            <button className={`seg-btn ${mode === 'blind' ? 'active' : ''}`} onClick={() => setMode('blind')}>
              Blind 3x Retries
            </button>
            <button className={`seg-btn ${mode === 'resilient' ? 'active' : ''}`} onClick={() => setMode('resilient')}>
              Jitter + Load Shedding
            </button>
          </div>
        </div>
      </div>

      <div className="sim-stage">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 8, fontSize: 12 }}>
          <span className="muted">
            Timeline (T1–T10): <strong>T3–T5 = +38% spike</strong>, then traffic returns to normal at T6.
          </span>
          <span className="mono" style={{ whiteSpace: 'nowrap', color: recovered ? 'var(--emerald)' : 'var(--coral)' }}>
            {recovered ? '● RECOVERED' : '● METASTABLE COLLAPSE'}
          </span>
        </div>

        <svg viewBox="0 0 820 212" width="100%" style={{ display: 'block', minWidth: 520 }}>
          {/* Burst highlight zone */}
          <rect x="174" y="10" width="234" height="172" fill="var(--amber)" opacity="0.09" rx="4" />
          <text x="182" y="24" fill="var(--amber)" fontSize="10.5" fontFamily="monospace">
            +38% Traffic Burst (T3-T5)
          </text>

          {/* Capacity line: baseline y=182, max bar height=126 -> Y = 182 - (1/2.2)*126 ≈ 125 */}
          <line x1="20" y1="125" x2="800" y2="125" stroke="var(--emerald)" strokeDasharray="5 4" opacity="0.8" />
          <rect x="590" y="6" width="212" height="18" rx="4" fill="var(--bg-canvas)" stroke="var(--emerald)" strokeOpacity="0.45" />
          <text x="696" y="18.5" textAnchor="middle" fill="var(--emerald)" fontSize="10.5" fontFamily="monospace">
            --- Capacity ({capacityQps.toLocaleString()} QPS)
          </text>

          {sim.map((d, idx) => {
            const x = 32 + idx * 78;
            const maxScale = capacityQps * 2.2;
            const totalH = Math.min(126, (d.totalQps / maxScale) * 126);
            const goodH = Math.min(126, (d.goodput / maxScale) * 126);
            const shedH = Math.min(40, (d.shed / maxScale) * 126);
            const barColor = d.latencyMs > 600 ? 'var(--coral)' : d.latencyMs > 180 ? 'var(--amber)' : 'var(--accent)';
            const labelText = d.latencyMs >= 1000 ? `${(d.latencyMs / 1000).toFixed(1)}s` : `${d.latencyMs}ms`;
            const rawLabelY = 182 - totalH - 10;
            // Keep bar-top label cleanly clear of the y=125 dashed capacity line
            const labelY = rawLabelY >= 115 && rawLabelY <= 134 ? 114 : rawLabelY;
            return (
              <g key={d.tick}>
                {/* Total offered load */}
                <rect x={x} y={182 - totalH} width={22} height={totalH} rx={3} fill={barColor} opacity={0.38} />
                {/* Goodput */}
                <rect x={x} y={182 - goodH} width={22} height={goodH} rx={3} fill="var(--emerald)" />
                {/* Shed load */}
                {shedH > 1 && (
                  <rect x={x + 25} y={182 - shedH} width={10} height={shedH} rx={2} fill="var(--amber)" />
                )}
                <text x={x + 11} y="199" textAnchor="middle" fill="var(--text-muted)" fontSize="11" fontFamily="monospace">
                  T{d.tick}
                </text>
                <rect x={x - 9} y={labelY - 10} width={40} height={14} rx={3} fill="var(--bg-canvas)" />
                <text
                  x={x + 11}
                  y={labelY}
                  textAnchor="middle"
                  fill={d.latencyMs > 500 ? 'var(--coral)' : 'var(--text-muted)'}
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {labelText}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="metrics-row">
        <div className="metric-box">
          <div className="metric-label">Peak p99 Latency</div>
          <div className={`metric-val ${peakLatency > 600 ? 'bad' : peakLatency > 180 ? 'warn' : 'good'}`}>
            {peakLatency} ms
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Post-Burst (T10)</div>
          <div className={`metric-val ${recovered ? 'good' : 'bad'}`}>
            {recovered ? 'Healthy' : 'Retry Storm'}
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Baseline Network</div>
          <div className="metric-val info">{networkMBs} MB/s</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Daily Write Vol.</div>
          <div className="metric-val info">{dailyStorageGB} GB/day</div>
        </div>
      </div>

      <div className={`sim-callout ${!recovered ? 'bad' : mode === 'resilient' ? 'good' : 'warn'}`}>
        {mode === 'blind' && !recovered
          ? 'Metastable failure! Even after the T3–T5 traffic spike ends at T6, timed-out clients keep retrying immediately, keeping total QPS above capacity so goodput collapses indefinitely.'
          : mode === 'resilient'
          ? 'Load shedding returns fast 503s for excess traffic at the edge while retry budgets prevent amplification—so healthy capacity stays near 96% and p99 stays low throughout the burst!'
          : 'Try raising Baseline QPS to 18,000+ and switching between "Blind 3x Retries" and "Jitter + Load Shedding" to watch a metastable retry storm form and get neutralized.'}
      </div>
    </div>
  );
};

/* ============================================================================
   CHAPTER 3: Relational vs Document vs Graph Data Model Explorer
   ============================================================================ */
type ModelType = 'relational' | 'document' | 'graph';
type QueryType = 'profile' | 'rename_org' | 'fraud_3hop';

const MODEL_SCENARIOS: Record<
  ModelType,
  Record<
    QueryType,
    {
      seeks: string;
      writeFanout: string;
      rating: 'good' | 'warn' | 'bad';
      code: string;
      nodes: string[];
      explanation: string;
    }
  >
> = {
  relational: {
    profile: {
      seeks: '3–4 index seeks (JOIN)',
      writeFanout: '0 (read-only)',
      rating: 'warn',
      nodes: ['users', 'positions', 'companies'],
      code: `SELECT u.*, p.title, c.name
FROM users u
LEFT JOIN positions p ON p.user_id = u.id
LEFT JOIN companies c ON c.id = p.company_id
WHERE u.id = 42;`,
      explanation:
        'Normalized tables keep data clean with zero duplication, but assembling one nested profile touches multiple tables/indexes.',
    },
    rename_org: {
      seeks: '1 primary-key lookup',
      writeFanout: '1 row updated (Atomic!)',
      rating: 'good',
      nodes: ['companies'],
      code: `UPDATE companies
SET name = 'Acme Cloud', logo_url = '...'
WHERE id = 77;  -- Instantly visible to 50M users!`,
      explanation:
        'Normalized many-to-one references shine here: updating 1 single row in `companies` atomically rebrands every employee profile.',
    },
    fraud_3hop: {
      seeks: 'High (Recursive CTE / self-joins)',
      writeFanout: '0',
      rating: 'warn',
      nodes: ['users', 'devices', 'cards', 'users (hop 2..3)'],
      code: `WITH RECURSIVE ring AS (
  SELECT src, dst, 1 AS depth FROM links WHERE src = 42
  UNION ALL
  SELECT l.src, l.dst, r.depth + 1
  FROM links l JOIN ring r ON l.src = r.dst WHERE r.depth < 3
) SELECT * FROM ring;`,
      explanation:
        'Variable-length multi-hop queries require recursive CTEs and repeated index joins, which get awkward and slow as depth grows.',
    },
  },
  document: {
    profile: {
      seeks: '1 single disk seek (Locality!)',
      writeFanout: '0 (read-only)',
      rating: 'good',
      nodes: ['user_doc #42 (embeds positions + company)'],
      code: `db.users.findOne({ _id: 42 })
// Returns complete JSON aggregate in 1 contiguous read!`,
      explanation:
        'Document storage locality is unmatched for tree-structured 1:many aggregates: the entire profile lives contiguously on disk.',
    },
    rename_org: {
      seeks: 'Full scan / Secondary index scan',
      writeFanout: '100,000+ docs rewritten!',
      rating: 'bad',
      nodes: ['user_doc #1', 'user_doc #42', '... 100k embedded copies!'],
      code: `db.users.updateMany(
  { "positions.companyId": 77 },
  { $set: { "positions.$[e].companyName": "Acme Cloud" } }
) // Massive fan-out write, non-atomic across shards!`,
      explanation:
        'Embedded denormalization turns a 1-row change into a huge multi-document fan-out write prone to partial updates and lock/IO spikes.',
    },
    fraud_3hop: {
      seeks: 'N+1 app round-trips / $graphLookup',
      writeFanout: '0',
      rating: 'bad',
      nodes: ['App Loop -> Doc -> IDs -> Docs -> IDs -> Docs'],
      code: `// Application-level emulated joins:
const u = await db.users.findOne(42);
const devices = await db.devices.find({ id: { $in: u.deviceIds } });
// Repeats N+1 network hops across documents...`,
      explanation:
        'Document databases struggle with many-to-many graphs—joins get pushed into application code with heavy network round-trips.',
    },
  },
  graph: {
    profile: {
      seeks: '1 node + outgoing edges',
      writeFanout: '0',
      rating: 'good',
      nodes: ['(:User {id:42})', '-[:WORKS_AT]->', '(:Company {id:77})'],
      code: `MATCH (u:User {id: 42})-[r:WORKS_AT]->(c:Company)
RETURN u, r, c;`,
      explanation:
        'Works cleanly for small traversals, though pure single-aggregate CRUD usually has more operational overhead than Postgres/Mongo.',
    },
    rename_org: {
      seeks: '1 vertex lookup',
      writeFanout: '1 vertex updated',
      rating: 'good',
      nodes: ['(:Company {id:77})'],
      code: `MATCH (c:Company {id: 77})
SET c.name = 'Acme Cloud';`,
      explanation:
        'Because companies are first-class vertices connected by edges, updating the company node updates it for every connected user.',
    },
    fraud_3hop: {
      seeks: 'Index-free adjacency (Pointer hops)',
      writeFanout: '0',
      rating: 'good',
      nodes: ['User 42', '-> Device A', '-> User 88', '-> Card X', '-> Fraudster 99'],
      code: `MATCH path = (u:User {id: 42})-[:USES_DEVICE|SHARES_CARD*1..3]-(other:User)
WHERE other.flagged_fraud = true
RETURN path;`,
      explanation:
        'Graph databases shine on arbitrary multi-hop traversals (fraud rings, permissions/ReBAC, recommendations) with expressive declarative syntax.',
    },
  },
};

export const Ch03DataModelsSim: React.FC = () => {
  const [model, setModel] = useState<ModelType>('relational');
  const [query, setQuery] = useState<QueryType>('profile');
  const active = MODEL_SCENARIOS[model][query];

  return (
    <div>
      <div className="sim-controls">
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>1. Choose Data Model</label>
          <div className="seg-group">
            {(['relational', 'document', 'graph'] as ModelType[]).map((m) => (
              <button key={m} className={`seg-btn ${model === m ? 'active' : ''}`} onClick={() => setModel(m)}>
                {m === 'relational' ? 'Relational (SQL)' : m === 'document' ? 'Document (NoSQL)' : 'Graph (Property)'}
              </button>
            ))}
          </div>
        </div>
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>2. Run Access Pattern</label>
          <div className="seg-group">
            <button className={`seg-btn ${query === 'profile' ? 'active' : ''}`} onClick={() => setQuery('profile')}>
              Fetch Profile
            </button>
            <button className={`seg-btn ${query === 'rename_org' ? 'active' : ''}`} onClick={() => setQuery('rename_org')}>
              Rename Org Globally
            </button>
            <button className={`seg-btn ${query === 'fraud_3hop' ? 'active' : ''}`} onClick={() => setQuery('fraud_3hop')}>
              3-Hop Fraud Ring
            </button>
          </div>
        </div>
      </div>

      <div className="sim-stage">
        <div className="split-2">
          <div className="engine-pane">
            <h4>
              Touched Storage Structures
              <span className={`badge badge-${active.rating === 'good' ? 'emerald' : active.rating === 'warn' ? 'amber' : 'coral'}`}>
                {active.rating === 'good' ? 'Optimal Fit' : active.rating === 'warn' ? 'Acceptable' : 'Anti-Pattern at Scale'}
              </span>
            </h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '12px 0' }}>
              {active.nodes.map((n, idx) => (
                <React.Fragment key={n}>
                  <span className={`kv-chip ${active.rating === 'good' ? 'fresh' : active.rating === 'bad' ? 'danger' : 'warn'}`}>
                    {n}
                  </span>
                  {idx < active.nodes.length - 1 && <span className="muted">→</span>}
                </React.Fragment>
              ))}
            </div>
            <p className="muted" style={{ fontSize: 13, margin: '8px 0 0' }}>
              <InlineCode text={active.explanation} />
            </p>
          </div>

          <div className="engine-pane">
            <h4>Query / Execution Shape</h4>
            <pre className="code-block">{active.code}</pre>
          </div>
        </div>
      </div>

      <div className="metrics-row">
        <div className="metric-box">
          <div className="metric-label">Read I/O Pattern</div>
          <div className={`metric-val ${active.rating}`} style={{ fontSize: 15 }}>
            {active.seeks}
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Write Amplification</div>
          <div className={`metric-val ${active.rating === 'bad' && query === 'rename_org' ? 'bad' : 'info'}`} style={{ fontSize: 15 }}>
            {active.writeFanout}
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Rule of Thumb</div>
          <div className="metric-val" style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-muted)' }}>
            Model around your <strong>dominant</strong> read/write ratio
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   CHAPTER 4: Interactive LSM-Tree vs B-Tree Storage Engine
   ============================================================================ */
interface KVEntry {
  key: string;
  val: string;
  seq: number;
}

const SAMPLE_KEYS = ['user:10', 'user:18', 'user:25', 'user:31', 'user:42', 'user:57', 'user:63', 'user:79', 'user:88', 'user:94'];

export const Ch04StorageEngineSim: React.FC = () => {
  const [seq, setSeq] = useState(5);
  const [memTable, setMemTable] = useState<KVEntry[]>([
    { key: 'user:42', val: 'v1', seq: 1 },
    { key: 'user:18', val: 'v1', seq: 2 },
  ]);
  const [sstables, setSstables] = useState<KVEntry[][]>([
    [
      { key: 'user:10', val: 'v1', seq: 0 },
      { key: 'user:63', val: 'v1', seq: 0 },
      { key: 'user:88', val: 'v1', seq: 0 },
    ],
  ]);
  const [btreePages, setBtreePages] = useState<KVEntry[][]>([
    [
      { key: 'user:10', val: 'v1', seq: 0 },
      { key: 'user:18', val: 'v1', seq: 2 },
      { key: 'user:42', val: 'v1', seq: 1 },
    ],
    [
      { key: 'user:63', val: 'v1', seq: 0 },
      { key: 'user:88', val: 'v1', seq: 0 },
    ],
  ]);
  const [bloomOn, setBloomOn] = useState(true);
  const [stats, setStats] = useState({ lsmWrites: 5, btreePageRewrites: 5, btreeSplits: 1, lastLsmSeeks: 0, lastBtreeSeeks: 0 });
  const [highlightKey, setHighlightKey] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([
    'Engine initialized. Write keys to see sequential LSM appends vs in-place B-Tree page mutations.',
  ]);

  const addLog = (msg: string) => setLog((prev) => [msg, ...prev].slice(0, 8));

  const resetEngine = () => {
    setSeq(5);
    setMemTable([
      { key: 'user:42', val: 'v1', seq: 1 },
      { key: 'user:18', val: 'v1', seq: 2 },
    ]);
    setSstables([
      [
        { key: 'user:10', val: 'v1', seq: 0 },
        { key: 'user:63', val: 'v1', seq: 0 },
        { key: 'user:88', val: 'v1', seq: 0 },
      ],
    ]);
    setBtreePages([
      [
        { key: 'user:10', val: 'v1', seq: 0 },
        { key: 'user:18', val: 'v1', seq: 2 },
        { key: 'user:42', val: 'v1', seq: 1 },
      ],
      [
        { key: 'user:63', val: 'v1', seq: 0 },
        { key: 'user:88', val: 'v1', seq: 0 },
      ],
    ]);
    setStats({ lsmWrites: 5, btreePageRewrites: 5, btreeSplits: 1, lastLsmSeeks: 0, lastBtreeSeeks: 0 });
    setHighlightKey(null);
    setLog(['Engine reset. Write keys to compare sequential LSM appends vs in-place B-Tree page mutations.']);
  };

  const applyWrite = (key: string, nextSeq: number, curMem: KVEntry[], curSst: KVEntry[][], curPages: KVEntry[][]) => {
    const val = `v${nextSeq}`;

    // LSM: upsert in MemTable; flush to immutable SSTable when MemTable hits 4 entries
    let updatedMem = [...curMem.filter((e) => e.key !== key), { key, val, seq: nextSeq }].sort((a, b) =>
      a.key.localeCompare(b.key),
    );
    let updatedSst = [...curSst];
    let flushed = false;
    if (updatedMem.length >= 4) {
      updatedSst = [updatedMem, ...updatedSst];
      updatedMem = [];
      flushed = true;
    }

    // B-Tree: find target page, mutate in place, split if page > 4 entries
    const pages = curPages.map((p) => [...p]);
    let targetIdx = pages.findIndex((p, idx) => idx === pages.length - 1 || key <= p[p.length - 1].key);
    if (targetIdx < 0) targetIdx = 0;
    const existingIdx = pages[targetIdx].findIndex((e) => e.key === key);
    let splitHappened = false;
    if (existingIdx >= 0) {
      pages[targetIdx][existingIdx] = { key, val, seq: nextSeq };
    } else {
      pages[targetIdx] = [...pages[targetIdx], { key, val, seq: nextSeq }].sort((a, b) => a.key.localeCompare(b.key));
      if (pages[targetIdx].length > 4) {
        const mid = Math.ceil(pages[targetIdx].length / 2);
        const left = pages[targetIdx].slice(0, mid);
        const right = pages[targetIdx].slice(mid);
        pages.splice(targetIdx, 1, left, right);
        splitHappened = true;
      }
    }

    return { updatedMem, updatedSst, pages, flushed, splitHappened, val };
  };

  const handleWrite = (specificKey?: string) => {
    const key = specificKey ?? SAMPLE_KEYS[Math.floor(Math.random() * SAMPLE_KEYS.length)];
    const nextSeq = seq + 1;
    const res = applyWrite(key, nextSeq, memTable, sstables, btreePages);
    setHighlightKey(key);
    setSeq(nextSeq);
    setMemTable(res.updatedMem);
    setSstables(res.updatedSst);
    setBtreePages(res.pages);
    setStats((s) => ({
      ...s,
      lsmWrites: s.lsmWrites + 1,
      btreePageRewrites: s.btreePageRewrites + (res.splitHappened ? 3 : 1),
      btreeSplits: s.btreeSplits + (res.splitHappened ? 1 : 0),
    }));
    addLog(
      `PUT ${key}=${res.val} | LSM: sequential WAL+MemTable${res.flushed ? ' → FLUSHED SSTable!' : ''} | B-Tree: in-place 4KB page rewrite${res.splitHappened ? ' + PAGE SPLIT!' : ''}`,
    );
  };

  const handleBurst = () => {
    let curSeq = seq;
    let curMem = memTable;
    let curSst = sstables;
    let curPages = btreePages;
    let rewrites = 0;
    let splits = 0;
    let lastKey = 'user:42';
    for (let i = 0; i < 6; i++) {
      curSeq += 1;
      const k = SAMPLE_KEYS[Math.floor(Math.random() * SAMPLE_KEYS.length)];
      lastKey = k;
      const r = applyWrite(k, curSeq, curMem, curSst, curPages);
      curMem = r.updatedMem;
      curSst = r.updatedSst;
      curPages = r.pages;
      rewrites += r.splitHappened ? 3 : 1;
      splits += r.splitHappened ? 1 : 0;
    }
    setHighlightKey(lastKey);
    setSeq(curSeq);
    setMemTable(curMem);
    setSstables(curSst);
    setBtreePages(curPages);
    setStats((s) => ({
      ...s,
      lsmWrites: s.lsmWrites + 6,
      btreePageRewrites: s.btreePageRewrites + rewrites,
      btreeSplits: s.btreeSplits + splits,
    }));
    addLog(`BURST 6 writes | LSM now has ${curSst.length} immutable SSTable(s) | B-Tree rewrote ${rewrites} pages (${splits} splits).`);
  };

  const handleCompact = () => {
    if (sstables.length <= 1) {
      addLog('Compaction skipped: need ≥2 SSTables to merge & deduplicate.');
      return;
    }
    const merged = new Map<string, KVEntry>();
    // Older SSTables first, newer overwrite older
    for (let i = sstables.length - 1; i >= 0; i--) {
      for (const e of sstables[i]) merged.set(e.key, e);
    }
    const compacted = Array.from(merged.values()).sort((a, b) => a.key.localeCompare(b.key));
    const dropped = sstables.reduce((acc, s) => acc + s.length, 0) - compacted.length;
    setSstables([compacted]);
    addLog(`COMPACTION complete: merged ${sstables.length} SSTables → 1 sorted L1 SSTable (reclaimed ${dropped} overwritten versions).`);
  };

  const handleLookup = (key: string) => {
    setHighlightKey(key);
    let lsmSeeks = 0;
    let foundLsm: string | null = null;
    const inMem = memTable.find((e) => e.key === key);
    if (inMem) {
      foundLsm = inMem.val;
    } else {
      for (const sst of sstables) {
        const match = sst.find((e) => e.key === key);
        if (bloomOn && !match) {
          // Bloom filter skips disk seek!
          continue;
        }
        lsmSeeks += 1;
        if (match) {
          foundLsm = match.val;
          break;
        }
      }
    }
    const btreeSeeks = Math.max(1, Math.ceil(Math.log2(btreePages.length + 1)));
    setStats((s) => ({ ...s, lastLsmSeeks: lsmSeeks, lastBtreeSeeks: btreeSeeks }));
    addLog(
      `GET ${key} → ${foundLsm ?? 'NOT FOUND'} | LSM disk seeks: ${lsmSeeks} (${bloomOn ? 'Bloom ON' : 'Bloom OFF'}) | B-Tree tree depth seeks: ${btreeSeeks}`,
    );
  };

  return (
    <div>
      <div className="sim-controls">
        <button className="btn btn-primary btn-sm" onClick={() => handleWrite()}>
          + Random Write
        </button>
        <button className="btn btn-sm" onClick={() => handleWrite('user:42')}>
          Update user:42
        </button>
        <button className="btn btn-amber btn-sm" onClick={handleBurst}>
          Burst 6 Writes
        </button>
        <button className="btn btn-emerald btn-sm" onClick={handleCompact}>
          Run Compaction
        </button>
        <button className="btn btn-sm" onClick={() => handleLookup('user:42')}>
          GET user:42
        </button>
        <button className="btn btn-coral btn-sm" onClick={() => handleLookup('ghost:999')}>
          GET ghost:999 (Miss)
        </button>
        <div className="seg-group">
          <button className={`seg-btn ${bloomOn ? 'active' : ''}`} onClick={() => setBloomOn(true)}>
            Bloom ON
          </button>
          <button className={`seg-btn ${!bloomOn ? 'active' : ''}`} onClick={() => setBloomOn(false)}>
            Bloom OFF
          </button>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={resetEngine}>
          Reset
        </button>
      </div>

      <div className="sim-stage">
        <div className="split-2">
          {/* LSM-Tree */}
          <div className="engine-pane">
            <h4>
              LSM-Tree (RocksDB / Cassandra)
              <span className="badge badge-accent">Sequential Writes</span>
            </h4>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
              RAM MemTable ({memTable.length}/4 before flush):
            </div>
            <div style={{ minHeight: 30, marginBottom: 10 }}>
              {memTable.length === 0 ? (
                <span className="muted" style={{ fontSize: 12 }}>
                  (empty — just flushed)
                </span>
              ) : (
                memTable.map((e) => (
                  <span key={e.key} className={`kv-chip ${highlightKey === e.key ? 'highlight' : 'fresh'}`}>
                    {e.key}={e.val}
                  </span>
                ))
              )}
            </div>

            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
              Disk Immutable SSTables ({sstables.length} files, newest → oldest):
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              {sstables.map((sst, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '6px 8px',
                    borderRadius: 6,
                    background: 'var(--bg-canvas)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div style={{ fontSize: 10.5, color: 'var(--text-dim)', marginBottom: 3 }}>
                    SSTable #{sstables.length - idx} {bloomOn ? '• [Bloom Filter ✓]' : '• [No Bloom]'}
                  </div>
                  {sst.map((e) => (
                    <span key={`${idx}-${e.key}`} className={`kv-chip ${highlightKey === e.key ? 'highlight' : ''}`}>
                      {e.key}={e.val}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>

          {/* B-Tree */}
          <div className="engine-pane">
            <h4>
              B-Tree (PostgreSQL / InnoDB)
              <span className="badge badge-violet">In-Place Pages</span>
            </h4>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 6 }}>
              Fixed-Size Disk Pages ({btreePages.length} leaf pages, max 4 keys/page):
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {btreePages.map((page, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 6,
                    background: 'var(--bg-canvas)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div style={{ fontSize: 10.5, color: 'var(--text-dim)', marginBottom: 4 }}>
                    4KB Page #{idx + 1} (range {page[0]?.key} .. {page[page.length - 1]?.key})
                  </div>
                  {page.map((e) => (
                    <span key={e.key} className={`kv-chip ${highlightKey === e.key ? 'highlight' : ''}`}>
                      {e.key}={e.val}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="metrics-row">
        <div className="metric-box">
          <div className="metric-label">LSM Appends</div>
          <div className="metric-val good">{stats.lsmWrites} seq</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">B-Tree Rewrites</div>
          <div className="metric-val warn">
            {stats.btreePageRewrites} ({stats.btreeSplits} splits)
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Last Read: LSM</div>
          <div className={`metric-val ${stats.lastLsmSeeks > 2 ? 'bad' : 'good'}`}>{stats.lastLsmSeeks} disk</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Last Read: B-Tree</div>
          <div className="metric-val info">{stats.lastBtreeSeeks} tree</div>
        </div>
      </div>

      <div className="sim-log">
        {log.map((l, i) => (
          <div key={i} className="sim-log-line">
            {l}
          </div>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
   CHAPTER 5: Rolling Upgrade & Schema Evolution Lab
   ============================================================================ */
type FormatType = 'json' | 'protobuf' | 'avro';
type MutationType = 'add_optional' | 'add_required' | 'rename_field' | 'reuse_tag';

export const Ch05EncodingSim: React.FC = () => {
  const [format, setFormat] = useState<FormatType>('protobuf');
  const [mutation, setMutation] = useState<MutationType>('add_optional');
  const [preserveUnknown, setPreserveUnknown] = useState(true);

  const jsonBytes = 84;
  const protoBytes = 29;
  const avroBytes = 24;
  const currentBytes = format === 'json' ? jsonBytes : format === 'protobuf' ? protoBytes : avroBytes;

  const evalResult = useMemo(() => {
    if (mutation === 'add_optional') {
      return {
        backward: true,
        forward: true,
        rmwSafe: preserveUnknown,
        wire:
          format === 'protobuf'
            ? '08 2a  12 05 "Alice"  22 03 "pro"  // tag 4 = tier (optional)'
            : format === 'avro'
            ? '2a 0a "Alice" 06 "pro"  // writer_schema_id=2 (registry resolves default)'
            : '{"id":42,"name":"Alice","plan":"pro","tier":"gold"}',
        verdict: preserveUnknown
          ? 'SAFE rolling deploy! v2 reads v1 rows (defaults tier=null), v1 ignores tag 4 and preserves unknown fields on write-back.'
          : 'SUBTLE DATA-LOSS BUG! v1 can read v2 payloads, BUT when v1 does a Read-Modify-Write without preserving unknown fields, it silently strips `tier` from the DB!',
        severity: preserveUnknown ? 'good' : 'warn',
      };
    }
    if (mutation === 'add_required') {
      return {
        backward: false,
        forward: true,
        rmwSafe: false,
        wire:
          format === 'protobuf'
            ? 'ERROR: v2 expects required tag 5 (region) — missing in v1 messages!'
            : '{"id":42,"name":"Alice"}  // missing required "region" -> v2 throws 400/crash',
        verdict:
          'BACKWARD COMPATIBILITY BROKEN! v2 crashes reading older v1 rows or in-flight Kafka messages that lack the new required field.',
        severity: 'bad',
      };
    }
    if (mutation === 'rename_field') {
      const ok = format === 'protobuf';
      return {
        backward: ok,
        forward: ok,
        rmwSafe: ok,
        wire:
          format === 'protobuf'
            ? '08 2a  12 05 "Alice"  // Wire only carries tag #2, never the field name!'
            : format === 'avro'
            ? 'Alias needed in Avro schema (aliases: ["name"]) to map old writer -> new reader.'
            : '{"id":42,"full_name":"Alice"}  // v1 expects "name" -> reads undefined!',
        verdict:
          format === 'protobuf'
            ? 'SAFE in Protobuf! Field names never go over the wire—only field tag #2 does—so renaming `name` → `full_name` keeps full compatibility.'
            : 'BREAKS in JSON (and Avro without explicit aliases)! v1 looks for `"name"` and reads null/undefined.',
        severity: ok ? 'good' : 'bad',
      };
    }
    return {
      backward: false,
      forward: false,
      rmwSafe: false,
      wire:
        format === 'protobuf'
          ? '18 63  // Tag #3 used to be string "email", now v2 decodes bytes as int64 -> CORRUPTION!'
          : format === 'avro'
          ? 'Schema Registry REJECTS v2: incompatible type change (string -> int) on field "email"!'
          : '{"id":42,"email":99123}  // v1 expects string "email", crashes calling .toLowerCase()!',
      verdict:
        format === 'protobuf'
          ? 'CATASTROPHIC CORRUPTION! Never reuse a deleted Protobuf field tag—historical data in DB/Kafka still holds the old type under tag #3.'
          : format === 'avro'
          ? 'INCOMPATIBLE SCHEMA! Changing a field type incompatibly breaks Avro schema resolution (caught at CI/deploy if you enforce Schema Registry compatibility checks).'
          : 'RUNTIME CRASH! Changing a field’s type in JSON breaks existing v1 clients and stored documents that still carry the old string type.',
      severity: 'bad',
    };
  }, [format, mutation, preserveUnknown]);

  return (
    <div>
      <div className="sim-controls">
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Wire Format</label>
          <div className="seg-group">
            {(['json', 'protobuf', 'avro'] as FormatType[]).map((f) => (
              <button key={f} className={`seg-btn ${format === f ? 'active' : ''}`} onClick={() => setFormat(f)}>
                {f.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Schema Change in v2</label>
          <select value={mutation} onChange={(e) => setMutation(e.target.value as MutationType)}>
            <option value="add_optional">Add optional field "tier" (tag 4)</option>
            <option value="add_required">Add REQUIRED field "region" (tag 5)</option>
            <option value="rename_field">Rename "name" → "full_name" (keep tag 2)</option>
            <option value="reuse_tag">Reuse tag #3 / change field type</option>
          </select>
        </div>
        {mutation === 'add_optional' && (
          <div className="control-group" style={{ minWidth: 'auto' }}>
            <label>v1 Unknown Fields on R-M-W</label>
            <div className="seg-group">
              <button className={`seg-btn ${preserveUnknown ? 'active' : ''}`} onClick={() => setPreserveUnknown(true)}>
                Preserved
              </button>
              <button className={`seg-btn ${!preserveUnknown ? 'active' : ''}`} onClick={() => setPreserveUnknown(false)}>
                Dropped (Bug!)
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="sim-stage">
        <div className="split-2" style={{ marginBottom: 12 }}>
          <div className={`node-card ${evalResult.forward ? 'healthy' : 'down'}`}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>Old Server Fleet (v1)</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
              Reads v2 data (Forward):{' '}
              <strong style={{ color: evalResult.forward ? 'var(--emerald)' : 'var(--coral)' }}>
                {evalResult.forward ? 'PASS' : 'FAIL'}
              </strong>
            </div>
            <div className="muted" style={{ fontSize: 12 }}>
              Write-back safety:{' '}
              <strong style={{ color: evalResult.rmwSafe ? 'var(--emerald)' : 'var(--amber)' }}>
                {evalResult.rmwSafe ? 'SAFE' : 'DATA LOSS'}
              </strong>
            </div>
          </div>

          <div className={`node-card ${evalResult.backward ? 'healthy' : 'down'}`}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>New Server Fleet (v2)</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
              Reads v1 data (Backward):{' '}
              <strong style={{ color: evalResult.backward ? 'var(--emerald)' : 'var(--coral)' }}>
                {evalResult.backward ? 'PASS' : 'FAIL'}
              </strong>
            </div>
            <div className="muted" style={{ fontSize: 12 }}>
              Zero-downtime deploy:{' '}
              <strong style={{ color: evalResult.backward && evalResult.forward ? 'var(--emerald)' : 'var(--coral)' }}>
                {evalResult.backward && evalResult.forward ? 'READY' : 'BLOCKED'}
              </strong>
            </div>
          </div>
        </div>

        <div className="engine-pane">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
            <span className="section-label" style={{ marginBottom: 0 }}>
              Shared DB / Kafka Wire Payload
            </span>
            <span className="mono muted" style={{ fontSize: 12 }}>
              Size: <strong style={{ color: 'var(--text)' }}>{currentBytes} bytes</strong> ({Math.round((1 - currentBytes / jsonBytes) * 100)}% smaller than JSON)
            </span>
          </div>
          <pre className="code-block">{evalResult.wire}</pre>
        </div>
      </div>

      <div className={`sim-callout ${evalResult.severity}`}>
        <InlineCode text={evalResult.verdict} />
      </div>
    </div>
  );
};
