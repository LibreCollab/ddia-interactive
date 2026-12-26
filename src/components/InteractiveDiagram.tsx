import React, { useState } from 'react';
import { InteractiveDiagramSpec, DiagramNode, DiagramEdge } from '../data/types';
import { InlineCode } from './InlineCode';

const TONE_STROKE: Record<NonNullable<DiagramNode['tone']>, string> = {
  accent: 'var(--accent)',
  emerald: 'var(--emerald)',
  amber: 'var(--amber)',
  coral: 'var(--coral)',
  violet: 'var(--violet)',
  neutral: 'var(--border-strong)',
};

const TONE_FILL: Record<NonNullable<DiagramNode['tone']>, string> = {
  accent: 'var(--accent-soft)',
  emerald: 'var(--emerald-soft)',
  amber: 'var(--amber-soft)',
  coral: 'var(--coral-soft)',
  violet: 'var(--violet-soft)',
  neutral: 'var(--bg-card)',
};

function computeEdgeGeometry(e: DiagramEdge, nodeMap: Map<string, DiagramNode>) {
  const a = nodeMap.get(e.from);
  const b = nodeMap.get(e.to);
  if (!a || !b) return null;
  const aw = a.w ?? 148;
  const ah = a.h ?? 56;
  const bw = b.w ?? 148;
  const bh = b.h ?? 56;
  const ax = a.x + aw / 2;
  const ay = a.y + ah / 2;
  const bx = b.x + bw / 2;
  const by = b.y + bh / 2;

  if (e.arcY !== undefined) {
    const startY = e.arcY > ay ? a.y + ah : a.y;
    const endY = e.arcY > by ? b.y + bh + 4 : b.y - 4;
    const cx = (ax + bx) / 2;
    const cy = e.arcY;
    // Midpoint on quadratic Bezier at t=0.5: 0.25*P0 + 0.5*C + 0.25*P1
    const mx = 0.25 * ax + 0.5 * cx + 0.25 * bx;
    const my = 0.25 * startY + 0.5 * cy + 0.25 * endY;
    return {
      pathD: `M ${ax} ${startY} Q ${cx} ${cy} ${bx} ${endY}`,
      mx,
      my,
    };
  }

  const dx = bx - ax;
  const dy = by - ay;
  const horiz = Math.abs(dx) >= Math.abs(dy);
  const x1 = horiz ? (dx > 0 ? a.x + aw : a.x) : ax;
  const y1 = horiz ? ay : dy > 0 ? a.y + ah : a.y;
  const x2 = horiz ? (dx > 0 ? b.x - 4 : b.x + bw + 4) : bx;
  const y2 = horiz ? by : dy > 0 ? b.y - 4 : b.y + bh + 4;
  return {
    pathD: `M ${x1} ${y1} L ${x2} ${y2}`,
    mx: (x1 + x2) / 2,
    my: (y1 + y2) / 2,
  };
}

