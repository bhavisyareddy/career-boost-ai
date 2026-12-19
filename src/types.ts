export type ThemePreference = 'light' | 'dark' | 'system';

export type CareerCategory = 'Government' | 'Entrance' | 'Private' | 'Hybrid';

export type DifficultyLevel = 'Easy' | 'Moderate' | 'Hard';

export type MockMode = 'topic' | 'full' | 'weak_retry';

export type MasteryRating = 'Beginner' | 'Intermediate' | 'Advanced';

export type AppView =
  | 'dashboard'
  | 'discover'
  | 'roadmap'
  | 'exams'
  | 'papers'
  | 'mock-tests';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  educationLevel?: string;
  interests?: string;
  favoriteSubjects?: string;
  strengths?: string;
  activeCareerId?: string;
  activeCareerTitle?: string;
  activeExamName?: string;
  themePreference: ThemePreference;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CareerSuggestion {
  title: string;
  category: CareerCategory;
  reason: string;
  primaryExams: string[];
  typicalTimeline: string;
}

export interface RoadmapStep {
  id: string;
  order: number;
  title: string;
  duration: string;
  examNeeded: string;
  milestoneType: 'education' | 'exam' | 'skill' | 'internship' | 'job';
  description: string;
}

export interface BackupPath {
  title: string;
  triggerCondition: string;
  description: string;
  steps: Array<{
    title: string;
    duration: string;
    examNeeded: string;
    description: string;
  }>;
}

export interface CareerRoadmap {
  id: string;
  uid: string;
  title: string;
  category: CareerCategory;
  reason: string;
  primaryExams: string[];
  steps: RoadmapStep[];
  planB: BackupPath;
  planC: BackupPath;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExamDeadlineItem {
  label: string;
  dateText: string;
  isoDate: string;
  statusNote: string;
}

export interface SyllabusSubject {
  subjectName: string;
  topics: string[];
}

export interface GroundedSource {
  title: string;
  url: string;
}

export interface ExamOverview {
  eligibility: string;
  pattern: string;
  markingScheme: string;
  ageLimit: string;
  attemptLimit: string;
  officialWebsite: string;
  officialPapersUrl: string;
  dateConfidenceNote: string;
}

export interface ExamPrepDoc {
  examSlug: string;
  examName: string;
  category: string;
  overview: ExamOverview;
  deadlines: ExamDeadlineItem[];
  syllabus: SyllabusSubject[];
  sources: GroundedSource[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudyNoteDoc {
  id: string;
  examSlug: string;
  examName: string;
  subject: string;
  topic: string;
  content: string;
  keyPoints: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaperQuestion {
  id: string;
  subject: string;
  topic: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: DifficultyLevel;
}

export interface PreviousPaperSetDoc {
  id: string;
  examSlug: string;
  examName: string;
  year: string;
  officialSourceUrl: string;
  questions: PaperQuestion[];
  createdAt?: unknown;
}

export interface MockQuestion {
  id: string;
  subject: string;
  topic: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  studyTip: string;
}

export interface MockQuestionSummary {
  question: string;
  subject: string;
  topic: string;
  options: string[];
  correctIndex: number;
  userIndex: number | null;
  explanation: string;
  studyTip: string;
}

export interface MockAttemptDoc {
  id: string;
  examSlug: string;
  examName: string;
  subject: string;
  topic: string;
  mode: MockMode;
  difficulty: DifficultyLevel;
  questionCount: number;
  score: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  accuracy: number;
  timeTakenSec: number;
  levelRating: MasteryRating;
  strongTopics: string[];
  weakTopics: string[];
  nextStudyTip: string;
  questionsSummary: MockQuestionSummary[];
  createdAtMs: number;
}

export interface TopicProgressDoc {
  id: string;
  examSlug: string;
  examName: string;
  subject: string;
  topic: string;
  completed: boolean;
}

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  attachmentName: string;
  careerContext: string;
  examContext: string;
  createdAtMs: number;
}

export interface MockLaunchPreset {
  examName: string;
  subject?: string;
  topic?: string;
  mode?: MockMode;
  weakTopics?: string[];
  autoStart?: boolean;
}
