import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FlaskConical,
  Globe,
  Lightbulb,
  Menu,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import { CHAPTERS, PartName, TOTAL_DRILLS, LessonSection } from './data/chapters';
import { SIMULATOR_MAP } from './simulators';
import { MINI_LAB_MAP } from './simulators/DeepMiniLabs';
import { CheatSheetModal } from './components/CheatSheetModal';
import { InlineCode } from './components/InlineCode';
import { InteractiveDiagram } from './components/InteractiveDiagram';
import { SectionCheckpoint } from './components/SectionCheckpoint';
import { DrillDeck } from './components/DrillDeck';

const STORAGE_KEY = 'ddia_studio_editorial_v4';

interface SavedState {
  completed: number[];
  drillAnswers: Record<string, number>;
  solvedDrills: string[];
  checkedExperiments: Record<string, boolean>;
  notes: Record<number, string>;
  activeChapterId: number;
  theme: 'light' | 'dark';
}

function loadState(): SavedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        completed: Array.isArray(parsed.completed) ? parsed.completed : [],
        drillAnswers: parsed.drillAnswers ?? {},
        solvedDrills: Array.isArray(parsed.solvedDrills) ? parsed.solvedDrills : [],
        checkedExperiments: parsed.checkedExperiments ?? {},
        notes: parsed.notes ?? {},
        activeChapterId: typeof parsed.activeChapterId === 'number' ? parsed.activeChapterId : 1,
        theme: parsed.theme === 'light' ? 'light' : 'dark',
      };
    }
    // Migrate saved study progress from v3/v2 while defaulting to Graphite Dark mode
    const prevRaw = localStorage.getItem('ddia_studio_editorial_v3') ?? localStorage.getItem('ddia_studio_textbook_v2');
    if (prevRaw) {
      const prev = JSON.parse(prevRaw);
      return {
        completed: Array.isArray(prev.completed) ? prev.completed : [],
        drillAnswers: prev.drillAnswers ?? {},
        solvedDrills: Array.isArray(prev.solvedDrills) ? prev.solvedDrills : [],
        checkedExperiments: prev.checkedExperiments ?? {},
        notes: prev.notes ?? {},
        activeChapterId: typeof prev.activeChapterId === 'number' ? prev.activeChapterId : 1,
        theme: 'dark',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    completed: [],
    drillAnswers: {},
    solvedDrills: [],
    checkedExperiments: {},
    notes: {},
    activeChapterId: 1,
    theme: 'dark',
  };
}

const PARTS: PartName[] = ['Part I: Foundations', 'Part II: Distributed Data', 'Part III: Derived Data'];

const LessonSectionView: React.FC<{ section: LessonSection }> = ({ section }) => {
  return (
    <article className="lesson-section" id={section.id}>
      <h2 className="lesson-heading">
        <InlineCode text={section.heading} />
      </h2>
      <p className="lesson-lead">
        <InlineCode text={section.lead} />
      </p>

      <div className="lesson-prose">
        {section.paragraphs.map((p, idx) => (
          <p key={idx}>
            <InlineCode text={p} />
          </p>
        ))}
      </div>

      {section.codeBlock && (
        <div className="code-panel">
          <div className="code-panel-head">
            <span>{section.codeBlock.title}</span>
            <span className="code-lang">{section.codeBlock.lang}</span>
          </div>
          <pre className="code-block" style={{ border: 'none', borderRadius: 0 }}>
            {section.codeBlock.code}
          </pre>
        </div>
      )}

      {section.diagram && <InteractiveDiagram spec={section.diagram} />}

      {section.miniLabId && MINI_LAB_MAP[section.miniLabId] && (() => {
        const MiniLab = MINI_LAB_MAP[section.miniLabId];
        return <MiniLab />;
      })()}

      {section.callout && (
        <aside className={`lesson-callout ${section.callout.kind}`}>
          <div className="lesson-callout-title">
            {section.callout.kind === 'realworld' ? (
              <Globe size={13} />
            ) : section.callout.kind === 'warning' ? (
              <AlertTriangle size={13} />
            ) : (
              <Lightbulb size={13} />
            )}
            <span>{section.callout.title}</span>
          </div>
          <p style={{ margin: 0 }}>
            <InlineCode text={section.callout.body} />
          </p>
        </aside>
      )}

      {section.checkpoint && <SectionCheckpoint checkpoint={section.checkpoint} />}
    </article>
  );
};

