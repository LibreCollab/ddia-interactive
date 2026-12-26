import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { InlineCheckpoint } from '../data/types';
import { InlineCode } from './InlineCode';

export const SectionCheckpoint: React.FC<{ checkpoint: InlineCheckpoint }> = ({ checkpoint }) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="checkpoint-box">
      <button type="button" className="checkpoint-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span style={{ textAlign: 'left' }}>
          <span className="checkpoint-kicker">Check your intuition</span>
          <InlineCode text={checkpoint.question} />
        </span>
        {open ? <ChevronUp size={15} style={{ flexShrink: 0 }} /> : <ChevronDown size={15} style={{ flexShrink: 0 }} />}
      </button>
      {open && (
        <div className="checkpoint-answer">
          <InlineCode text={checkpoint.answer} />
        </div>
      )}
    </div>
  );
};
