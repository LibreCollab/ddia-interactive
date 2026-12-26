export type PartName =
  | 'Part I: Foundations'
  | 'Part II: Distributed Data'
  | 'Part III: Derived Data';

export interface TradeoffRow {
  option: string;
  bestFor: string;
  tradeoff: string;
  examples: string;
}

export interface DrillQuestion {
  id: string;
  tag: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface DiagramNode {
  id: string;
  label: string;
  sublabel?: string;
  x: number; // 0..800 coordinate space
  y: number; // 0..260 coordinate space
  w?: number;
  h?: number;
  tone?: 'accent' | 'emerald' | 'amber' | 'coral' | 'violet' | 'neutral';
  detail: string;
  failureMode?: string;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
  tone?: 'accent' | 'emerald' | 'amber' | 'coral' | 'violet' | 'neutral';
  /** Optional curved arc Y-coordinate to route edges cleanly around intermediate nodes */
  arcY?: number;
}

export interface InteractiveDiagramSpec {
  title: string;
  caption: string;
  height?: number;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  walkthroughSteps?: {
    title: string;
    activeNodeIds: string[];
    explanation: string;
  }[];
}

export interface LessonCallout {
  kind: 'insight' | 'warning' | 'realworld';
  title: string;
  body: string;
}

export interface InlineCheckpoint {
  question: string;
  answer: string;
}

export interface LessonSection {
  id: string;
  heading: string;
  lead: string;
  paragraphs: string[];
  codeBlock?: {
    lang: string;
    title: string;
    code: string;
  };
  diagram?: InteractiveDiagramSpec;
  miniLabId?: 'index-zoo' | 'merkle-tree' | 'request-routing' | 'gap-locks' | 'vector-clocks' | 'flink-checkpoints';
  callout?: LessonCallout;
  checkpoint?: InlineCheckpoint;
}

export interface ChapterData {
  id: number;
  part: PartName;
  title: string;
  ed1Ref: string;
  readTime: string;
  priority: 'Core for Scale' | 'Essential' | 'Deep Dive';
  tagline: string;
  keywords: string[];
  objectives: string[];
  mentalModel: string[];
  scaleTrap: string;
  /** Index inside `sections` AFTER which the primary interactive simulator lab appears */
  simAfterSectionIndex: number;
  simTitle: string;
  simSubtitle: string;
  labExperiments: string[];
  sections: LessonSection[];
  tradeoffs: TradeoffRow[];
  drills: DrillQuestion[];
}