export default function App() {
  const [state, setState] = useState<SavedState>(loadState);
  const [search, setSearch] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [cheatSheetOpen, setCheatSheetOpen] = useState(false);
  const [experimentsOpen, setExperimentsOpen] = useState(true);
  const [activeAnchor, setActiveAnchor] = useState<string>('');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }, [state]);

  const activeChapter = useMemo(
    () => CHAPTERS.find((c) => c.id === state.activeChapterId) ?? CHAPTERS[0],
    [state.activeChapterId],
  );

  const preSimSections = useMemo(
    () => activeChapter.sections.slice(0, activeChapter.simAfterSectionIndex + 1),
    [activeChapter],
  );
  const postSimSections = useMemo(
    () => activeChapter.sections.slice(activeChapter.simAfterSectionIndex + 1),
    [activeChapter],
  );

  const tocEntries = useMemo(
    () => [
      ...preSimSections.map((s) => ({ id: s.id, label: s.heading, isLab: false })),
      { id: `ch-${activeChapter.id}-lab`, label: `Lab: ${activeChapter.simTitle}`, isLab: true },
      ...postSimSections.map((s) => ({ id: s.id, label: s.heading, isLab: false })),
      { id: `ch-${activeChapter.id}-synthesis`, label: 'Key Takeaways & Trade-Offs', isLab: false },
      { id: `ch-${activeChapter.id}-drills`, label: `Mastery Drills (${activeChapter.drills.length})`, isLab: false },
    ],
    [activeChapter, preSimSections, postSimSections],
  );

  // Live scroll-spy for right-hand "On This Page" TOC
  useEffect(() => {
    setActiveAnchor(tocEntries[0]?.id ?? '');
    const ids = tocEntries.map((t) => t.id);
    const elements = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0 || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveAnchor(visible[0].target.id);
        }
      },
      { rootMargin: '-12% 0px -65% 0px', threshold: 0.01 },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [tocEntries]);

  const filteredChapters = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CHAPTERS;
    return CHAPTERS.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.tagline.toLowerCase().includes(q) ||
        String(c.id) === q ||
        c.keywords.some((k) => k.toLowerCase().includes(q)) ||
        c.sections.some((s) => s.heading.toLowerCase().includes(q)),
    );
  }, [search]);

  const completedCount = state.completed.length;
  const solvedDrillCount = state.solvedDrills.length;

  const selectChapter = (id: number) => {
    setState((s) => ({ ...s, activeChapterId: id }));
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleCompleted = (id: number) => {
    setState((s) => ({
      ...s,
      completed: s.completed.includes(id) ? s.completed.filter((x) => x !== id) : [...s.completed, id],
    }));
  };

  const answerDrill = (drillId: string, optIdx: number, isCorrect: boolean) => {
    setState((s) => {
      if (s.drillAnswers[drillId] !== undefined) return s;
      const nextSolved = isCorrect && !s.solvedDrills.includes(drillId) ? [...s.solvedDrills, drillId] : s.solvedDrills;
      return {
        ...s,
        drillAnswers: { ...s.drillAnswers, [drillId]: optIdx },
        solvedDrills: nextSolved,
      };
    });
  };

  const resetDrill = (drillId: string) => {
    setState((s) => {
      const next = { ...s.drillAnswers };
      delete next[drillId];
      return { ...s, drillAnswers: next };
    });
  };

  const toggleExperiment = (expKey: string) => {
    setState((s) => ({
      ...s,
      checkedExperiments: { ...s.checkedExperiments, [expKey]: !s.checkedExperiments[expKey] },
    }));
  };

  const updateNote = (chapterId: number, text: string) => {
    setState((s) => ({
      ...s,
      notes: { ...s.notes, [chapterId]: text },
    }));
  };

  const scrollToAnchor = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      setActiveAnchor(id);
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const ActiveSimulator = SIMULATOR_MAP[activeChapter.id];
  const isCompleted = state.completed.includes(activeChapter.id);
  const expCheckedCount = activeChapter.labExperiments.filter(
    (_, idx) => !!state.checkedExperiments[`ch${activeChapter.id}-exp${idx}`],
  ).length;

  return (
    <div className="app-shell">
      {/* Left Book Navigation Rail */}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="brand">
            <div className="brand-title">DDIA Interactive</div>
            <div className="brand-sub">2nd Edition · 14 Chapters</div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setState((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))}
            title={state.theme === 'dark' ? 'Switch to Paper Light mode' : 'Switch to Graphite Dark mode'}
            aria-label="Toggle theme"
          >
            {state.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>
        </div>

        <div className="sidebar-progress">
          <div className="progress-row">
            <span>
              {completedCount}/{CHAPTERS.length} chapters
            </span>
            <span className="progress-count">
              {solvedDrillCount}/{TOTAL_DRILLS} drills
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${(completedCount / CHAPTERS.length) * 100}%` }} />
          </div>
        </div>

        <div className="search-wrap">
          <Search size={13} className="search-icon" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter chapters or topics…"
          />
        </div>

        <nav className="chapter-nav" aria-label="DDIA Chapters">
          {PARTS.map((part) => {
            const items = filteredChapters.filter((c) => c.part === part);
            if (items.length === 0) return null;
            return (
              <div key={part}>
                <div className="part-heading">{part}</div>
                {items.map((c) => {
                  const active = c.id === activeChapter.id;
                  const done = state.completed.includes(c.id);
                  const chSolved = c.drills.filter((d) => state.solvedDrills.includes(d.id)).length;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`nav-item ${active ? 'active' : ''} ${done ? 'completed' : ''}`}
                      onClick={() => selectChapter(c.id)}
                    >
                      <span className="nav-num">{String(c.id).padStart(2, '0')}</span>
                      <span className="nav-label">
                        <span>{c.title}</span>
                        {chSolved > 0 && (
                          <span className="nav-sub-meta">
                            {chSolved}/{c.drills.length} drills
                          </span>
                        )}
                      </span>
                      {done && <Check size={13} className="nav-check" />}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button type="button" className="sidebar-footer-btn" onClick={() => setCheatSheetOpen(true)}>
            <BookMarked size={13} /> Scale Cheat Sheet
          </button>
          <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
            {state.theme === 'light' ? 'Paper' : 'Graphite'}
          </span>
        </div>
      </aside>

      {/* Mobile Backdrop */}
      {sidebarOpen && <div className="mobile-backdrop" onClick={() => setSidebarOpen(false)} aria-hidden="true" />}

      {/* Main Reading & Workbench Area */}
      <main className="main-content">
        <div className="mobile-bar">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={(e) => {
              e.stopPropagation();
              setSidebarOpen((v) => !v);
            }}
          >
            <Menu size={15} /> Chapters
          </button>
          <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 600, fontSize: 15 }}>
            Ch. {activeChapter.id} — {activeChapter.title}
          </span>
        </div>

        <div className="editorial-grid">
          <div className="content-container">
            {/* Editorial Chapter Opener */}
            <header className="chapter-header">
              <div className="chapter-kicker">
                <span>{activeChapter.part}</span>
                <span className="kicker-sep">·</span>
                <span>Chapter {String(activeChapter.id).padStart(2, '0')}</span>
                <span className="kicker-sep">·</span>
                <span>{activeChapter.readTime} read</span>
                <span className="kicker-sep">·</span>
                <span>{activeChapter.ed1Ref}</span>
              </div>

              <h1 className="chapter-title">{activeChapter.title}</h1>
              <p className="chapter-tagline">
                <InlineCode text={activeChapter.tagline} />
              </p>

              <div className="chapter-header-actions">
                <button
                  type="button"
                  className={`btn btn-sm ${isCompleted ? 'btn-emerald' : 'btn-ghost'}`}
                  onClick={() => toggleCompleted(activeChapter.id)}
                >
                  <CheckCircle2 size={14} />
                  {isCompleted ? 'Completed' : 'Mark chapter read'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => scrollToAnchor(`ch-${activeChapter.id}-lab`)}
                >
                  Jump to interactive lab →
                </button>
              </div>
            </header>

            {/* Understated Editorial Preface Objectives */}
            <div className="preface-objectives">
              <div className="preface-label">In This Chapter</div>
              <ul className="preface-list">
                {activeChapter.objectives.map((obj, idx) => (
                  <li key={idx}>
                    <InlineCode text={obj} />
                  </li>
                ))}
              </ul>
            </div>

            {/* Flowing Textbook Sections BEFORE the Primary Interactive Lab */}
            <div className="textbook-flow">
              {preSimSections.map((section) => (
                <LessonSectionView key={section.id} section={section} />
              ))}
            </div>

            {/* Framed Interactive Simulator Workbench */}
            <section className="sim-card" id={`ch-${activeChapter.id}-lab`} style={{ marginTop: 40, marginBottom: 40 }}>
              <div className="sim-header">
                <div>
                  <div className="sim-kicker">Interactive Workbench · Ch. {String(activeChapter.id).padStart(2, '0')}</div>
                  <h2 className="sim-title">
                    <InlineCode text={activeChapter.simTitle} />
                  </h2>
                  <p className="muted" style={{ margin: '4px 0 0', fontSize: 13.5 }}>
                    <InlineCode text={activeChapter.simSubtitle} />
                  </p>
                </div>
              </div>

              <div className="sim-body" key={activeChapter.id}>
                {/* Collapsible Guided Experiments Strip */}
                <div className="experiments-box">
                  <button
                    type="button"
                    className="experiments-toggle"
                    onClick={() => setExperimentsOpen((v) => !v)}
                    aria-expanded={experimentsOpen}
                  >
                    <span className="experiments-title">
                      <FlaskConical size={13} />
                      Lab Walkthrough ({expCheckedCount}/{activeChapter.labExperiments.length})
                    </span>
                    {experimentsOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                  {experimentsOpen && (
                    <div className="experiments-list">
                      {activeChapter.labExperiments.map((exp, idx) => {
                        const key = `ch${activeChapter.id}-exp${idx}`;
                        const checked = !!state.checkedExperiments[key];
                        return (
                          <label key={key} className={`experiment-item ${checked ? 'done' : ''}`}>
                            <input type="checkbox" checked={checked} onChange={() => toggleExperiment(key)} />
                            <span>
                              <InlineCode text={exp} />
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {ActiveSimulator && <ActiveSimulator />}
              </div>
            </section>

            {/* Flowing Textbook Sections AFTER the Primary Interactive Lab */}
            {postSimSections.length > 0 && (
              <div className="textbook-flow">
                {postSimSections.map((section) => (
                  <LessonSectionView key={section.id} section={section} />
                ))}
              </div>
            )}

            <hr className="editorial-divider" />

            {/* Chapter Synthesis: Mental Model & 100x Scale Failure Mode */}
            <section className="section insight-grid" id={`ch-${activeChapter.id}-synthesis`}>
              <div>
                <div className="section-label">Chapter Synthesis</div>
                <h2 className="section-heading">Mental Model for Design Docs</h2>
                <ul className="bullet-list">
                  {activeChapter.mentalModel.map((pt, i) => (
                    <li key={i}>
                      <InlineCode text={pt} />
                    </li>
                  ))}
                </ul>
              </div>

              <div className="trap-box">
                <div>
                  <div className="trap-title">
                    <AlertTriangle size={13} /> Classic 100x Failure Mode
                  </div>
                  <p style={{ margin: 0, fontSize: 13.8, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                    <InlineCode text={activeChapter.scaleTrap} />
                  </p>
                </div>
                <div style={{ marginTop: 14, display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {activeChapter.keywords.slice(0, 5).map((kw) => (
                    <span key={kw} className="badge">
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            {/* Booktabs-Style Trade-Off Matrix */}
            <section className="section" style={{ marginTop: 36 }}>
              <div className="section-label">Architectural Decision Matrix</div>
              <h2 className="section-heading">Trade-Offs at a Glance</h2>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Approach</th>
                      <th>Best For</th>
                      <th>Trade-Off / Failure Mode</th>
                      <th>Real-World Systems</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeChapter.tradeoffs.map((row) => (
                      <tr key={row.option}>
                        <td data-label="Approach">
                          <strong>
                            <InlineCode text={row.option} />
                          </strong>
                        </td>
                        <td data-label="Best For">
                          <InlineCode text={row.bestFor} />
                        </td>
                        <td data-label="Trade-Off / Failure Mode">
                          <InlineCode text={row.tradeoff} />
                        </td>
                        <td data-label="Real-World Systems" className="muted">
                          <InlineCode text={row.examples} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Multi-Question Mastery Drills */}
            <DrillDeck
              key={activeChapter.id}
              chapterId={activeChapter.id}
              drills={activeChapter.drills}
              answers={state.drillAnswers}
              solvedIds={state.solvedDrills}
              onAnswer={answerDrill}
              onReset={resetDrill}
            />

            {/* Personal Engineering Margin Notes */}
            <section className="section" style={{ marginTop: 36 }}>
              <div className="section-label">Field Notes</div>
              <h2 className="section-heading">Notes for Your Production Systems</h2>
              <p className="muted" style={{ margin: '-6px 0 6px', fontSize: 13.5 }}>
                Persisted locally in your browser—map this chapter’s trade-offs directly to your current services.
              </p>
              <textarea
                className="notes-area"
                value={state.notes[activeChapter.id] ?? ''}
                onChange={(e) => updateNote(activeChapter.id, e.target.value)}
                placeholder={`Where could Chapter ${activeChapter.id}'s failure mode surface in your system at 10x traffic?`}
              />
            </section>

            {/* Footer Chapter Pagination */}
            <footer className="chapter-footer">
              <button
                type="button"
                className="btn"
                disabled={activeChapter.id === 1}
                onClick={() => selectChapter(activeChapter.id - 1)}
              >
                <ChevronLeft size={15} /> Previous Chapter
              </button>
              <span className="muted mono" style={{ fontSize: 12 }}>
                {String(activeChapter.id).padStart(2, '0')} / {CHAPTERS.length}
              </span>
              <button
                type="button"
                className="btn btn-primary"
                disabled={activeChapter.id === CHAPTERS.length}
                onClick={() => selectChapter(activeChapter.id + 1)}
              >
                Next Chapter <ChevronRight size={15} />
              </button>
            </footer>
          </div>

          {/* Sticky Right-Hand Margin TOC (Desktop >= 1260px) */}
          <aside className="right-toc" aria-label="On this page">
            <div className="right-toc-label">On this page</div>
            <div className="right-toc-list">
              {tocEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={`right-toc-link ${activeAnchor === entry.id ? 'active' : ''} ${entry.isLab ? 'toc-lab' : ''}`}
                  onClick={() => scrollToAnchor(entry.id)}
                >
                  <InlineCode text={entry.label} />
                </button>
              ))}
            </div>
            <div className="right-toc-meta">
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                {activeChapter.priority}
              </div>
              <button
                type="button"
                className="sidebar-footer-btn"
                onClick={() => toggleCompleted(activeChapter.id)}
                style={{ justifyContent: 'center' }}
              >
                {isCompleted ? '✓ Chapter Read' : 'Mark Read'}
              </button>
            </div>
          </aside>
        </div>
      </main>

      <CheatSheetModal open={cheatSheetOpen} onClose={() => setCheatSheetOpen(false)} />
    </div>
  );
}
