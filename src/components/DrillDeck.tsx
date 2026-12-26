import React, { useState } from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { DrillQuestion } from '../data/types';
import { InlineCode } from './InlineCode';

interface Props {
  chapterId: number;
  drills: DrillQuestion[];
  answers: Record<string, number>;
  solvedIds: string[];
  onAnswer: (drillId: string, optionIdx: number, isCorrect: boolean) => void;
  onReset: (drillId: string) => void;
}

export const DrillDeck: React.FC<Props> = ({ chapterId, drills, answers, solvedIds, onAnswer, onReset }) => {
  const [activeIdx, setActiveIdx] = useState(0);

  const idx = Math.min(activeIdx, drills.length - 1);
  const drill = drills[idx];
  const selected = answers[drill.id];
  const hasAnswered = selected !== undefined;
  const isCorrect = hasAnswered && selected === drill.correctIndex;
  const chapterSolvedCount = drills.filter((d) => solvedIds.includes(d.id)).length;

  return (
    <section className="section card" id={`ch-${chapterId}-drills`} style={{ marginTop: 36 }}>
      <div className="card-title-row" style={{ flexWrap: 'wrap' }}>
        <div>
          <div className="section-label">
            Mastery Drills · {chapterSolvedCount}/{drills.length} Solved
          </div>
          <h2>Production Scale Scenarios</h2>
        </div>

        <div className="seg-group">
          {drills.map((d, i) => {
            const solved = solvedIds.includes(d.id);
            return (
              <button
                key={d.id}
                type="button"
                className={`seg-btn ${i === idx ? 'active' : ''}`}
                onClick={() => setActiveIdx(i)}
              >
                {solved ? '✓ ' : ''}0{i + 1}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <span className="badge" style={{ marginBottom: 8 }}>
          {drill.tag}
        </span>
        <p style={{ margin: '6px 0 0', fontSize: 14.8, lineHeight: 1.65 }}>
          <InlineCode text={drill.prompt} />
        </p>

        <div className="quiz-options">
          {drill.options.map((opt, optIdx) => {
            let cls = 'quiz-option';
            if (hasAnswered) {
              if (optIdx === selected && isCorrect) cls += ' selected-correct';
              else if (optIdx === selected && !isCorrect) cls += ' selected-wrong';
              else if (optIdx === drill.correctIndex) cls += ' reveal-correct';
            }
            return (
              <button
                key={optIdx}
                type="button"
                className={cls}
                disabled={hasAnswered}
                onClick={() => onAnswer(drill.id, optIdx, optIdx === drill.correctIndex)}
              >
                <span className="opt-letter">{String.fromCharCode(65 + optIdx)}</span>
                <span>
                  <InlineCode text={opt} />
                </span>
              </button>
            );
          })}
        </div>

        {hasAnswered && (
          <div className={`quiz-feedback ${isCorrect ? 'correct' : 'wrong'}`}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <strong>
                  {isCorrect ? (
                    <>
                      <CheckCircle2 size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                      Correct —
                    </>
                  ) : (
                    'Not quite —'
                  )}
                </strong>{' '}
                <InlineCode text={drill.explanation} />
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onReset(drill.id)} style={{ flexShrink: 0 }}>
                <RotateCcw size={13} /> Retry
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
