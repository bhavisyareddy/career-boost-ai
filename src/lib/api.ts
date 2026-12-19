import type {
  BackupPath,
  CareerCategory,
  CareerSuggestion,
  DifficultyLevel,
  ExamPrepDoc,
  MockMode,
  MockQuestion,
  PaperQuestion,
  RoadmapStep,
} from '../types';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    throw new Error('Unexpected response from server. Please try again.');
  }
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Request failed. Please retry.');
  }
  return data as T;
}

export async function apiSuggestCareers(input: {
  educationLevel: string;
  interests: string;
  favoriteSubjects: string;
  strengths: string;
  customGoal: string;
}): Promise<CareerSuggestion[]> {
  const data = await postJson<{ suggestions: CareerSuggestion[] }>('/api/ai/suggest-careers', input);
  return data.suggestions ?? [];
}

export async function apiGenerateRoadmap(input: {
  careerTitle: string;
  category: CareerCategory;
  educationLevel: string;
  reason: string;
}): Promise<{
  primaryExams: string[];
  steps: RoadmapStep[];
  planB: BackupPath;
  planC: BackupPath;
}> {
  return postJson('/api/ai/generate-roadmap', input);
}

export async function apiFetchExamDetails(examName: string): Promise<ExamPrepDoc> {
  return postJson<ExamPrepDoc>('/api/ai/exam-details', { examName });
}

export async function apiGenerateStudyNotes(input: {
  examName: string;
  subject: string;
  topic: string;
}): Promise<{ content: string; keyPoints: string[] }> {
  return postJson('/api/ai/study-notes', input);
}

export async function apiGeneratePreviousPaper(input: {
  examName: string;
  year: string;
  officialSourceUrl: string;
}): Promise<{
  examName: string;
  year: string;
  officialSourceUrl: string;
  questions: PaperQuestion[];
}> {
  return postJson('/api/ai/previous-papers', input);
}

export async function apiGenerateMockTest(input: {
  examName: string;
  subject: string;
  topic: string;
  mode: MockMode;
  difficulty: DifficultyLevel;
  questionCount: number;
  weakTopics?: string[];
  syllabusTopics?: string[];
}): Promise<MockQuestion[]> {
  const data = await postJson<{ questions: MockQuestion[] }>('/api/ai/mock-test', input);
  return data.questions ?? [];
}

export async function apiAskDoubtAssistant(input: {
  question: string;
  attachment: { mimeType: string; base64Data: string; fileName: string } | null;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  careerContext: string;
  examContext: string;
}): Promise<string> {
  const data = await postJson<{ reply: string }>('/api/ai/doubt-assistant', input);
  return data.reply;
}
