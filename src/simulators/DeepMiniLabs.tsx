import React, { useMemo, useState } from 'react';
import { InlineCode } from '../components/InlineCode';

/* ============================================================================
   MINI-LAB 1 (Ch. 4): Secondary, Covering, Geospatial & Inverted Index Zoo
   ============================================================================ */
type IndexMode = 'heap' | 'covering' | 'geohash' | 'inverted';

const INDEX_MODES: Record<
  IndexMode,
  {
    name: string;
    query: string;
    steps: string[];
    seeks: string;
    ramFootprint: string;
    writeCost: string;
    detail: string;
  }
> = {
  heap: {
    name: 'Non-Clustered Secondary Index + Heap Fetch',
    query: 'SELECT email, plan FROM users WHERE country = \'DE\';',
    steps: ['1. B-Tree idx_country finds 400 matching row pointers (TIDs)', '2. 400 random heap-page lookups to fetch `email` & `plan`', '3. High random I/O if rows are scattered across disk'],
    seeks: '~402 random I/Os',
    ramFootprint: 'Small index',
    writeCost: 'Low',
    detail: 'Standard secondary indexes store only the indexed key + pointer to the heap file. Fetching non-indexed columns requires hopping back to random heap pages.',
  },
  covering: {
    name: 'Covering Index (Index-Only Scan via INCLUDE)',
    query: 'CREATE INDEX idx_cov ON users(country) INCLUDE (email, plan);',
    steps: ['1. B-Tree idx_cov finds contiguous range for country=\'DE\'', '2. `email` & `plan` sit RIGHT INSIDE the leaf pages!', '3. Zero heap fetches (Index-Only Scan ✓)'],
    seeks: '2–3 sequential I/Os',
    ramFootprint: 'Medium (+payload)',
    writeCost: 'Moderate (extra copy)',
    detail: 'Duplicating read-heavy columns into the index leaf (`INCLUDE` in Postgres) turns hundreds of random heap lookups into a single sequential index-only scan.',
  },
  geohash: {
    name: 'Geospatial Index (R-Tree / Geohash / S2 Cells)',
    query: 'SELECT * FROM drivers WHERE lat BETWEEN 52.4 AND 52.6 AND lon BETWEEN 13.3 AND 13.5;',
    steps: ['1. Standard 1D B-Tree on (lat, lon) cannot prune 2D boxes efficiently', '2. Space-filling curve (Geohash/S2) or R-Tree maps 2D cells to 1D prefixes', '3. Scans only 4–9 neighboring grid cells around user!'],
    seeks: '4–9 cell range scans',
    ramFootprint: 'Compact tree',
    writeCost: 'Moderate (cell update)',
    detail: 'Standard B-Trees only sort along 1 dimension. Geospatial queries (Uber/PostGIS) map 2D coordinates onto space-filling curves (Geohash/S2/H3) or R-Trees.',
  },
  inverted: {
    name: 'Full-Text Inverted Index (Lucene / Elasticsearch FST)',
    query: 'MATCH ("distribut*" OR fuzzy("consensys", edit<=1))',
    steps: ['1. Finite State Transducer (FST) maps term prefixes & Levenshtein fuzzy edits in RAM', '2. Posting list returns sorted doc IDs `[12, 88, 405, 912]`', '3. Intersects posting lists + scores via BM25'],
    seeks: '1 FST + posting list',
    ramFootprint: 'RAM FST + postings',
    writeCost: 'Immutable segment',
    detail: 'Lucene stores immutable inverted-index segments (just like LSM SSTables!) where terms map to compressed doc-ID posting lists, enabling fast fuzzy & boolean search.',
  },
};