export const InteractiveDiagram: React.FC<{ spec: InteractiveDiagramSpec }> = ({ spec }) => {
  const [selectedNodeId, setSelectedNodeId] = useState<string>(spec.nodes[0]?.id ?? '');
  const [stepIdx, setStepIdx] = useState<number | null>(spec.walkthroughSteps?.length ? 0 : null);

  const height = spec.height ?? 240;
  const nodeMap = new Map(spec.nodes.map((n) => [n.id, n]));
  const activeStep = stepIdx !== null && spec.walkthroughSteps ? spec.walkthroughSteps[stepIdx] : null;
  const selectedNode = nodeMap.get(selectedNodeId);

  const isHighlighted = (id: string) => {
    if (activeStep) return activeStep.activeNodeIds.includes(id);
    return id === selectedNodeId;
  };

  return (
    <div className="diagram-card">
      <div className="diagram-head">
        <div>
          <div className="diagram-title">
            <InlineCode text={spec.title} />
          </div>
          <div className="muted" style={{ fontSize: 12.5 }}>
            <InlineCode text={spec.caption} />
          </div>
        </div>
        {spec.walkthroughSteps && spec.walkthroughSteps.length > 0 && (
          <div className="diagram-stepper">
            <button
              type="button"
              className={`btn btn-sm ${stepIdx === null ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setStepIdx(null)}
            >
              Inspect Nodes
            </button>
            {spec.walkthroughSteps.map((s, idx) => (
              <button
                key={idx}
                type="button"
                className={`btn btn-sm ${stepIdx === idx ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => {
                  setStepIdx(idx);
                  if (s.activeNodeIds[0]) setSelectedNodeId(s.activeNodeIds[0]);
                }}
              >
                Step {idx + 1}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="diagram-svg-wrap">
        <svg viewBox={`0 0 880 ${height}`} width="100%" style={{ display: 'block', minWidth: 620 }}>
          <defs>
            <marker id="ddia-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--text-dim)" />
            </marker>
            <marker id="ddia-arrow-accent" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--accent)" />
            </marker>
          </defs>

          {/* Edge Paths */}
          {spec.edges.map((e, idx) => {
            const geom = computeEdgeGeometry(e, nodeMap);
            if (!geom) return null;
            const activeEdge = isHighlighted(e.from) || isHighlighted(e.to);
            const stroke = activeEdge
              ? e.tone
                ? TONE_STROKE[e.tone]
                : 'var(--accent)'
              : 'var(--border-strong)';

            return (
              <path
                key={`line-${idx}`}
                d={geom.pathD}
                fill="none"
                stroke={stroke}
                strokeWidth={activeEdge ? 2.1 : 1.4}
                strokeDasharray={e.dashed ? '5 4' : undefined}
                markerEnd={activeEdge ? 'url(#ddia-arrow-accent)' : 'url(#ddia-arrow)'}
                opacity={activeEdge ? 0.95 : 0.65}
              />
            );
          })}

          {/* Clickable Nodes */}
          {spec.nodes.map((n) => {
            const w = n.w ?? 148;
            const h = n.h ?? 56;
            const tone = n.tone ?? 'neutral';
            const highlighted = isHighlighted(n.id);
            return (
              <g
                key={n.id}
                role="button"
                tabIndex={0}
                style={{ cursor: 'pointer', outline: 'none' }}
                onClick={() => {
                  setStepIdx(null);
                  setSelectedNodeId(n.id);
                }}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    setStepIdx(null);
                    setSelectedNodeId(n.id);
                  }
                }}
              >
                <rect
                  x={n.x}
                  y={n.y}
                  width={w}
                  height={h}
                  rx={9}
                  fill={highlighted ? TONE_FILL[tone] : 'var(--bg-card)'}
                  stroke={highlighted ? TONE_STROKE[tone] : 'var(--border-strong)'}
                  strokeWidth={highlighted ? 2.2 : 1.2}
                />
                <text
                  x={n.x + w / 2}
                  y={n.y + (n.sublabel ? Math.round(h / 2) - 4 : Math.round(h / 2) + 4)}
                  textAnchor="middle"
                  fill="var(--text)"
                  fontSize="12"
                  fontWeight="700"
                >
                  {n.label}
                </text>
                {n.sublabel && (
                  <text
                    x={n.x + w / 2}
                    y={n.y + Math.round(h / 2) + 14}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                  >
                    {n.sublabel}
                  </text>
                )}
              </g>
            );
          })}

          {/* Edge Label Pills (centered in open gaps, never clipped) */}
          {spec.edges.map((e, idx) => {
            if (!e.label) return null;
            const geom = computeEdgeGeometry(e, nodeMap);
            if (!geom) return null;
            const activeEdge = isHighlighted(e.from) || isHighlighted(e.to);
            const pillW = Math.max(36, e.label.length * 5.9 + 10);
            return (
              <g key={`lbl-${idx}`} style={{ pointerEvents: 'none' }}>
                <rect
                  x={geom.mx - pillW / 2}
                  y={geom.my - 8.5}
                  width={pillW}
                  height={16}
                  rx={4}
                  fill="var(--bg-canvas)"
                  stroke={activeEdge ? 'var(--border-strong)' : 'var(--border)'}
                  strokeWidth={0.9}
                />
                <text
                  x={geom.mx}
                  y={geom.my + 2.8}
                  textAnchor="middle"
                  fill={activeEdge ? 'var(--text)' : 'var(--text-muted)'}
                  fontSize="9.4"
                  fontFamily="var(--font-mono)"
                >
                  {e.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Inspector / Walkthrough Readout */}
      <div className="diagram-inspector">
        {activeStep ? (
          <div>
            <div className="diagram-inspector-label">
              Walkthrough Step {(stepIdx ?? 0) + 1} of {spec.walkthroughSteps!.length}: {activeStep.title}
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 13.5 }}>
              <InlineCode text={activeStep.explanation} />
            </p>
          </div>
        ) : selectedNode ? (
          <div>
            <div className="diagram-inspector-label">
              Component Inspector — {selectedNode.label} {selectedNode.sublabel ? `(${selectedNode.sublabel})` : ''}
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 13.5 }}>
              <InlineCode text={selectedNode.detail} />
            </p>
            {selectedNode.failureMode && (
              <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--coral)' }}>
                <strong>At 100x scale failure mode:</strong> <InlineCode text={selectedNode.failureMode} />
              </p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};
