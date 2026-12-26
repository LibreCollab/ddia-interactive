import { ChapterData } from './types';
import { PART1_CHAPTERS } from './part1-lessons';
import { PART2_CHAPTERS } from './part2-lessons';
import { PART3_CHAPTERS } from './part3-lessons';

export type {
  PartName,
  TradeoffRow,
  DrillQuestion,
  DiagramNode,
  DiagramEdge,
  InteractiveDiagramSpec,
  LessonCallout,
  InlineCheckpoint,
  LessonSection,
  ChapterData,
} from './types';

export const CHAPTERS: ChapterData[] = [
  ...PART1_CHAPTERS,
  ...PART2_CHAPTERS,
  ...PART3_CHAPTERS,
];

export const TOTAL_DRILLS = CHAPTERS.reduce((acc, ch) => acc + ch.drills.length, 0);
