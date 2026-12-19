import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  CareerRoadmap,
  ChatMessageItem,
  ExamPrepDoc,
  MockAttemptDoc,
  PreviousPaperSetDoc,
  StudyNoteDoc,
  ThemePreference,
  TopicProgressDoc,
  UserProfile,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function slugify(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);
  return cleaned || 'item';
}

export function makeNoteId(examSlug: string, subject: string, topic: string): string {
  return `${slugify(examSlug).slice(0, 32)}_${slugify(subject).slice(0, 32)}_${slugify(topic).slice(0, 48)}`.slice(0, 120);
}

export function makeTopicKey(examSlug: string, subject: string, topic: string): string {
  return makeNoteId(examSlug, subject, topic);
}

export function makePaperId(examSlug: string, year: string): string {
  return `${slugify(examSlug).slice(0, 80)}_${slugify(year).slice(0, 16)}`.slice(0, 120);
}

function clampStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').slice(0, maxLen);
}

function tsToMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const s = Number((value as { seconds?: number }).seconds);
    return Number.isFinite(s) ? s * 1000 : Date.now();
  }
  return Date.now();
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

// ---------- Profile ----------
export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}/profile/main`;
  const ref = doc(db, 'users', user.uid, 'profile', 'main');
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const storedTheme =
      typeof window !== 'undefined' && window.localStorage.getItem('pathfinder_theme') === 'dark'
        ? 'dark'
        : 'light';
    const payload = {
      uid: user.uid,
      displayName: clampStr(user.displayName || 'Student', 120),
      email: clampStr(user.email || '', 180),
      educationLevel: '',
      interests: '',
      favoriteSubjects: '',
      strengths: '',
      activeCareerId: '',
      activeCareerTitle: '',
      activeExamName: '',
      themePreference: storedTheme as ThemePreference,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      ...payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileFields(
  uid: string,
  fields: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'educationLevel'
      | 'interests'
      | 'favoriteSubjects'
      | 'strengths'
      | 'activeCareerId'
      | 'activeCareerTitle'
      | 'activeExamName'
      | 'themePreference'
    >
  >
): Promise<void> {
  const path = `users/${uid}/profile/main`;
  const ref = doc(db, 'users', uid, 'profile', 'main');
  const sanitized: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (fields.displayName !== undefined) sanitized.displayName = clampStr(fields.displayName, 120);
  if (fields.educationLevel !== undefined) sanitized.educationLevel = clampStr(fields.educationLevel, 120);
  if (fields.interests !== undefined) sanitized.interests = clampStr(fields.interests, 600);
  if (fields.favoriteSubjects !== undefined) sanitized.favoriteSubjects = clampStr(fields.favoriteSubjects, 400);
  if (fields.strengths !== undefined) sanitized.strengths = clampStr(fields.strengths, 400);
  if (fields.activeCareerId !== undefined) sanitized.activeCareerId = clampStr(fields.activeCareerId, 128);
  if (fields.activeCareerTitle !== undefined) sanitized.activeCareerTitle = clampStr(fields.activeCareerTitle, 160);
  if (fields.activeExamName !== undefined) sanitized.activeExamName = clampStr(fields.activeExamName, 160);
  if (fields.themePreference !== undefined) sanitized.themePreference = fields.themePreference;
  try {
    await updateDoc(ref, sanitized);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------- Career Roadmaps ----------
export async function listCareerRoadmaps(uid: string): Promise<CareerRoadmap[]> {
  const path = `users/${uid}/careers`;
  try {
    const q = query(collection(db, 'users', uid, 'careers'), orderBy('updatedAt', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CareerRoadmap, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCareerRoadmap(
  uid: string,
  careerId: string,
  roadmap: Omit<CareerRoadmap, 'id' | 'uid' | 'createdAt' | 'updatedAt'>
): Promise<CareerRoadmap> {
  const safeId = slugify(careerId).slice(0, 100);
  const path = `users/${uid}/careers/${safeId}`;
  const ref = doc(db, 'users', uid, 'careers', safeId);
  try {
    const existingSnap = await getDoc(ref);
    const payload = {
      uid,
      title: clampStr(roadmap.title, 160),
      category: roadmap.category,
      reason: clampStr(roadmap.reason, 1000),
      primaryExams: (roadmap.primaryExams ?? []).slice(0, 15).map((e) => clampStr(e, 140)),
      steps: (roadmap.steps ?? []).slice(0, 20),
      planB: roadmap.planB,
      planC: roadmap.planC,
      updatedAt: serverTimestamp(),
      ...(existingSnap.exists() ? {} : { createdAt: serverTimestamp() }),
    };
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        title: payload.title,
        category: payload.category,
        reason: payload.reason,
        primaryExams: payload.primaryExams,
        steps: payload.steps,
        planB: payload.planB,
        planC: payload.planC,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, payload);
    }
    return {
      id: safeId,
      uid,
      title: payload.title,
      category: payload.category,
      reason: payload.reason,
      primaryExams: payload.primaryExams,
      steps: payload.steps,
      planB: payload.planB,
      planC: payload.planC,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCareerRoadmap(uid: string, careerId: string): Promise<void> {
  const path = `users/${uid}/careers/${careerId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'careers', careerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Cached Exams & Syllabus ----------
export async function listCachedExams(uid: string): Promise<ExamPrepDoc[]> {
  const path = `users/${uid}/exams`;
  try {
    const q = query(collection(db, 'users', uid, 'exams'), orderBy('updatedAt', 'desc'), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ExamPrepDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getCachedExam(uid: string, examName: string): Promise<ExamPrepDoc | null> {
  const slug = slugify(examName);
  const path = `users/${uid}/exams/${slug}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'exams', slug));
    return snap.exists() ? (snap.data() as ExamPrepDoc) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCachedExam(uid: string, exam: ExamPrepDoc): Promise<ExamPrepDoc> {
  const slug = slugify(exam.examSlug || exam.examName);
  const path = `users/${uid}/exams/${slug}`;
  const ref = doc(db, 'users', uid, 'exams', slug);
  try {
    const existingSnap = await getDoc(ref);
    const data = {
      uid,
      examSlug: slug,
      examName: clampStr(exam.examName, 160),
      category: clampStr(exam.category || 'Exam', 80),
      overview: exam.overview,
      deadlines: (exam.deadlines ?? []).slice(0, 15),
      syllabus: (exam.syllabus ?? []).slice(0, 20),
      sources: (exam.sources ?? []).slice(0, 20),
      updatedAt: serverTimestamp(),
      ...(existingSnap.exists() ? {} : { createdAt: serverTimestamp() }),
    };
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        examName: data.examName,
        category: data.category,
        overview: data.overview,
        deadlines: data.deadlines,
        syllabus: data.syllabus,
        sources: data.sources,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, data);
    }
    return {
      ...exam,
      examSlug: slug,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Cached Study Notes ----------
export async function getCachedStudyNote(
  uid: string,
  examName: string,
  subject: string,
  topic: string
): Promise<StudyNoteDoc | null> {
  const examSlug = slugify(examName);
  const noteId = makeNoteId(examSlug, subject, topic);
  const path = `users/${uid}/notes/${noteId}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'notes', noteId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<StudyNoteDoc, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCachedStudyNote(
  uid: string,
  note: Omit<StudyNoteDoc, 'id' | 'createdAt' | 'updatedAt'>
): Promise<StudyNoteDoc> {
  const examSlug = slugify(note.examSlug || note.examName);
  const noteId = makeNoteId(examSlug, note.subject, note.topic);
  const path = `users/${uid}/notes/${noteId}`;
  const ref = doc(db, 'users', uid, 'notes', noteId);
  try {
    const existingSnap = await getDoc(ref);
    const content = clampStr(note.content, 39000);
    const keyPoints = (note.keyPoints ?? []).slice(0, 15).map((k) => clampStr(k, 400));
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        content,
        keyPoints,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        examSlug,
        examName: clampStr(note.examName, 160),
        subject: clampStr(note.subject, 160),
        topic: clampStr(note.topic, 200),
        content,
        keyPoints,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: noteId,
      examSlug,
      examName: note.examName,
      subject: note.subject,
      topic: note.topic,
      content,
      keyPoints,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Cached Previous Year Papers ----------
export async function getCachedPaper(
  uid: string,
  examName: string,
  year: string
): Promise<PreviousPaperSetDoc | null> {
  const examSlug = slugify(examName);
  const paperId = makePaperId(examSlug, year);
  const path = `users/${uid}/papers/${paperId}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'papers', paperId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<PreviousPaperSetDoc, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCachedPaper(
  uid: string,
  paper: Omit<PreviousPaperSetDoc, 'id' | 'createdAt'>
): Promise<PreviousPaperSetDoc> {
  const examSlug = slugify(paper.examSlug || paper.examName);
  const paperId = makePaperId(examSlug, paper.year);
  const path = `users/${uid}/papers/${paperId}`;
  const ref = doc(db, 'users', uid, 'papers', paperId);
  try {
    const payload = {
      uid,
      examSlug,
      examName: clampStr(paper.examName, 160),
      year: clampStr(paper.year, 20),
      officialSourceUrl: clampStr(paper.officialSourceUrl, 400),
      questions: (paper.questions ?? []).slice(0, 20),
      createdAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      id: paperId,
      examSlug,
      examName: payload.examName,
      year: payload.year,
      officialSourceUrl: payload.officialSourceUrl,
      questions: payload.questions,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------- Mock Attempts ----------
export async function listMockAttempts(uid: string): Promise<MockAttemptDoc[]> {
  const path = `users/${uid}/mockAttempts`;
  try {
    const q = query(collection(db, 'users', uid, 'mockAttempts'), orderBy('createdAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        examSlug: String(data.examSlug ?? ''),
        examName: String(data.examName ?? ''),
        subject: String(data.subject ?? ''),
        topic: String(data.topic ?? ''),
        mode: (data.mode as MockAttemptDoc['mode']) ?? 'topic',
        difficulty: (data.difficulty as MockAttemptDoc['difficulty']) ?? 'Moderate',
        questionCount: Number(data.questionCount ?? 10),
        score: Number(data.score ?? 0),
        correctCount: Number(data.correctCount ?? 0),
        wrongCount: Number(data.wrongCount ?? 0),
        skippedCount: Number(data.skippedCount ?? 0),
        accuracy: Number(data.accuracy ?? 0),
        timeTakenSec: Number(data.timeTakenSec ?? 0),
        levelRating: (data.levelRating as MockAttemptDoc['levelRating']) ?? 'Beginner',
        strongTopics: Array.isArray(data.strongTopics) ? (data.strongTopics as string[]) : [],
        weakTopics: Array.isArray(data.weakTopics) ? (data.weakTopics as string[]) : [],
        nextStudyTip: String(data.nextStudyTip ?? ''),
        questionsSummary: Array.isArray(data.questionsSummary)
          ? (data.questionsSummary as MockAttemptDoc['questionsSummary'])
          : [],
        createdAtMs: tsToMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMockAttempt(
  uid: string,
  attempt: Omit<MockAttemptDoc, 'id' | 'createdAtMs'>
): Promise<MockAttemptDoc> {
  const attemptId = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `users/${uid}/mockAttempts/${attemptId}`;
  const ref = doc(db, 'users', uid, 'mockAttempts', attemptId);
  try {
    const payload = {
      uid,
      examSlug: slugify(attempt.examSlug || attempt.examName),
      examName: clampStr(attempt.examName, 160),
      subject: clampStr(attempt.subject, 160),
      topic: clampStr(attempt.topic, 200),
      mode: attempt.mode,
      difficulty: attempt.difficulty,
      questionCount: Math.max(1, Math.min(50, Math.round(attempt.questionCount))),
      score: Math.max(0, Math.min(500, Number(attempt.score.toFixed(1)))),
      correctCount: Math.max(0, Math.round(attempt.correctCount)),
      wrongCount: Math.max(0, Math.round(attempt.wrongCount)),
      skippedCount: Math.max(0, Math.round(attempt.skippedCount)),
      accuracy: Math.max(0, Math.min(100, Number(attempt.accuracy.toFixed(1)))),
      timeTakenSec: Math.max(0, Math.min(36000, Math.round(attempt.timeTakenSec))),
      levelRating: attempt.levelRating,
      strongTopics: (attempt.strongTopics ?? []).slice(0, 20).map((t) => clampStr(t, 120)),
      weakTopics: (attempt.weakTopics ?? []).slice(0, 20).map((t) => clampStr(t, 120)),
      nextStudyTip: clampStr(attempt.nextStudyTip, 1100),
      questionsSummary: (attempt.questionsSummary ?? []).slice(0, 30).map((q) => ({
        question: clampStr(q.question, 600),
        subject: clampStr(q.subject, 100),
        topic: clampStr(q.topic, 120),
        options: (q.options ?? []).slice(0, 4).map((o) => clampStr(o, 240)),
        correctIndex: q.correctIndex,
        userIndex: q.userIndex,
        explanation: clampStr(q.explanation, 800),
        studyTip: clampStr(q.studyTip, 300),
      })),
      createdAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      ...attempt,
      id: attemptId,
      examSlug: payload.examSlug,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------- Topic Progress ----------
export async function listTopicProgress(uid: string): Promise<Record<string, TopicProgressDoc>> {
  const path = `users/${uid}/progress`;
  try {
    const q = query(collection(db, 'users', uid, 'progress'), limit(200));
    const snap = await getDocs(q);
    const map: Record<string, TopicProgressDoc> = {};
    snap.docs.forEach((d) => {
      const data = d.data() as Omit<TopicProgressDoc, 'id'>;
      map[d.id] = { id: d.id, ...data };
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setTopicCompletion(
  uid: string,
  examName: string,
  subject: string,
  topic: string,
  completed: boolean
): Promise<TopicProgressDoc> {
  const examSlug = slugify(examName);
  const topicKey = makeTopicKey(examSlug, subject, topic);
  const path = `users/${uid}/progress/${topicKey}`;
  const ref = doc(db, 'users', uid, 'progress', topicKey);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        completed,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        examSlug,
        examName: clampStr(examName, 160),
        subject: clampStr(subject, 160),
        topic: clampStr(topic, 200),
        completed,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { id: topicKey, examSlug, examName, subject, topic, completed };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Doubt Assistant Chat History ----------
export async function listChatHistory(uid: string): Promise<ChatMessageItem[]> {
  const path = `users/${uid}/chatHistory`;
  try {
    const q = query(collection(db, 'users', uid, 'chatHistory'), orderBy('createdAt', 'asc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        role: data.role === 'assistant' ? 'assistant' : 'user',
        text: String(data.text ?? ''),
        attachmentName: String(data.attachmentName ?? ''),
        careerContext: String(data.careerContext ?? ''),
        examContext: String(data.examContext ?? ''),
        createdAtMs: tsToMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveChatMessage(
  uid: string,
  msg: Omit<ChatMessageItem, 'id' | 'createdAtMs'>
): Promise<ChatMessageItem> {
  const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `users/${uid}/chatHistory/${msgId}`;
  const ref = doc(db, 'users', uid, 'chatHistory', msgId);
  try {
    await setDoc(ref, {
      uid,
      role: msg.role,
      text: clampStr(msg.text, 19000),
      attachmentName: clampStr(msg.attachmentName, 200),
      careerContext: clampStr(msg.careerContext, 200),
      examContext: clampStr(msg.examContext, 200),
      createdAt: serverTimestamp(),
    });
    return {
      ...msg,
      id: msgId,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearChatMessages(uid: string, messageIds: string[]): Promise<void> {
  for (const id of messageIds.slice(0, 40)) {
    const path = `users/${uid}/chatHistory/${id}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'chatHistory', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
}