export const IndexZooMiniLab: React.FC = () => {
  const [mode, setMode] = useState<IndexMode>('covering');
  const cur = INDEX_MODES[mode];

  return (
    <div className="diagram-card">
      <div className="diagram-head">
        <div>
          <div className="diagram-title">Mini-Lab: Secondary, Covering, Geospatial &amp; Inverted Indexes</div>
          <div className="muted" style={{ fontSize: 12.5 }}>
            Compare how four specialized index structures execute queries under the hood.
          </div>
        </div>
      </div>
      <div className="sim-body">
        <div className="sim-controls">
          <div className="seg-group">
            {(
              [
                ['heap', 'Secondary + Heap'],
                ['covering', 'Covering (INCLUDE)'],
                ['geohash', 'Geospatial (R-Tree/S2)'],
                ['inverted', 'Full-Text (Lucene FST)'],
              ] as [IndexMode, string][]
            ).map(([k, lbl]) => (
              <button key={k} type="button" className={`seg-btn ${mode === k ? 'active' : ''}`} onClick={() => setMode(k)}>
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="sim-stage">
          <pre className="code-block" style={{ marginBottom: 12 }}>
            {cur.query}
          </pre>
          <div style={{ display: 'grid', gap: 6 }}>
            {cur.steps.map((st, i) => (
              <div key={i} className="engine-pane" style={{ padding: '8px 12px', fontSize: 13 }}>
                <InlineCode text={st} />
              </div>
            ))}
          </div>
        </div>

        <div className="metrics-row">
          <div className="metric-box">
            <div className="metric-label">Disk I/O Pattern</div>
            <div className={`metric-val ${mode === 'heap' ? 'bad' : 'good'}`} style={{ fontSize: 14.5 }}>
              {cur.seeks}
            </div>
          </div>
          <div className="metric-box">
            <div className="metric-label">Index Footprint</div>
            <div className="metric-val info" style={{ fontSize: 14.5 }}>
              {cur.ramFootprint}
            </div>
          </div>
          <div className="metric-box">
            <div className="metric-label">Write Overhead</div>
            <div className="metric-val warn" style={{ fontSize: 14.5 }}>
              {cur.writeCost}
            </div>
          </div>
        </div>

        <div className="sim-callout">
          <InlineCode text={cur.detail} />
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   MINI-LAB 2 (Ch. 6): Anti-Entropy Merkle Tree Sync Simulator
   ============================================================================ */
function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0').slice(0, 4).toUpperCase();
}

const INITIAL_BLOCKS = ['k0:10', 'k1:20', 'k2:30', 'k3:40', 'k4:50', 'k5:60', 'k6:70', 'k7:80'];

export const MerkleTreeMiniLab: React.FC = () => {
  const [repA] = useState<string[]>(INITIAL_BLOCKS);
  const [repB, setRepB] = useState<string[]>(() => {
    const copy = [...INITIAL_BLOCKS];
    copy[5] = 'k5:99'; // Start with 1 diverged block so user sees the mismatch right away
    return copy;
  });
  const [syncedInfo, setSyncedInfo] = useState<string>(
    'Click any data block on Replica B to corrupt/diverge it, then click "Run Merkle Anti-Entropy Sync" to compare only mismatched branches.',
  );

  const treeA = useMemo(() => {
    const leaves = repA.map(shortHash);
    const l2 = [shortHash(leaves[0] + leaves[1]), shortHash(leaves[2] + leaves[3]), shortHash(leaves[4] + leaves[5]), shortHash(leaves[6] + leaves[7])];
    const l1 = [shortHash(l2[0] + l2[1]), shortHash(l2[2] + l2[3])];
    const root = shortHash(l1[0] + l1[1]);
    return { leaves, l2, l1, root };
  }, [repA]);

  const treeB = useMemo(() => {
    const leaves = repB.map(shortHash);
    const l2 = [shortHash(leaves[0] + leaves[1]), shortHash(leaves[2] + leaves[3]), shortHash(leaves[4] + leaves[5]), shortHash(leaves[6] + leaves[7])];
    const l1 = [shortHash(l2[0] + l2[1]), shortHash(l2[2] + l2[3])];
    const root = shortHash(l1[0] + l1[1]);
    return { leaves, l2, l1, root };
  }, [repB]);

  const divergedIndices = repA.map((v, i) => (v !== repB[i] ? i : -1)).filter((i) => i >= 0);

  // Count how many hash comparisons Merkle descends vs naive full scan (8 blocks)
  const hashesCompared = useMemo(() => {
    let cmp = 1; // Root
    if (treeA.root !== treeB.root) {
      cmp += 2; // L1 left & right
      for (let i = 0; i < 2; i++) {
        if (treeA.l1[i] !== treeB.l1[i]) {
          cmp += 2;
          for (let j = i * 2; j < i * 2 + 2; j++) {
            if (treeA.l2[j] !== treeB.l2[j]) cmp += 2;
          }
        }
      }
    }
    return cmp;
  }, [treeA, treeB]);

  const mutateBlock = (idx: number) => {
    setRepB((prev) =>
      prev.map((v, i) => (i === idx ? (v === repA[i] ? `k${i}:${Math.floor(10 + Math.random() * 89)}` : repA[i]) : v)),
    );
  };

  const runSync = () => {
    if (divergedIndices.length === 0) {
      setSyncedInfo('Root hashes already match (`' + treeA.root + '` == `' + treeB.root + '`)! Anti-entropy finished in 1 RPC with 0 bytes of data transferred.');
      return;
    }
    const list = divergedIndices.map((i) => `Block #${i}`).join(', ');
    setRepB([...repA]);
    setSyncedInfo(
      `Merkle sync descended ONLY mismatched subtrees (${hashesCompared} tiny hashes compared) and transferred ONLY ${divergedIndices.length} of 8 blocks (${list}) instead of scanning the entire dataset!`,
    );
  };

  return (
    <div className="diagram-card">
      <div className="diagram-head">
        <div>
          <div className="diagram-title">Mini-Lab: Anti-Entropy Merkle Tree Sync (Cassandra / DynamoDB)</div>
          <div className="muted" style={{ fontSize: 12.5 }}>
            Click blocks on Replica B to inject silent drift; watch hash mismatches bubble up to the root in O(log N).
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={runSync}>
          Run Merkle Anti-Entropy Sync
        </button>
      </div>
      <div className="sim-body">
        <div className="sim-stage">
          <div className="split-2">
            {/* Replica A */}
            <div className="engine-pane">
              <h4>
                Replica A (Reference)
                <span className="badge badge-emerald">Root: {treeA.root}</span>
              </h4>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 6 }}>
                {treeA.l1.map((h, i) => (
                  <span key={i} className={`kv-chip ${h !== treeB.l1[i] ? 'danger' : 'fresh'}`}>
                    L1[{i}]: {h}
                  </span>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
                {treeA.l2.map((h, i) => (
                  <span key={i} className={`kv-chip ${h !== treeB.l2[i] ? 'danger' : ''}`}>
                    {h}
                  </span>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                {repA.map((val, i) => (
                  <div key={i} className="kv-chip" style={{ justifyContent: 'center', margin: 0 }}>
                    {val}
                  </div>
                ))}
              </div>
            </div>

            {/* Replica B (clickable to corrupt) */}
            <div className="engine-pane">
              <h4>
                Replica B (click to drift)
                <span className={`badge ${treeA.root === treeB.root ? 'badge-emerald' : 'badge-coral'}`}>
                  Root: {treeB.root}
                </span>
              </h4>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 6 }}>
                {treeB.l1.map((h, i) => (
                  <span key={i} className={`kv-chip ${h !== treeA.l1[i] ? 'danger' : 'fresh'}`}>
                    L1[{i}]: {h}
                  </span>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
                {treeB.l2.map((h, i) => (
                  <span key={i} className={`kv-chip ${h !== treeA.l2[i] ? 'danger' : ''}`}>
                    {h}
                  </span>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                {repB.map((val, i) => {
                  const bad = val !== repA[i];
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => mutateBlock(i)}
                      className={`kv-chip ${bad ? 'danger' : ''}`}
                      style={{ justifyContent: 'center', margin: 0, cursor: 'pointer' }}
                      title="Click to toggle divergence on this block"
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="metrics-row">
          <div className="metric-box">
            <div className="metric-label">Root Match</div>
            <div className={`metric-val ${divergedIndices.length === 0 ? 'good' : 'bad'}`}>
              {divergedIndices.length === 0 ? 'IDENTICAL' : 'DIVERGED'}
            </div>
          </div>
          <div className="metric-box">
            <div className="metric-label">Diverged Blocks</div>
            <div className={`metric-val ${divergedIndices.length === 0 ? 'good' : 'warn'}`}>
              {divergedIndices.length} / 8
            </div>
          </div>
          <div className="metric-box">
            <div className="metric-label">Blocks Needed to Ship</div>
            <div className="metric-val info">{divergedIndices.length} (vs 8 naive)</div>
          </div>
        </div>

        <div className={`sim-callout ${divergedIndices.length === 0 ? 'good' : 'warn'}`}>
          <InlineCode text={syncedInfo} />
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   MINI-LAB 3 (Ch. 7): Sharded Request Routing (Smart Client vs Proxy vs Gossip)
   ============================================================================ */
type RouteArch = 'gossip' | 'routing_tier' | 'smart_client';

const ROUTE_INFO: Record<
  RouteArch,
  {
    hops: string;
    extraInfra: string;
    examples: string;
    path: string[];
    summary: string;
  }
> = {
  gossip: {
    hops: '1–2 hops (any node)',
    extraInfra: 'None (Gossip Mesh)',
    examples: 'Cassandra, ScyllaDB',
    path: ['Client → Random Node #2', 'Node #2 checks Gossip Ring', 'Forwards to Owner Shard #4 → Reply'],
    summary:
      'Client connects to ANY node; nodes exchange shard ownership over a decentralized gossip protocol and forward requests internally—zero external coordination service needed!',
  },
  routing_tier: {
    hops: '2 hops (via Proxy)',
    extraInfra: 'ZK / etcd + Proxy',
    examples: 'Mongos, Vitess, Envoy',
    path: ['Client → Routing Proxy', 'Proxy reads Shard Map (watched from ZooKeeper/etcd)', 'Routes straight to Owner Shard #4'],
    summary:
      'A dedicated partition-aware routing tier subscribes to ZooKeeper/etcd metadata updates. Clients stay dead-simple and language-agnostic, paying 1 tiny same-AZ proxy hop (~0.3ms).',
  },
  smart_client: {
    hops: '1 direct hop (Fastest)',
    extraInfra: 'ZK / Kafka + Smart SDK',
    examples: 'Kafka, HBase, Redis',
    path: ['Smart Client SDK caches Partition Map', 'Connects DIRECTLY to Owner Shard #4', 'On MOVED/stale error → refreshes map!'],
    summary:
      'The client driver itself fetches partition ownership and opens direct TCP connections to the right shard—eliminating proxy hops at the cost of complex client SDKs in every language.',
  },
};

export const RequestRoutingMiniLab: React.FC = () => {
  const [arch, setArch] = useState<RouteArch>('routing_tier');
  const cur = ROUTE_INFO[arch];

  return (
    <div className="diagram-card">
      <div className="diagram-head">
        <div>
          <div className="diagram-title">Mini-Lab: Sharded Request Routing Patterns</div>
          <div className="muted" style={{ fontSize: 12.5 }}>
            How does a client know which machine owns <code>user:42</code> right after a shard moves?
          </div>
        </div>
      </div>
      <div className="sim-body">
        <div className="sim-controls">
          <div className="seg-group">
            <button type="button" className={`seg-btn ${arch === 'gossip' ? 'active' : ''}`} onClick={() => setArch('gossip')}>
              1. Gossip Mesh (Any Node)
            </button>
            <button type="button" className={`seg-btn ${arch === 'routing_tier' ? 'active' : ''}`} onClick={() => setArch('routing_tier')}>
              2. Routing Tier + ZK/etcd
            </button>
            <button type="button" className={`seg-btn ${arch === 'smart_client' ? 'active' : ''}`} onClick={() => setArch('smart_client')}>
              3. Partition-Aware Smart Client
            </button>
          </div>
        </div>

        <div className="sim-stage">
          <div className="split-3">
            {cur.path.map((step, i) => (
              <div key={i} className={`node-card ${i === 2 ? 'leader' : 'healthy'}`}>
                <div className="section-label">Hop {i + 1}</div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{step}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="metrics-row">
          <div className="metric-box">
            <div className="metric-label">Network Hops</div>
            <div className="metric-val info" style={{ fontSize: 14.5 }}>
              {cur.hops}
            </div>
          </div>
          <div className="metric-box">
            <div className="metric-label">Coordination Infra</div>
            <div className="metric-val" style={{ fontSize: 14 }}>
              {cur.extraInfra}
            </div>
          </div>
          <div className="metric-box">
            <div className="metric-label">Used By</div>
            <div className="metric-val good" style={{ fontSize: 14 }}>
              {cur.examples}
            </div>
          </div>
        </div>

        <div className="sim-callout">{cur.summary}</div>
      </div>
    </div>
  );
};

/* ============================================================================
   MINI-LAB 4 (Ch. 8): Phantoms, Index-Range Gap Locks & Postgres SSI SIREAD
   ============================================================================ */
type LockMech = 'row_lock' | 'gap_lock' | 'ssi_siread';

export const GapLocksMiniLab: React.FC = () => {
  const [mech, setMech] = useState<LockMech>('gap_lock');

  const cfg: Record<LockMech, { verdict: 'good' | 'bad'; txA: string; txB: string; lockState: string; explanation: string }> = {
    row_lock: {
      verdict: 'bad',
      txA: 'SELECT * FROM bookings WHERE room=7 AND slot=14:00 FOR UPDATE → 0 rows found (0 locks held!)',
      txB: 'SELECT ... → 0 rows → INSERT (room=7, 14:00) → COMMIT ✓  |  Tx A also INSERTS → DOUBLE BOOKED! ✗',
      lockState: 'Row Locks: NONE (cannot lock rows that do not exist yet!)',
      explanation:
        'Plain row-level locks fail against Phantoms! Because zero rows matched the `SELECT`, nothing was locked, so both concurrent transactions inserted overlapping bookings.',
    },
    gap_lock: {
      verdict: 'good',
      txA: 'SELECT ... WHERE room=7 AND slot=14:00 FOR UPDATE → Acquires InnoDB Gap Lock on index range (room=7, 13:00..15:00)',
      txB: 'INSERT (room=7, 14:00) → BLOCKED waiting on Gap Lock until Tx A commits! Then sees conflict ✓',
      lockState: 'Index-Range Gap Lock: LOCKED (room=7, 13:00..15:00) [Pessimistic]',
      explanation:
        'MySQL InnoDB attaches an Index-Range (Gap) Lock to the B-Tree index gap covering `room=7`. No concurrent insert can sneak into that range until Tx A finishes—at the cost of broader lock contention.',
    },
    ssi_siread: {
      verdict: 'good',
      txA: 'SELECT ... (SERIALIZABLE) → Records non-blocking SIREAD predicate tag on index page for room=7',
      txB: 'INSERT (room=7, 14:00) → Succeeds without blocking, commits first! When Tx A tries to COMMIT → ABORTED (SQLSTATE 40001) ✓',
      lockState: 'Postgres SSI SIREAD Tag: Optimistic Conflict Tracking (Zero reader blocking!)',
      explanation:
        'PostgreSQL SSI never blocks concurrent readers/writers. Instead, it attaches lightweight `SIREAD` tracking tags to scanned index pages; when Tx A commits after Tx B invalidated its read predicate, Postgres aborts Tx A so your app retries cleanly.',
    },
  };

  const c = cfg[mech];

  return (
    <div className="diagram-card">
      <div className="diagram-head">
        <div>
          <div className="diagram-title">Mini-Lab: Defeating Phantoms — Row Locks vs. Gap Locks vs. SSI SIREAD</div>
          <div className="muted" style={{ fontSize: 12.5 }}>
            Two users simultaneously try to book empty Conference Room #7 at 14:00.
          </div>
        </div>
      </div>
      <div className="sim-body">
        <div className="sim-controls">
          <div className="seg-group">
            <button type="button" className={`seg-btn ${mech === 'row_lock' ? 'active' : ''}`} onClick={() => setMech('row_lock')}>
              Row Locks Only (Fails!)
            </button>
            <button type="button" className={`seg-btn ${mech === 'gap_lock' ? 'active' : ''}`} onClick={() => setMech('gap_lock')}>
              InnoDB Gap Lock (2PL)
            </button>
            <button type="button" className={`seg-btn ${mech === 'ssi_siread' ? 'active' : ''}`} onClick={() => setMech('ssi_siread')}>
              Postgres SSI (SIREAD)
            </button>
          </div>
        </div>

        <div className="sim-stage">
          <div className="engine-pane" style={{ marginBottom: 10 }}>
            <div className="section-label">Engine Lock / Tracking State</div>
            <div className="mono" style={{ fontSize: 12.5, color: c.verdict === 'bad' ? 'var(--coral)' : 'var(--emerald)' }}>
              {c.lockState}
            </div>
          </div>
          <div className="split-2">
            <div className="node-card healthy">
              <div className="section-label">Transaction A</div>
              <div className="mono" style={{ fontSize: 12 }}>{c.txA}</div>
            </div>
            <div className={`node-card ${c.verdict === 'bad' ? 'down' : 'leader'}`}>
              <div className="section-label">Transaction B</div>
              <div className="mono" style={{ fontSize: 12 }}>{c.txB}</div>
            </div>
          </div>
        </div>

        <div className={`sim-callout ${c.verdict}`}>
          <InlineCode text={c.explanation} />
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   MINI-LAB 5 (Ch. 10): Lamport Timestamps & Vector Clocks Causality Lab
   ============================================================================ */
interface ClockEvent {
  id: string;
  node: 'A' | 'B' | 'C';
  lamport: number;
  vector: [number, number, number];
  desc: string;
}

function compareVectors(v1: [number, number, number], v2: [number, number, number]): 'before' | 'after' | 'concurrent' | 'equal' {
  let less = false;
  let greater = false;
  for (let i = 0; i < 3; i++) {
    if (v1[i] < v2[i]) less = true;
    if (v1[i] > v2[i]) greater = true;
  }
  if (less && !greater) return 'before';
  if (greater && !less) return 'after';
  if (!less && !greater) return 'equal';
  return 'concurrent';
}

export const VectorClocksMiniLab: React.FC = () => {
  const [nextEvtId, setNextEvtId] = useState(3);
  const [lamports, setLamports] = useState<[number, number, number]>([1, 1, 0]);
  const [vectors, setVectors] = useState<[[number, number, number], [number, number, number], [number, number, number]]>([
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 0],
  ]);
  const [history, setHistory] = useState<ClockEvent[]>([
    { id: 'e1', node: 'A', lamport: 1, vector: [1, 0, 0], desc: 'A local write' },
    { id: 'e2', node: 'B', lamport: 1, vector: [0, 1, 0], desc: 'B local write (independent!)' },
  ]);

  const idxOf = (n: 'A' | 'B' | 'C') => (n === 'A' ? 0 : n === 'B' ? 1 : 2);

  const localEvent = (node: 'A' | 'B' | 'C') => {
    const i = idxOf(node);
    const idNum = nextEvtId;
    setNextEvtId((n) => n + 1);
    const nextL: [number, number, number] = [...lamports];
    nextL[i] += 1;
    const nextV = vectors.map((v) => [...v]) as [[number, number, number], [number, number, number], [number, number, number]];
    nextV[i][i] += 1;
    setLamports(nextL);
    setVectors(nextV);
    setHistory((h) =>
      [...h, { id: `e${idNum}`, node, lamport: nextL[i], vector: [...nextV[i]] as [number, number, number], desc: `${node} local write` }].slice(-6),
    );
  };

  const sendMessage = (from: 'A' | 'B' | 'C', to: 'A' | 'B' | 'C') => {
    const fi = idxOf(from);
    const ti = idxOf(to);
    const idNum = nextEvtId;
    setNextEvtId((n) => n + 1);
    const nextL: [number, number, number] = [...lamports];
    nextL[ti] = Math.max(nextL[ti], nextL[fi]) + 1;

    const nextV = vectors.map((v) => [...v]) as [[number, number, number], [number, number, number], [number, number, number]];
    for (let k = 0; k < 3; k++) nextV[ti][k] = Math.max(nextV[ti][k], nextV[fi][k]);
    nextV[ti][ti] += 1;

    setLamports(nextL);
    setVectors(nextV);
    setHistory((h) =>
      [...h, { id: `e${idNum}`, node: to, lamport: nextL[ti], vector: [...nextV[ti]] as [number, number, number], desc: `${from} → ${to} msg` }].slice(-6),
    );
  };

  const reset = () => {
    setNextEvtId(3);
    setLamports([1, 1, 0]);
    setVectors([[1, 0, 0], [0, 1, 0], [0, 0, 0]]);
    setHistory([
      { id: 'e1', node: 'A', lamport: 1, vector: [1, 0, 0], desc: 'A local write' },
      { id: 'e2', node: 'B', lamport: 1, vector: [0, 1, 0], desc: 'B local write (independent!)' },
    ]);
  };

  const lastTwo = history.slice(-2);
  const rel = lastTwo.length === 2 ? compareVectors(lastTwo[0].vector, lastTwo[1].vector) : null;

  return (
    <div className="diagram-card">
      <div className="diagram-head">
        <div>
          <div className="diagram-title">Mini-Lab: Lamport Timestamps vs. Vector Clocks</div>
          <div className="muted" style={{ fontSize: 12.5 }}>
            Emit local writes and send messages to see why Vector Clocks detect true concurrency while Lamport clocks cannot.
          </div>
        </div>
      </div>
      <div className="sim-body">
        <div className="sim-controls">
          <button type="button" className="btn btn-sm" onClick={() => localEvent('A')}>+ Event on A</button>
          <button type="button" className="btn btn-sm" onClick={() => localEvent('B')}>+ Event on B</button>
          <button type="button" className="btn btn-sm" onClick={() => localEvent('C')}>+ Event on C</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => sendMessage('A', 'B')}>Send A → B</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => sendMessage('B', 'C')}>Send B → C</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>Reset</button>
        </div>

        <div className="sim-stage">
          <div className="split-3" style={{ marginBottom: 12 }}>
            {(['A', 'B', 'C'] as const).map((n, i) => (
              <div key={n} className="node-card healthy">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>Node {n}</strong>
                  <span className="badge badge-accent">L = ({lamports[i]}, {n})</span>
                </div>
                <div className="mono muted" style={{ fontSize: 12, marginTop: 6 }}>
                  Vector: [{vectors[i].join(', ')}]
                </div>
              </div>
            ))}
          </div>

          <div className="engine-pane">
            <div className="section-label">Recent Event Log</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              {history.map((e) => (
                <span key={e.id} className="kv-chip">
                  {e.id} ({e.desc}) · L={e.lamport} · V=[{e.vector.join(',')}]
                </span>
              ))}
            </div>
          </div>
        </div>

        {lastTwo.length === 2 && (
          <div className={`sim-callout ${rel === 'concurrent' ? 'warn' : 'good'}`}>
            Comparing last two events (<strong>{lastTwo[0].id}</strong> <code>[{lastTwo[0].vector.join(',')}]</code> vs.{' '}
            <strong>{lastTwo[1].id}</strong> <code>[{lastTwo[1].vector.join(',')}]</code>):{' '}
            {rel === 'concurrent'
              ? `CONCURRENT CONFLICT (${lastTwo[0].id} || ${lastTwo[1].id})! Neither vector dominates the other—Vector Clocks prove neither node knew about the other’s write, whereas Lamport timestamps alone would falsely force an arbitrary order!`
              : `CAUSALLY ORDERED (${lastTwo[0].id} → ${lastTwo[1].id})! Because a message carried Node ${lastTwo[0].node}’s clock into Node ${lastTwo[1].node}, every entry in V(${lastTwo[0].id}) ≤ V(${lastTwo[1].id}).`}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   MINI-LAB 6 (Ch. 12): Flink Checkpoint Barriers & 4 Stream Window Types
   ============================================================================ */
type WinType = 'tumbling' | 'hopping' | 'sliding' | 'session';

export const FlinkCheckpointsMiniLab: React.FC = () => {
  const [tab, setTab] = useState<'checkpoint' | 'windows'>('checkpoint');
  const [cpStep, setCpStep] = useState(0);
  const [winType, setWinType] = useState<WinType>('tumbling');

  const cpStages = [
    {
      title: '1. Normal Stream Processing',
      state: 'Operator RAM State: sum = $120 | Last Checkpoint in S3: none',
      msg: 'Events flow from Kafka P0 & P1 into stateful Flink operator. Click "Inject Checkpoint Barrier #1" to start an asynchronous snapshot.',
    },
    {
      title: '2. Barrier #1 Arrives on Input P0 (Alignment)',
      state: 'P0 paused at Barrier #1 • Waiting for P1’s Barrier #1 to align...',
      msg: 'Flink buffers any post-barrier P0 records while draining pre-barrier P1 records so the snapshot reflects an exact consistent cut across all partitions!',
    },
    {
      title: '3. Consistent Snapshot Flushed to S3!',
      state: 'S3 Checkpoint #1 SAVED ✓ (sum = $180, P0 offset=42, P1 offset=39)',
      msg: 'Operator asynchronously snapshots RocksDB state + Kafka offsets to S3 without stopping stream ingestion. Click "Simulate Worker Crash" next!',
    },
    {
      title: '4. Worker Crashed → Recovered Cleanly from Checkpoint #1!',
      state: 'Restored sum = $180 from S3 + Rewound Kafka to (P0:42, P1:39) ✓',
      msg: 'Zero lost state and zero double-counted aggregates! Every event after offset (42, 39) replays cleanly from Kafka onto the exact saved RocksDB snapshot.',
    },
  ];

  const winMeta: Record<WinType, { desc: string; buckets: string[] }> = {
    tumbling: {
      desc: 'Fixed-size, non-overlapping windows (e.g., every 5 min). Every event belongs to exactly ONE window.',
      buckets: ['[10:00 – 10:05) → 3 events', '[10:05 – 10:10) → 4 events', '[10:10 – 10:15) → 2 events'],
    },
    hopping: {
      desc: 'Fixed-size windows that overlap on a fixed hop interval (e.g., 5-min window hopping every 1 min) for smooth rolling averages.',
      buckets: ['[10:00 – 10:05)', '[10:01 – 10:06)', '[10:02 – 10:07) (events counted in overlapping windows)'],
    },
    sliding: {
      desc: 'Continuous window emitted whenever an event enters or leaves a trailing duration (e.g., "last 5 minutes as of every click").',
      buckets: ['On click @ 10:03:12 → counts [09:58:12..10:03:12]', 'On click @ 10:03:45 → counts [09:58:45..10:03:45]'],
    },
    session: {
      desc: 'Dynamic gap-based windows grouping a user’s activity until they go idle for N minutes (e.g., 30-min inactivity gap).',
      buckets: ['User A Session #1: 10:01 – 10:14 (active)', '--- 35 min idle gap ---', 'User A Session #2: 10:49 – 10:53'],
    },
  };

  return (
    <div className="diagram-card">
      <div className="diagram-head">
        <div>
          <div className="diagram-title">Mini-Lab: Flink Checkpoint Barriers &amp; The 4 Stream Window Types</div>
          <div className="muted" style={{ fontSize: 12.5 }}>
            Step through Chandy-Lamport snapshot recovery or compare Tumbling, Hopping, Sliding, and Session windows.
          </div>
        </div>
      </div>
      <div className="sim-body">
        <div className="sim-controls">
          <div className="seg-group">
            <button type="button" className={`seg-btn ${tab === 'checkpoint' ? 'active' : ''}`} onClick={() => setTab('checkpoint')}>
              Chandy-Lamport Checkpoints
            </button>
            <button type="button" className={`seg-btn ${tab === 'windows' ? 'active' : ''}`} onClick={() => setTab('windows')}>
              4 Stream Window Types
            </button>
          </div>
          {tab === 'checkpoint' ? (
            <>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setCpStep((s) => (s + 1) % cpStages.length)}>
                {cpStep === 0 ? 'Inject Checkpoint Barrier #1' : cpStep === 1 ? 'Align & Flush to S3' : cpStep === 2 ? 'Simulate Worker Crash' : 'Reset'}
              </button>
            </>
          ) : (
            <div className="seg-group">
              {(['tumbling', 'hopping', 'sliding', 'session'] as WinType[]).map((w) => (
                <button key={w} type="button" className={`seg-btn ${winType === w ? 'active' : ''}`} onClick={() => setWinType(w)}>
                  {w[0].toUpperCase() + w.slice(1)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="sim-stage">
          {tab === 'checkpoint' ? (
            <div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
                {cpStages.map((_, i) => (
                  <button key={i} type="button" className={`btn btn-sm ${cpStep === i ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setCpStep(i)}>
                    Step {i + 1}
                  </button>
                ))}
              </div>
              <div className={`node-card ${cpStep === 3 ? 'leader' : cpStep === 2 ? 'healthy' : ''}`}>
                <div className="section-label">{cpStages[cpStep].title}</div>
                <div className="mono" style={{ fontSize: 13, marginTop: 4 }}>{cpStages[cpStep].state}</div>
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 7 }}>
              {winMeta[winType].buckets.map((b, i) => (
                <div key={i} className="engine-pane mono" style={{ padding: '8px 12px', fontSize: 12.5 }}>
                  {b}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={`sim-callout ${tab === 'checkpoint' && cpStep >= 2 ? 'good' : ''}`}>
          {tab === 'checkpoint' ? cpStages[cpStep].msg : winMeta[winType].desc}
        </div>
      </div>
    </div>
  );
};

export const MINI_LAB_MAP: Record<string, React.FC> = {
  'index-zoo': IndexZooMiniLab,
  'merkle-tree': MerkleTreeMiniLab,
  'request-routing': RequestRoutingMiniLab,
  'gap-locks': GapLocksMiniLab,
  'vector-clocks': VectorClocksMiniLab,
  'flink-checkpoints': FlinkCheckpointsMiniLab,
};
