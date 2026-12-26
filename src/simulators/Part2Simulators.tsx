import React, { useState } from 'react';
import { InlineCode } from '../components/InlineCode';

/* ============================================================================
   CHAPTER 6: Replication Lag, Failover & Leaderless Quorum Simulator
   ============================================================================ */
export const Ch06ReplicationSim: React.FC = () => {
  const [tab, setTab] = useState<'leader' | 'quorum'>('leader');

  // Leader-follower state
  const [syncMode, setSyncMode] = useState<'async' | 'semi-sync'>('async');
  const [leaderVer, setLeaderVer] = useState(1);
  const [followerAVer, setFollowerAVer] = useState(1);
  const [followerBVer, setFollowerBVer] = useState(1);
  const [leaderAlive, setLeaderAlive] = useState(true);
  const [promotedA, setPromotedA] = useState(false);
  const [lastMsg, setLastMsg] = useState('All replicas start at v1. Write to Leader and read from Follower B to observe lag.');
  const [msgTone, setMsgTone] = useState<'info' | 'good' | 'warn' | 'bad'>('info');

  // Leaderless quorum state
  const [nNodes, setNNodes] = useState(5);
  const [wNodes, setWNodes] = useState(3);
  const [rNodes, setRNodes] = useState(3);

  const activeLeaderVer = promotedA ? followerAVer : leaderVer;

  const handleWrite = () => {
    if (!leaderAlive && !promotedA) {
      setLastMsg('Original Primary is down! Click "Promote Follower A" to fail over and resume writes.');
      setMsgTone('bad');
      return;
    }
    if (promotedA) {
      const next = followerAVer + 1;
      setFollowerAVer(next);
      setLastMsg(`WRITE v${next} committed on new Leader (Follower A)! Follower B lags async at v${followerBVer}.`);
      setMsgTone('good');
      return;
    }
    const next = leaderVer + 1;
    setLeaderVer(next);
    if (syncMode === 'semi-sync') {
      setFollowerAVer(next);
      setLastMsg(`WRITE v${next} committed synchronously on Leader + Follower A (Follower B lags async at v${followerBVer}).`);
      setMsgTone('good');
    } else {
      setLastMsg(`WRITE v${next} acked immediately by Leader! Both followers are still async-lagging at v${followerAVer} / v${followerBVer}.`);
      setMsgTone('warn');
    }
  };

  const handleReadFollowerB = () => {
    if (followerBVer < activeLeaderVer) {
      setLastMsg(
        `STALE READ (Read-Your-Writes Violation!): Client just wrote v${activeLeaderVer}, but Follower B returned v${followerBVer}!`,
      );
      setMsgTone('bad');
    } else {
      setLastMsg(`FRESH READ: Follower B returned v${followerBVer} (caught up with active Leader).`);
      setMsgTone('good');
    }
  };

  const handleCatchUp = () => {
    if (promotedA) {
      setFollowerBVer(followerAVer);
      setLastMsg(`Follower B caught up to new Leader (Follower A) at v${followerAVer}.`);
    } else {
      setFollowerAVer(leaderVer);
      setFollowerBVer(leaderVer);
      setLastMsg(`Replication stream caught up! All followers now at v${leaderVer}.`);
    }
    setMsgTone('good');
  };

  const handleFailover = () => {
    if (!leaderAlive) return;
    setLeaderAlive(false);
    setLastMsg(
      `PRIMARY CRASHED at v${leaderVer}! Click "Promote Follower A" to perform failover (Follower A currently has v${followerAVer}).`,
    );
    setMsgTone('warn');
  };

  const handlePromoteA = () => {
    if (leaderAlive || promotedA) return;
    setPromotedA(true);
    const lost = leaderVer - followerAVer;
    if (lost > 0) {
      setLastMsg(
        `FAILOVER DATA LOSS! Promoted Follower A to Leader at v${followerAVer} — ${lost} un-replicated async write(s) from the dead primary (v${leaderVer}) were permanently lost!`,
      );
      setMsgTone('bad');
    } else {
      setLastMsg(
        `CLEAN FAILOVER! Semi-sync Follower A already had v${followerAVer} — promoted to Leader with zero lost writes. You can keep writing now.`,
      );
      setMsgTone('good');
    }
  };

  const resetLeader = () => {
    setLeaderAlive(true);
    setPromotedA(false);
    setLeaderVer(1);
    setFollowerAVer(1);
    setFollowerBVer(1);
    setLastMsg('Cluster reset to v1.');
    setMsgTone('info');
  };

  const overlap = wNodes + rNodes - nNodes;
  const strictQuorum = overlap > 0;

  return (
    <div>
      <div className="sim-controls">
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Replication Architecture</label>
          <div className="seg-group">
            <button className={`seg-btn ${tab === 'leader' ? 'active' : ''}`} onClick={() => setTab('leader')}>
              Leader-Follower (Lag &amp; Failover)
            </button>
            <button className={`seg-btn ${tab === 'quorum' ? 'active' : ''}`} onClick={() => setTab('quorum')}>
              Leaderless Quorums (W + R &gt; N)
            </button>
          </div>
        </div>

        {tab === 'leader' ? (
          <>
            <div className="control-group" style={{ minWidth: 'auto' }}>
              <label>Mode</label>
              <div className="seg-group">
                <button className={`seg-btn ${syncMode === 'async' ? 'active' : ''}`} onClick={() => setSyncMode('async')}>
                  Async
                </button>
                <button className={`seg-btn ${syncMode === 'semi-sync' ? 'active' : ''}`} onClick={() => setSyncMode('semi-sync')}>
                  Semi-Sync (1 Sync)
                </button>
              </div>
            </div>
            <button className="btn btn-primary btn-sm" onClick={handleWrite}>
              Write to Leader
            </button>
            <button className="btn btn-amber btn-sm" onClick={handleReadFollowerB}>
              Read Follower B
            </button>
            <button className="btn btn-emerald btn-sm" onClick={handleCatchUp}>
              Flush Replication Lag
            </button>
            <button className="btn btn-coral btn-sm" onClick={handleFailover} disabled={!leaderAlive}>
              Crash Leader
            </button>
            {!leaderAlive && !promotedA && (
              <button className="btn btn-primary btn-sm" onClick={handlePromoteA}>
                Promote Follower A
              </button>
            )}
            <button className="btn btn-ghost btn-sm" onClick={resetLeader}>
              Reset
            </button>
          </>
        ) : (
          <>
            <div className="control-group">
              <label>
                Replicas (N) <span>{nNodes}</span>
              </label>
              <input
                type="range"
                min={3}
                max={7}
                value={nNodes}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setNNodes(n);
                  setWNodes((w) => Math.min(w, n));
                  setRNodes((r) => Math.min(r, n));
                }}
              />
            </div>
            <div className="control-group">
              <label>
                Write Quorum (W) <span>{wNodes}</span>
              </label>
              <input type="range" min={1} max={nNodes} value={wNodes} onChange={(e) => setWNodes(Number(e.target.value))} />
            </div>
            <div className="control-group">
              <label>
                Read Quorum (R) <span>{rNodes}</span>
              </label>
              <input type="range" min={1} max={nNodes} value={rNodes} onChange={(e) => setRNodes(Number(e.target.value))} />
            </div>
          </>
        )}
      </div>

      {tab === 'leader' ? (
        <>
          <div className="sim-stage">
            <div className="split-3">
              <div className={`node-card ${leaderAlive ? 'leader' : 'down'}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>Primary (Leader)</strong>
                  <span className={`badge ${leaderAlive ? 'badge-accent' : 'badge-coral'}`}>
                    {leaderAlive ? 'ONLINE' : 'CRASHED'}
                  </span>
                </div>
                <div className="metric-val info" style={{ marginTop: 10 }}>
                  profile = v{leaderVer}
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  Accepts all writes &amp; appends to WAL
                </div>
              </div>

              <div className={`node-card ${promotedA ? 'leader' : followerAVer === leaderVer ? 'healthy' : 'partitioned'}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{promotedA ? 'Follower A (NEW LEADER)' : 'Follower A'}</strong>
                  <span className={`badge ${promotedA ? 'badge-accent' : syncMode === 'semi-sync' ? 'badge-emerald' : 'badge-amber'}`}>
                    {promotedA ? 'LEADER' : syncMode === 'semi-sync' ? 'SYNC' : 'ASYNC'}
                  </span>
                </div>
                <div className={`metric-val ${promotedA ? 'info' : followerAVer === leaderVer ? 'good' : 'warn'}`} style={{ marginTop: 10 }}>
                  profile = v{followerAVer}
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  {promotedA ? 'Accepting new writes as promoted leader' : `Lag: ${leaderVer - followerAVer} version(s) behind`}
                </div>
              </div>

              <div className={`node-card ${followerBVer === activeLeaderVer ? 'healthy' : 'partitioned'}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>Follower B</strong>
                  <span className="badge badge-amber">ASYNC</span>
                </div>
                <div className={`metric-val ${followerBVer === activeLeaderVer ? 'good' : 'bad'}`} style={{ marginTop: 10 }}>
                  profile = v{followerBVer}
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  Lag: {Math.max(0, activeLeaderVer - followerBVer)} version(s) behind
                </div>
              </div>
            </div>
          </div>
          <div className={`sim-callout ${msgTone === 'info' ? '' : msgTone}`}>{lastMsg}</div>
        </>
      ) : (
        <>
          <div className="sim-stage">
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', padding: '10px 0' }}>
              {Array.from({ length: nNodes }, (_, i) => {
                const inW = i < wNodes;
                const inR = i >= nNodes - rNodes;
                const both = inW && inR;
                return (
                  <div
                    key={i}
                    className={`node-card ${both ? 'leader' : inW ? 'healthy' : inR ? 'partitioned' : ''}`}
                    style={{ minWidth: 112, textAlign: 'center' }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13 }}>Replica #{i + 1}</div>
                    <div style={{ marginTop: 6, display: 'flex', gap: 4, justifyContent: 'center', flexWrap: 'wrap' }}>
                      {inW && <span className="kv-chip fresh">W (v2)</span>}
                      {inR && <span className="kv-chip highlight">R</span>}
                      {!inW && !inR && <span className="kv-chip stale">v1</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="metrics-row">
            <div className="metric-box">
              <div className="metric-label">Quorum Formula</div>
              <div className={`metric-val ${strictQuorum ? 'good' : 'bad'}`}>
                {wNodes} + {rNodes} {strictQuorum ? '>' : '≤'} {nNodes}
              </div>
            </div>
            <div className="metric-box">
              <div className="metric-label">Guaranteed Overlap</div>
              <div className={`metric-val ${strictQuorum ? 'good' : 'bad'}`}>{Math.max(0, overlap)} node(s)</div>
            </div>
            <div className="metric-box">
              <div className="metric-label">Write Fault Tolerance</div>
              <div className="metric-val info">{nNodes - wNodes} node(s) down</div>
            </div>
            <div className="metric-box">
              <div className="metric-label">Read Fault Tolerance</div>
              <div className="metric-val info">{nNodes - rNodes} node(s) down</div>
            </div>
          </div>

          <div className={`sim-callout ${strictQuorum ? 'good' : 'bad'}`}>
            {strictQuorum
              ? `Quorum overlap guaranteed! At least ${overlap} replica(s) in every Read set of ${rNodes} MUST also be in the Write set of ${wNodes}, so the reader sees the newest version (and triggers Read Repair on stale nodes).`
              : `No guaranteed overlap (W + R ≤ N)! Reads can miss all ${wNodes} updated replicas and return stale v1 data—chosen only when low latency/availability beats strong freshness.`}
          </div>
        </>
      )}
    </div>
  );
};

/* ============================================================================
   CHAPTER 7: Consistent Hashing, Virtual Nodes & Hot-Shard Lab
   ============================================================================ */
type ShardAlgo = 'mod' | 'consistent' | 'range';
type TrafficSkew = 'uniform' | 'celebrity' | 'salted';

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 360;
}

function assignKey(key: string, nodeIds: number[], algo: ShardAlgo, vnodes: number): number {
  if (algo === 'mod') {
    return nodeIds[hashStr(key) % nodeIds.length];
  }
  if (algo === 'range') {
    const match = key.match(/^user:(\d+)$/);
    if (match) {
      const offset = Math.max(0, Math.min(99, Number(match[1]) - 1000));
      const idx = Math.min(nodeIds.length - 1, Math.floor((offset / 100) * nodeIds.length));
      return nodeIds[idx];
    }
    // Non-numeric keys (e.g. celeb:taylor#saltN) map by deterministic range bucket
    const idx = Math.min(nodeIds.length - 1, Math.floor((hashStr(key) / 360) * nodeIds.length));
    return nodeIds[idx];
  }
  // Consistent hashing ring with virtual nodes
  const ring: { angle: number; nodeId: number }[] = [];
  for (const id of nodeIds) {
    for (let v = 0; v < vnodes; v++) {
      ring.push({ angle: hashStr(`node-${id}-v-${v}`), nodeId: id });
    }
  }
  ring.sort((a, b) => a.angle - b.angle);
  const kAngle = hashStr(key);
  const found = ring.find((r) => r.angle >= kAngle) ?? ring[0];
  return found.nodeId;
}

const KEYS_100 = Array.from({ length: 100 }, (_, i) => `user:${1000 + i}`);

export const Ch07PartitioningSim: React.FC = () => {
  const [algo, setAlgo] = useState<ShardAlgo>('consistent');
  const [nodeCount, setNodeCount] = useState(4);
  const [vnodes, setVnodes] = useState(6);
  const [skew, setSkew] = useState<TrafficSkew>('uniform');
  const [lastMigrationPct, setLastMigrationPct] = useState<number | null>(null);

  const nodeIds = Array.from({ length: nodeCount }, (_, i) => i + 1);

  const changeNodes = (nextCount: number) => {
    const clamped = Math.max(2, Math.min(8, nextCount));
    if (clamped === nodeCount) return;
    const nextIds = Array.from({ length: clamped }, (_, i) => i + 1);
    let moved = 0;
    for (const k of KEYS_100) {
      if (assignKey(k, nodeIds, algo, vnodes) !== assignKey(k, nextIds, algo, vnodes)) moved++;
    }
    setNodeCount(clamped);
    setLastMigrationPct(moved);
  };

  // Compute load per shard
  const loads: Record<number, number> = {};
  nodeIds.forEach((id) => (loads[id] = 0));

  for (const k of KEYS_100) {
    const owner = assignKey(k, nodeIds, algo, vnodes);
    loads[owner] += 1;
  }

  if (skew === 'celebrity') {
    const celebOwner = assignKey('celeb:taylor', nodeIds, algo, vnodes);
    loads[celebOwner] += 75;
  } else if (skew === 'salted') {
    // Split celebrity across 4 salted keys
    for (let s = 0; s < 4; s++) {
      const owner = assignKey(`celeb:taylor#salt${s}`, nodeIds, algo, vnodes);
      loads[owner] += 19;
    }
  }

  const totalLoad = Object.values(loads).reduce((a, b) => a + b, 0);
  const maxShardLoad = Math.max(...Object.values(loads));
  const avgLoad = totalLoad / nodeCount;
  const skewRatio = (maxShardLoad / avgLoad).toFixed(2);

  // Build ring tokens for visual SVG
  const ringPoints = nodeIds.flatMap((id) =>
    Array.from({ length: algo === 'consistent' ? vnodes : 1 }, (_, v) => ({
      id,
      angle: algo === 'consistent' ? hashStr(`node-${id}-v-${v}`) : (id - 1) * (360 / nodeCount),
    })),
  );
  const colors = ['#38bdf8', '#34d399', '#fbbf24', '#a78bfa', '#f472b6', '#fb923c', '#2dd4bf', '#818cf8'];

  return (
    <div>
      <div className="sim-controls">
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Partitioning Strategy</label>
          <div className="seg-group">
            <button
              className={`seg-btn ${algo === 'mod' ? 'active' : ''}`}
              onClick={() => {
                setAlgo('mod');
                setLastMigrationPct(null);
              }}
            >
              hash(k) % N
            </button>
            <button
              className={`seg-btn ${algo === 'consistent' ? 'active' : ''}`}
              onClick={() => {
                setAlgo('consistent');
                setLastMigrationPct(null);
              }}
            >
              Consistent Hashing
            </button>
            <button
              className={`seg-btn ${algo === 'range' ? 'active' : ''}`}
              onClick={() => {
                setAlgo('range');
                setLastMigrationPct(null);
              }}
            >
              Key Range
            </button>
          </div>
        </div>

        {algo === 'consistent' && (
          <div className="control-group">
            <label>
              Virtual Nodes / Shard <span>{vnodes}</span>
            </label>
            <input type="range" min={1} max={12} value={vnodes} onChange={(e) => setVnodes(Number(e.target.value))} />
          </div>
        )}

        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Traffic Pattern</label>
          <div className="seg-group">
            <button className={`seg-btn ${skew === 'uniform' ? 'active' : ''}`} onClick={() => setSkew('uniform')}>
              Uniform
            </button>
            <button className={`seg-btn ${skew === 'celebrity' ? 'active' : ''}`} onClick={() => setSkew('celebrity')}>
              Celebrity Hot Key
            </button>
            <button className={`seg-btn ${skew === 'salted' ? 'active' : ''}`} onClick={() => setSkew('salted')}>
              Salted Hot Key
            </button>
          </div>
        </div>

        <button className="btn btn-primary btn-sm" onClick={() => changeNodes(nodeCount + 1)} disabled={nodeCount >= 8}>
          + Add Shard ({nodeCount})
        </button>
        <button className="btn btn-coral btn-sm" onClick={() => changeNodes(nodeCount - 1)} disabled={nodeCount <= 2}>
          − Remove Shard
        </button>
      </div>

      <div className="sim-stage">
        <div className="split-2" style={{ alignItems: 'center' }}>
          {/* SVG Hash Ring */}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <svg viewBox="0 0 240 240" width="220" height="220">
              <circle cx="120" cy="120" r="88" fill="none" stroke="var(--border-strong)" strokeWidth="2" />
              <text x="120" y="114" textAnchor="middle" fill="var(--text)" fontSize="13" fontWeight="700">
                {nodeCount} Shards
              </text>
              <text x="120" y="132" textAnchor="middle" fill="var(--text-muted)" fontSize="11" fontFamily="monospace">
                {algo === 'consistent' ? `${nodeCount * vnodes} vnodes` : algo === 'mod' ? 'hash % N' : 'sorted ranges'}
              </text>
              {ringPoints.map((pt, idx) => {
                const rad = ((pt.angle - 90) * Math.PI) / 180;
                const x = 120 + 88 * Math.cos(rad);
                const y = 120 + 88 * Math.sin(rad);
                return (
                  <circle
                    key={idx}
                    cx={x}
                    cy={y}
                    r={algo === 'consistent' && vnodes > 4 ? 5 : 8}
                    fill={colors[(pt.id - 1) % colors.length]}
                    stroke="var(--bg-canvas)"
                    strokeWidth="1.5"
                  />
                );
              })}
            </svg>
          </div>

          {/* Per-shard load heatmap */}
          <div style={{ display: 'grid', gap: 8 }}>
            {nodeIds.map((id) => {
              const pct = Math.round((loads[id] / totalLoad) * 100);
              const overloaded = loads[id] > avgLoad * 1.55;
              return (
                <div key={id} className="engine-pane" style={{ padding: '8px 11px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                    <span>
                      <strong style={{ color: colors[(id - 1) % colors.length] }}>●</strong> Shard #{id}
                    </span>
                    <span className="mono" style={{ color: overloaded ? 'var(--coral)' : 'var(--text-muted)' }}>
                      {pct}% of cluster traffic {overloaded ? '🔥 HOT SHARD' : ''}
                    </span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.min(100, pct * 1.6)}%`,
                        background: overloaded ? 'var(--coral)' : colors[(id - 1) % colors.length],
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="metrics-row">
        <div className="metric-box">
          <div className="metric-label">Keys Moved on Last Resize</div>
          <div className={`metric-val ${lastMigrationPct === null ? 'info' : lastMigrationPct > 45 ? 'bad' : 'good'}`}>
            {lastMigrationPct === null ? 'Click + / −' : `${lastMigrationPct}%`}
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Max / Avg Skew Ratio</div>
          <div className={`metric-val ${Number(skewRatio) > 1.6 ? 'bad' : Number(skewRatio) > 1.25 ? 'warn' : 'good'}`}>
            {skewRatio}x
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Range Queries</div>
          <div className="metric-val info" style={{ fontSize: 14 }}>
            {algo === 'range' ? 'Fast (1 shard)' : 'Scatter-Gather'}
          </div>
        </div>
      </div>

      <div className={`sim-callout ${Number(skewRatio) > 1.6 ? 'bad' : lastMigrationPct && lastMigrationPct > 45 ? 'warn' : 'good'}`}>
        <InlineCode
          text={
            skew === 'celebrity'
              ? 'Even with Consistent Hashing and 8 shards, a single celebrity key (`celeb:taylor`) still lands on ONE hot shard! Switch to "Salted Hot Key" (`celeb:taylor#salt0..3`) to spread the load across shards.'
              : lastMigrationPct !== null && algo === 'mod'
              ? `Notice that! Adding/removing 1 shard with \`hash(k) % N\` forced ${lastMigrationPct}% of all keys to migrate! Switch to Consistent Hashing and try + Add Shard again (~20% moved).`
              : 'Try clicking "+ Add Shard" under `hash(k) % N` vs Consistent Hashing, then turn on "Celebrity Hot Key" to see why hashing alone cannot defeat single-key skew.'
          }
        />
      </div>
    </div>
  );
};

/* ============================================================================
   CHAPTER 8: Interactive Concurrency & Isolation Level Playground
   ============================================================================ */
type AnomalyType = 'dirty_read' | 'lost_update' | 'write_skew';
type IsoLevel = 'read_uncommitted' | 'read_committed' | 'snapshot' | 'serializable';

interface TxStep {
  txA: string;
  txB: string;
  txBPrevented?: string;
  note: string;
  statusByIso?: Partial<Record<IsoLevel, 'normal' | 'blocked' | 'aborted' | 'anomaly'>>;
}

const ANOMALY_SCRIPTS: Record<
  AnomalyType,
  {
    title: string;
    initialState: string;
    steps: TxStep[];
    outcome: Record<IsoLevel, { prevented: boolean; text: string }>;
  }
> = {
  dirty_read: {
    title: 'Dirty Read (Reading Uncommitted Data)',
    initialState: 'balance = $100',
    steps: [
      { txA: 'BEGIN; UPDATE acct SET bal = $500;', txB: '—', note: 'Tx A modifies row in memory/WAL but has NOT committed.' },
      {
        txA: '(still processing...)',
        txB: 'BEGIN; SELECT bal FROM acct; → $500',
        txBPrevented: 'BEGIN; SELECT bal FROM acct; → $100 (committed)',
        note: 'Tx B reads `bal`. Under Read Uncommitted it sees uncommitted $500; stricter levels return committed $100.',
        statusByIso: { read_uncommitted: 'anomaly', read_committed: 'normal', snapshot: 'normal', serializable: 'normal' },
      },
      {
        txA: 'ROLLBACK! (error occurred)',
        txB: 'Sends user email: "You have $500!"',
        txBPrevented: 'Sees true balance ($100) — no false email ✓',
        note: 'Tx A rolls back—$500 never existed!',
      },
    ],
    outcome: {
      read_uncommitted: { prevented: false, text: 'BUG: Read Uncommitted let Tx B read $500 from a rolled-back transaction!' },
      read_committed: { prevented: true, text: 'PREVENTED: Read Committed keeps the old committed value ($100) visible until Tx A commits.' },
      snapshot: { prevented: true, text: 'PREVENTED: MVCC Snapshot Isolation only exposes committed versions from before Tx B started.' },
      serializable: { prevented: true, text: 'PREVENTED: Serializable blocks/isolates uncommitted changes completely.' },
    },
  },
  lost_update: {
    title: 'Lost Update (Read-Modify-Write Counter Race)',
    initialState: 'views = 42',
    steps: [
      { txA: 'BEGIN; SELECT views → 42', txB: '—', note: 'Tx A reads counter = 42.' },
      { txA: 'compute 42 + 1 = 43', txB: 'BEGIN; SELECT views → 42', note: 'Tx B ALSO reads counter = 42 concurrently.' },
      { txA: 'UPDATE views = 43; COMMIT;', txB: 'compute 42 + 1 = 43', note: 'Tx A commits 43.' },
      {
        txA: '(done)',
        txB: 'UPDATE views = 43; COMMIT;',
        note: 'Tx B overwrites 43 with 43 — Tx A’s increment is silently LOST (should be 44)!',
        statusByIso: { read_uncommitted: 'anomaly', read_committed: 'anomaly', snapshot: 'aborted', serializable: 'aborted' },
      },
    ],
    outcome: {
      read_uncommitted: { prevented: false, text: 'BUG: Lost Update! Final counter is 43 instead of 44.' },
      read_committed: { prevented: false, text: 'BUG: Read Committed allows Lost Updates unless you use atomic `SET views = views + 1` or `SELECT FOR UPDATE`.' },
      snapshot: { prevented: true, text: 'PREVENTED (in Postgres/Oracle): Snapshot Isolation detects concurrent write-write conflict on the same row and aborts Tx B to retry.' },
      serializable: { prevented: true, text: 'PREVENTED: Serializable guarantees final counter = 44 (aborts and retries conflicting Tx B).' },
    },
  },
  write_skew: {
    title: 'Write Skew (On-Call Doctors — Disjoint Row Updates)',
    initialState: 'on_call: [Alice=ON, Bob=ON] (Rule: ≥1 doctor MUST stay ON)',
    steps: [
      { txA: 'BEGIN; SELECT COUNT(*) WHERE on_call → 2', txB: 'BEGIN; SELECT COUNT(*) WHERE on_call → 2', note: 'Both see 2 doctors on call (safe to leave!).' },
      { txA: 'UPDATE doctors SET on_call=OFF WHERE id=Alice', txB: 'UPDATE doctors SET on_call=OFF WHERE id=Bob', note: 'Notice: Tx A and Tx B update DIFFERENT rows (no write-write conflict!).' },
      {
        txA: 'COMMIT ✓',
        txB: 'COMMIT ?',
        note: 'Both transactions try to commit—leaving ZERO doctors on call!',
        statusByIso: { read_uncommitted: 'anomaly', read_committed: 'anomaly', snapshot: 'anomaly', serializable: 'aborted' },
      },
    ],
    outcome: {
      read_uncommitted: { prevented: false, text: 'BUG (Write Skew): 0 doctors left on call!' },
      read_committed: { prevented: false, text: 'BUG (Write Skew): 0 doctors left on call!' },
      snapshot: { prevented: false, text: 'BUG (Write Skew!): Even MVCC Snapshot Isolation allows this because Alice and Bob updated DIFFERENT rows! Fix via `SELECT ... FOR UPDATE` or SERIALIZABLE.' },
      serializable: { prevented: true, text: 'PREVENTED! Serializable Snapshot Isolation (SSI) tracks read-predicate dependencies, sees Tx B’s premise (`COUNT=2`) went stale, and aborts Tx B.' },
    },
  },
};

export const Ch08TransactionsSim: React.FC = () => {
  const [anomaly, setAnomaly] = useState<AnomalyType>('write_skew');
  const [iso, setIso] = useState<IsoLevel>('snapshot');
  const [stepIdx, setStepIdx] = useState(2);

  const script = ANOMALY_SCRIPTS[anomaly];
  const maxStep = script.steps.length - 1;
  const clampedStep = Math.min(stepIdx, maxStep);
  const finished = clampedStep >= maxStep;
  const outcome = script.outcome[iso];

  return (
    <div>
      <div className="sim-controls">
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Concurrency Bug</label>
          <div className="seg-group">
            <button
              className={`seg-btn ${anomaly === 'dirty_read' ? 'active' : ''}`}
              onClick={() => {
                setAnomaly('dirty_read');
                setStepIdx(0);
              }}
            >
              Dirty Read
            </button>
            <button
              className={`seg-btn ${anomaly === 'lost_update' ? 'active' : ''}`}
              onClick={() => {
                setAnomaly('lost_update');
                setStepIdx(0);
              }}
            >
              Lost Update
            </button>
            <button
              className={`seg-btn ${anomaly === 'write_skew' ? 'active' : ''}`}
              onClick={() => {
                setAnomaly('write_skew');
                setStepIdx(0);
              }}
            >
              Write Skew (Doctors)
            </button>
          </div>
        </div>

        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Isolation Level</label>
          <div className="seg-group">
            {(
              [
                ['read_uncommitted', 'Read Uncommitted'],
                ['read_committed', 'Read Committed'],
                ['snapshot', 'Snapshot (MVCC)'],
                ['serializable', 'Serializable (SSI)'],
              ] as [IsoLevel, string][]
            ).map(([k, lbl]) => (
              <button key={k} className={`seg-btn ${iso === k ? 'active' : ''}`} onClick={() => setIso(k)}>
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Playback</label>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button className="btn btn-sm" onClick={() => setStepIdx(0)}>
              Restart
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => setStepIdx((s) => Math.min(maxStep, s + 1))} disabled={finished}>
              Next Step →
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setStepIdx(maxStep)} disabled={finished}>
              Run All
            </button>
          </div>
        </div>
      </div>

      <div className="sim-stage">
        <div style={{ marginBottom: 10, fontSize: 12.5 }}>
          <span className="muted">Initial DB State:</span> <code>{script.initialState}</code>
        </div>

        <div className="timeline-grid">
          <div className="tl-head">Time</div>
          <div className="tl-head">Transaction A</div>
          <div className="tl-head">Transaction B</div>

          {script.steps.map((s, idx) => {
            const visible = idx <= clampedStep;
            const status = visible ? s.statusByIso?.[iso] : undefined;
            const cls =
              !visible
                ? ''
                : status === 'anomaly'
                ? 'anomaly'
                : status === 'aborted'
                ? 'aborted'
                : idx === clampedStep
                ? 'active-step'
                : '';
            return (
              <React.Fragment key={idx}>
                <div className="tl-step">T{idx + 1}</div>
                <div className={`tl-cell mono ${idx === clampedStep ? 'active-step' : ''}`} style={{ opacity: visible ? 1 : 0.25 }}>
                  {s.txA}
                </div>
                <div className={`tl-cell mono ${cls}`} style={{ opacity: visible ? 1 : 0.25 }}>
                  {outcome.prevented && s.txBPrevented ? s.txBPrevented : s.txB}
                  {status === 'aborted' && (
                    <div style={{ fontSize: 11, color: 'var(--emerald)', marginTop: 4 }}>
                      ✓ ABORTED by DB (Retry safely!)
                    </div>
                  )}
                  {status === 'anomaly' && (
                    <div style={{ fontSize: 11, color: 'var(--coral)', marginTop: 4 }}>
                      ✗ ANOMALY COMMITTED!
                    </div>
                  )}
                </div>
              </React.Fragment>
            );
          })}
        </div>

        <div className="muted" style={{ fontSize: 12.5, marginTop: 10 }}>
          <strong>Step T{clampedStep + 1}:</strong> <InlineCode text={script.steps[clampedStep].note} />
        </div>
      </div>

      {finished && (
        <div className={`sim-callout ${outcome.prevented ? 'good' : 'bad'}`}>
          <strong>{outcome.prevented ? 'Invariant Preserved:' : 'Invariant Violated:'}</strong>{' '}
          <InlineCode text={outcome.text} />
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   CHAPTER 9: GC Pause, Expired Lease & Fencing Token Simulator
   ============================================================================ */
const FENCING_STEPS = [
  {
    title: '1. Client 1 acquires distributed lease',
    c1: 'Holds Lease (Token #33)',
    c2: 'Idle',
    storage: 'highest_token = 32 | file = "clean"',
    detail: 'Lock Service grants Client 1 a 10s lease and monotonic Fencing Token #33.',
  },
  {
    title: '2. Client 1 hits a Stop-the-World GC Pause!',
    c1: '❄️ FROZEN IN 15s GC PAUSE (thinks lease is valid!)',
    c2: 'Waiting for lock...',
    storage: 'highest_token = 32 | file = "clean"',
    detail: 'Client 1 freezes mid-execution. Its local thread cannot see time passing.',
  },
  {
    title: '3. Client 1’s lease expires on Lock Service',
    c1: '❄️ Still frozen in GC pause...',
    c2: 'Acquires Lease (Token #34)!',
    storage: 'highest_token = 32 | file = "clean"',
    detail: 'Lock Service revokes expired lease #33 and grants Client 2 a brand-new lease with Token #34.',
  },
  {
    title: '4. Client 2 safely writes to Storage Server',
    c1: '❄️ Waking up from GC pause...',
    c2: 'Writes "valid_batch_B" (Token #34) → OK ✓',
    storage: 'highest_token = 34 | file = "valid_batch_B"',
    detail: 'Storage persists Client 2’s write and records highest_token = 34.',
  },
  {
    title: '5. Zombie Client 1 wakes up and sends stale write (Token #33)!',
    c1: 'Sends write "stale_batch_A" (Token #33) →',
    c2: 'Done',
    storage: 'DECISION POINT',
    detail: 'Client 1 had already checked its lease before the pause and fires its stale write straight at Storage.',
  },
];

export const Ch09DistributedTroubleSim: React.FC = () => {
  const [step, setStep] = useState(4);
  const [fencingOn, setFencingOn] = useState(true);

  const cur = FENCING_STEPS[step];
  const isFinal = step === FENCING_STEPS.length - 1;

  return (
    <div>
      <div className="sim-controls">
        <div className="control-group" style={{ minWidth: 'auto' }}>
          <label>Storage Server Fencing Check</label>
          <div className="seg-group">
            <button className={`seg-btn ${fencingOn ? 'active' : ''}`} onClick={() => setFencingOn(true)}>
              Fencing Tokens ON
            </button>
            <button className={`seg-btn ${!fencingOn ? 'active' : ''}`} onClick={() => setFencingOn(false)}>
              Fencing Tokens OFF (Naive Lock)
            </button>
          </div>
        </div>
        <button className="btn btn-sm" onClick={() => setStep(0)}>
          Reset
        </button>
        <button className="btn btn-sm" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
          ← Prev
        </button>
        <button className="btn btn-primary btn-sm" onClick={() => setStep((s) => Math.min(FENCING_STEPS.length - 1, s + 1))} disabled={isFinal}>
          Next Step →
        </button>
      </div>

      <div className="sim-stage">
        <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
          {FENCING_STEPS.map((s, idx) => (
            <button
              key={idx}
              className={`btn btn-sm ${idx === step ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setStep(idx)}
            >
              Step {idx + 1}
            </button>
          ))}
        </div>

        <div className="split-3">
          <div className={`node-card ${step >= 1 && step <= 3 ? 'partitioned' : isFinal && !fencingOn ? 'down' : ''}`}>
            <strong>Client 1 (Old Holder)</strong>
            <div className="mono" style={{ fontSize: 12.5, marginTop: 8 }}>
              {cur.c1}
            </div>
          </div>

          <div className={`node-card ${step >= 2 ? 'healthy' : ''}`}>
            <strong>Client 2 (New Holder)</strong>
            <div className="mono" style={{ fontSize: 12.5, marginTop: 8 }}>
              {cur.c2}
            </div>
          </div>

          <div className={`node-card ${isFinal ? (fencingOn ? 'healthy' : 'down') : 'leader'}`}>
            <strong>Storage Server</strong>
            <div className="mono" style={{ fontSize: 12.5, marginTop: 8 }}>
              {isFinal
                ? fencingOn
                  ? 'REJECTED Token #33 (< 34)! file = "valid_batch_B" ✓'
                  : 'OVERWRITTEN! file = "stale_batch_A" 💀 CORRUPTED!'
                : cur.storage}
            </div>
          </div>
        </div>

        <p style={{ margin: '12px 0 0', fontSize: 13.5 }}>
          <strong>{cur.title}:</strong> <span className="muted">{cur.detail}</span>
        </p>
      </div>

      <div className={`sim-callout ${isFinal ? (fencingOn ? 'good' : 'bad') : ''}`}>
        {isFinal
          ? fencingOn
            ? 'Safe! Because the Storage Server tracks the highest seen fencing token (#34), Client 1’s zombie write carrying token #33 is deterministically rejected—even though Client 1 froze for 15 seconds.'
            : 'Silent Data Corruption! A distributed lock without storage-checked fencing tokens ONLY works for efficiency, NEVER for correctness. Toggle Fencing Tokens ON to fix it.'
          : 'Step forward to Step 5 to watch Client 1 wake up from its GC pause and hit the storage server with a stale write.'}
      </div>
    </div>
  );
};

/* ============================================================================
   CHAPTER 10: Interactive 5-Node Raft Consensus & Network Partition Lab
   ============================================================================ */
interface RaftNode {
  id: number;
  alive: boolean;
  side: 'A' | 'B';
  role: 'LEADER' | 'FOLLOWER' | 'DOWN';
  term: number;
  log: string[];
}

function makeInitialRaft(): RaftNode[] {
  return [
    { id: 1, alive: true, side: 'A', role: 'LEADER', term: 1, log: ['x=1'] },
    { id: 2, alive: true, side: 'A', role: 'FOLLOWER', term: 1, log: ['x=1'] },
    { id: 3, alive: true, side: 'A', role: 'FOLLOWER', term: 1, log: ['x=1'] },
    { id: 4, alive: true, side: 'A', role: 'FOLLOWER', term: 1, log: ['x=1'] },
    { id: 5, alive: true, side: 'A', role: 'FOLLOWER', term: 1, log: ['x=1'] },
  ];
}

export const Ch10ConsensusRaftSim: React.FC = () => {
  const [nodes, setNodes] = useState<RaftNode[]>(makeInitialRaft);
  const [partitioned, setPartitioned] = useState(false);
  const [writeCounter, setWriteCounter] = useState(2);
  const [events, setEvents] = useState<string[]>([
    'Cluster healthy (Term 1): N1 is Leader. Quorum requires 3 of 5 nodes.',
  ]);

  const pushEvent = (msg: string) => setEvents((e) => [msg, ...e].slice(0, 7));

  const toggleNode = (id: number) => {
    setNodes((prev) =>
      prev.map((n) => {
        if (n.id !== id) return n;
        const alive = !n.alive;
        return { ...n, alive, role: alive ? 'FOLLOWER' : 'DOWN' };
      }),
    );
    pushEvent(`Toggled Node N${id} power state.`);
  };

  const togglePartition = () => {
    if (!partitioned) {
      setPartitioned(true);
      setNodes((prev) => prev.map((n) => ({ ...n, side: n.id <= 2 ? 'A' : 'B' })));
      pushEvent('NETSPLIT! Minority Partition A = {N1, N2} | Majority Partition B = {N3, N4, N5}. Click "Elect Leader on Majority B"!');
    } else {
      // Heal partition: highest term leader wins and syncs everyone alive
      setPartitioned(false);
      setNodes((prev) => {
        const leaders = prev.filter((n) => n.alive && n.role === 'LEADER');
        const winner = leaders.sort((a, b) => b.term - a.term || b.log.length - a.log.length)[0];
        if (!winner) {
          pushEvent('PARTITION HEALED! No active leader — click "Trigger Leader Election" to elect a new leader.');
          return prev.map((n) => ({ ...n, side: 'A' }));
        }
        pushEvent(
          `PARTITION HEALED! Leader N${winner.id} (Term ${winner.term}) takes over; stale leaders step down and replicate log [${winner.log.join(', ')}].`,
        );
        return prev.map((n) =>
          n.alive
            ? {
                ...n,
                side: 'A',
                role: n.id === winner.id ? 'LEADER' : 'FOLLOWER',
                term: winner.term,
                log: [...winner.log],
              }
            : { ...n, side: 'A' },
        );
      });
    }
  };

  const electOnSide = (side: 'A' | 'B') => {
    const aliveOnSide = nodes.filter((n) => n.alive && (!partitioned || n.side === side));
    if (aliveOnSide.length < 3) {
      pushEvent(`ELECTION FAILED on Side ${side}: only ${aliveOnSide.length}/5 alive nodes reachable (need strict majority ≥ 3).`);
      return;
    }
    const nextTerm = Math.max(...nodes.map((n) => n.term)) + 1;
    const candidate = aliveOnSide[0];
    setNodes((prev) =>
      prev.map((n) => {
        if (!n.alive || (partitioned && n.side !== side)) return n;
        return {
          ...n,
          term: nextTerm,
          role: n.id === candidate.id ? 'LEADER' : 'FOLLOWER',
        };
      }),
    );
    pushEvent(`ELECTION WON! N${candidate.id} elected LEADER for Term ${nextTerm} with ${aliveOnSide.length}/5 votes.`);
  };

  const sendWrite = (side: 'A' | 'B') => {
    const reachable = nodes.filter((n) => n.alive && (!partitioned || n.side === side));
    const leader = reachable.find((n) => n.role === 'LEADER');
    if (!leader) {
      pushEvent(`WRITE REJECTED on Side ${side}: No leader elected on this side. Trigger an election first!`);
      return;
    }
    if (reachable.length < 3) {
      pushEvent(
        `WRITE STALLED on Side ${side} (Leader N${leader.id}): only ${reachable.length}/5 nodes reachable (< quorum of 3). Cannot commit!`,
      );
      return;
    }
    const entry = `x=${writeCounter}`;
    setWriteCounter((c) => c + 1);
    setNodes((prev) =>
      prev.map((n) => {
        if (!n.alive || (partitioned && n.side !== side)) return n;
        return { ...n, log: [...n.log, entry] };
      }),
    );
    pushEvent(`COMMITTED ${entry} via Leader N${leader.id} (Term ${leader.term}) across ${reachable.length}/5 quorum!`);
  };

  const resetAll = () => {
    setPartitioned(false);
    setWriteCounter(2);
    setNodes(makeInitialRaft());
    setEvents(['Cluster reset to healthy 5-node Raft group (Term 1, Leader N1).']);
  };

  return (
    <div>
      <div className="sim-controls">
        <button className={`btn btn-sm ${partitioned ? 'btn-emerald' : 'btn-amber'}`} onClick={togglePartition}>
          {partitioned ? 'Heal Network Partition' : 'Trigger Netsplit [1,2 | 3,4,5]'}
        </button>
        <button
          className={`btn btn-sm ${partitioned && !nodes.some((n) => n.alive && n.side === 'B' && n.role === 'LEADER') ? 'btn-primary' : ''}`}
          onClick={() => electOnSide(partitioned ? 'B' : 'A')}
        >
          {partitioned ? 'Elect Leader on Majority B' : 'Trigger Leader Election'}
        </button>
        <button className={`btn btn-sm ${partitioned ? '' : 'btn-primary'}`} onClick={() => sendWrite('A')}>
          Write to {partitioned ? 'Minority A (N1)' : 'Cluster'}
        </button>
        {partitioned && (
          <button
            className={`btn btn-sm ${nodes.some((n) => n.alive && n.side === 'B' && n.role === 'LEADER') ? 'btn-primary' : 'btn-emerald'}`}
            onClick={() => sendWrite('B')}
          >
            Write to Majority B (N3–N5)
          </button>
        )}
        <button className="btn btn-ghost btn-sm" onClick={resetAll}>
          Reset
        </button>
      </div>

      <div className="sim-stage">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'stretch' }}>
          {nodes.map((n, idx) => (
            <React.Fragment key={n.id}>
              {partitioned && idx === 2 && (
                <div
                  style={{
                    width: 4,
                    background: 'repeating-linear-gradient(180deg, var(--coral) 0 8px, transparent 8px 14px)',
                    margin: '0 4px',
                    borderRadius: 2,
                  }}
                  title="Network Partition Cut"
                />
              )}
              <button
                type="button"
                onClick={() => toggleNode(n.id)}
                className={`node-card ${!n.alive ? 'down' : n.role === 'LEADER' ? 'leader' : 'healthy'}`}
                style={{ flex: '1 1 135px' }}
                title={`Click to ${n.alive ? 'kill' : 'revive'} Node N${n.id}`}
                aria-label={`Node N${n.id}, ${n.role}, Term ${n.term}. Click to ${n.alive ? 'kill' : 'revive'}.`}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ whiteSpace: 'nowrap' }}>N{n.id}</strong>
                  <span
                    className={`badge ${
                      !n.alive ? 'badge-coral' : n.role === 'LEADER' ? 'badge-accent' : 'badge-emerald'
                    }`}
                  >
                    {n.role}
                  </span>
                </div>
                <div className="mono muted" style={{ fontSize: 11.5, marginTop: 6 }}>
                  Term {n.term} {partitioned ? `• Side ${n.side}` : ''}
                </div>
                <div style={{ marginTop: 8 }}>
                  {n.log.map((item, i) => (
                    <span key={i} className="kv-chip fresh">
                      {item}
                    </span>
                  ))}
                </div>
                <div className="muted" style={{ fontSize: 10.5, marginTop: 6 }}>
                  (click to {n.alive ? 'kill' : 'revive'})
                </div>
              </button>
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="sim-log">
        {events.map((ev, i) => (
          <div key={i} className="sim-log-line">
            {ev}
          </div>
        ))}
      </div>
    </div>
  );
};
