import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { InlineCode } from './InlineCode';

interface Props {
  open: boolean;
  onClose: () => void;
}

export const CheatSheetModal: React.FC<Props> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="csTitle">
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="csTitle">Massive-Scale Numbers &amp; Architecture Cheat Sheet</h2>
            <p className="muted">
              Fast landmarks for design docs, capacity planning, and connecting DDIA theory to production systems.
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close cheat sheet">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="section">
            <div className="section-label">Latency Numbers Every Engineer Should Know</div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Operation</th>
                    <th>Typical Latency</th>
                    <th>Architectural Takeaway</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td data-label="Operation">L1/L2 Cache / RAM access</td>
                    <td data-label="Typical Latency" className="mono" style={{ whiteSpace: 'nowrap' }}>1 ns – 100 ns</td>
                    <td data-label="Architectural Takeaway">In-memory structures (MemTables, Bloom filters) are ~1,000x faster than NVMe</td>
                  </tr>
                  <tr>
                    <td data-label="Operation">NVMe SSD random 4KB read</td>
                    <td data-label="Typical Latency" className="mono" style={{ whiteSpace: 'nowrap' }}>~50 – 150 µs</td>
                    <td data-label="Architectural Takeaway">Sequential I/O &amp; batching still beat random seeks at extreme write rates</td>
                  </tr>
                  <tr>
                    <td data-label="Operation">Same-AZ network RTT (Redis / DB)</td>
                    <td data-label="Typical Latency" className="mono" style={{ whiteSpace: 'nowrap' }}>0.3 – 1 ms</td>
                    <td data-label="Architectural Takeaway">Avoid N+1 queries; 50 sequential RPCs = 50ms before any real work happens</td>
                  </tr>
                  <tr>
                    <td data-label="Operation">Cross-AZ RTT (same region)</td>
                    <td data-label="Typical Latency" className="mono" style={{ whiteSpace: 'nowrap' }}>1 – 3 ms</td>
                    <td data-label="Architectural Takeaway">Sync quorum (Raft / semi-sync) across 3 AZs adds ~2–4ms per write</td>
                  </tr>
                  <tr>
                    <td data-label="Operation">Cross-continent RTT (US ↔ EU)</td>
                    <td data-label="Typical Latency" className="mono" style={{ whiteSpace: 'nowrap' }}>70 – 150 ms</td>
                    <td data-label="Architectural Takeaway">Never put cross-region sync locks in a low-latency user write path</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="section">
            <div className="section-label">Quick Capacity Math Landmarks</div>
            <div className="metrics-row">
              <div className="metric-box">
                <div className="metric-label">1 Day in Seconds</div>
                <div className="metric-val info">86,400 ≈ 10⁵</div>
              </div>
              <div className="metric-box">
                <div className="metric-label">100M req/day</div>
                <div className="metric-val info">~1,150 QPS avg</div>
              </div>
              <div className="metric-box">
                <div className="metric-label">Peak vs Avg Traffic</div>
                <div className="metric-val warn">3x – 5x burst</div>
              </div>
              <div className="metric-box">
                <div className="metric-label">10k QPS × 1KB</div>
                <div className="metric-val good">~860 GB/day</div>
              </div>
            </div>
          </div>

          <div className="section" style={{ marginBottom: 0 }}>
            <div className="section-label">Quick Pattern Picker</div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Scale Bottleneck</th>
                    <th>First Tool to Reach For</th>
                    <th style={{ whiteSpace: 'nowrap' }}>Chapter</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td data-label="Scale Bottleneck">Heavy writes saturating B-Tree random IOPS</td>
                    <td data-label="First Tool to Reach For">LSM-Tree store (Cassandra / RocksDB / Pebble) or append-only log</td>
                    <td data-label="DDIA Chapter" className="mono" style={{ whiteSpace: 'nowrap' }}>Ch. 4</td>
                  </tr>
                  <tr>
                    <td data-label="Scale Bottleneck">Read-heavy traffic hammering Primary DB</td>
                    <td data-label="First Tool to Reach For">Cache (with jitter/singleflight) + Read Replicas (mind read-your-writes!)</td>
                    <td data-label="DDIA Chapter" className="mono" style={{ whiteSpace: 'nowrap' }}>Ch. 6</td>
                  </tr>
                  <tr>
                    <td data-label="Scale Bottleneck">Single hot tenant / celebrity melting 1 shard</td>
                    <td data-label="First Tool to Reach For">
                      <InlineCode text="Key salting (`key#0..N`) + CDN / read-through cache" />
                    </td>
                    <td data-label="DDIA Chapter" className="mono" style={{ whiteSpace: 'nowrap' }}>Ch. 7</td>
                  </tr>
                  <tr>
                    <td data-label="Scale Bottleneck">Double-booking / balance invariants breaking under load</td>
                    <td data-label="First Tool to Reach For">
                      <InlineCode text="`SELECT ... FOR UPDATE`, unique constraints, or `SERIALIZABLE`" />
                    </td>
                    <td data-label="DDIA Chapter" className="mono" style={{ whiteSpace: 'nowrap' }}>Ch. 8</td>
                  </tr>
                  <tr>
                    <td data-label="Scale Bottleneck">DB, Redis, and Elasticsearch drifting out of sync</td>
                    <td data-label="First Tool to Reach For">Replace dual writes with CDC (Debezium) or Transactional Outbox + Kafka</td>
                    <td data-label="DDIA Chapter" className="mono" style={{ whiteSpace: 'nowrap' }}>Ch. 12–13</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
