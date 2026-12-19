import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Play,
  RotateCcw,
  SkipForward,
  Target,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CareerRoadmap,
  DifficultyLevel,
  ExamPrepDoc,
  MasteryRating,
  MockAttemptDoc,
  MockLaunchPreset,
  MockMode,
  MockQuestion,
  MockQuestionSummary,
} from '../types';
import { apiGenerateMockTest } from '../lib/api';
import { saveMockAttempt, slugify } from '../lib/firebase';
import { ErrorPanel, LoadingPanel } from './FeedbackPanels';

interface MockTestsViewProps {
  uid: string;
  activeCareer: CareerRoadmap | null;
  cachedExams: ExamPrepDoc[];
  attempts: MockAttemptDoc[];
  preset: MockLaunchPreset | null;
  onPresetConsumed: () => void;
  onAttemptSaved: (attempt: MockAttemptDoc) => void;
}

type Phase = 'setup' | 'loading' | 'active' | 'result';

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function MockTestsView({
  uid,
  activeCareer,
  cachedExams,
  attempts,
  preset,
  onPresetConsumed,
  onAttemptSaved,
}: MockTestsViewProps) {
  const defaultExam =
    cachedExams[0]?.examName || activeCareer?.primaryExams?.[0] || 'UPSC CSE (IAS/IPS)';

  const [phase, setPhase] = useState<Phase>('setup');
  const [examName, setExamName] = useState(defaultExam);
  const [mode, setMode] = useState<MockMode>('topic');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [weakTargets, setWeakTargets] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Moderate');
  const [questionCount, setQuestionCount] = useState<10 | 20 | 30>(10);
  const [error, setError] = useState('');

  // Active test state
  const [questions, setQuestions] = useState<MockQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [marked, setMarked] = useState<Record<number, boolean>>({});
  const [skipped, setSkipped] = useState<Record<number, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [startedAtMs, setStartedAtMs] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Result state (either just submitted or opened from history)
  const [latestResult, setLatestResult] = useState<MockAttemptDoc | null>(null);
  const timerRef = useRef<number | null>(null);
  const submitGuardRef = useRef(false);

  const selectedExamDoc = useMemo(
    () => cachedExams.find((e) => slugify(e.examName) === slugify(examName)) || null,
    [cachedExams, examName]
  );

  const subjectOptions = useMemo(
    () => selectedExamDoc?.syllabus?.map((s) => s.subjectName) ?? [],
    [selectedExamDoc]
  );

  const topicOptions = useMemo(() => {
    if (!selectedExamDoc) return [];
    const found = selectedExamDoc.syllabus.find((s) => s.subjectName === subject);
    return found?.topics ?? [];
  }, [selectedExamDoc, subject]);

  useEffect(() => {
    if (subjectOptions.length > 0 && !subjectOptions.includes(subject)) {
      setSubject(subjectOptions[0]);
    }
  }, [subjectOptions, subject]);

  useEffect(() => {
    if (topicOptions.length > 0 && !topicOptions.includes(topic)) {
      setTopic(topicOptions[0]);
    }
  }, [topicOptions, topic]);

  // Apply external preset (e.g. clicking "Take Mock Test" on a topic in Exam Prep or Dashboard)
  useEffect(() => {
    if (!preset) return;
    setExamName(preset.examName);
    setMode(preset.mode || 'topic');
    if (preset.subject) setSubject(preset.subject);
    if (preset.topic) setTopic(preset.topic);
    setWeakTargets(preset.weakTopics ?? []);
    setPhase('setup');
    setError('');
    onPresetConsumed();
  }, [preset, onPresetConsumed]);

  const startTest = async (override?: {
    examName?: string;
    mode?: MockMode;
    subject?: string;
    topic?: string;
    weakTopics?: string[];
  }) => {
    const targetExam = (override?.examName ?? examName).trim();
    const targetMode = override?.mode ?? mode;
    const targetSubject = (override?.subject ?? subject).trim();
    const targetTopic = (override?.topic ?? topic).trim();
    const targetWeak = override?.weakTopics ?? weakTargets;

    if (!targetExam) {
      setError('Please choose an exam first.');
      return;
    }
    if (targetMode === 'topic' && !targetTopic) {
      setError('Please choose or enter a topic for this topic-wise mock test.');
      return;
    }

    setError('');
    setPhase('loading');
    submitGuardRef.current = false;

    try {
      const syllabusTopics = selectedExamDoc
        ? selectedExamDoc.syllabus.flatMap((s) => s.topics.map((t) => `${s.subjectName}: ${t}`))
        : [];

      const qs = await apiGenerateMockTest({
        examName: targetExam,
        subject: targetSubject,
        topic: targetTopic,
        mode: targetMode,
        difficulty,
        questionCount,
        weakTopics: targetWeak,
        syllabusTopics,
      });

      if (!qs.length) {
        throw new Error('No questions were returned. Please retry.');
      }

      setExamName(targetExam);
      setMode(targetMode);
      setSubject(targetSubject);
      setTopic(targetTopic);
      setWeakTargets(targetWeak);
      setQuestions(qs);
      setCurrentIdx(0);
      setAnswers({});
      setMarked({});
      setSkipped({});
      const durationSec = qs.length * 60; // 1 min per question
      setSecondsLeft(durationSec);
      setStartedAtMs(Date.now());
      setPhase('active');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate mock test. Please try again.');
      setPhase('setup');
    }
  };

  const handleSubmit = async () => {
    if (submitGuardRef.current || questions.length === 0) return;
    submitGuardRef.current = true;
    setSubmitting(true);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const elapsedSec = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));
    let correctCount = 0;
    let wrongCount = 0;
    let skippedCount = 0;

    const topicScores = new Map<string, { right: number; total: number }>();

    const summary: MockQuestionSummary[] = questions.map((q, idx) => {
      const userIndex = answers[idx] !== undefined ? answers[idx] : null;
      const isRight = userIndex !== null && userIndex === q.correctIndex;
      if (userIndex === null) skippedCount += 1;
      else if (isRight) correctCount += 1;
      else wrongCount += 1;

      const tKey = q.topic || topic || 'General';
      const prev = topicScores.get(tKey) || { right: 0, total: 0 };
      topicScores.set(tKey, { right: prev.right + (isRight ? 1 : 0), total: prev.total + 1 });

      return {
        question: q.question,
        subject: q.subject,
        topic: q.topic,
        options: q.options,
        correctIndex: q.correctIndex,
        userIndex,
        explanation: q.explanation,
        studyTip: q.studyTip,
      };
    });

    const totalQ = questions.length;
    const accuracy = (correctCount / totalQ) * 100;
    const score = Math.max(0, correctCount); // clean +1 scoring display
    let levelRating: MasteryRating = 'Beginner';
    if (accuracy >= 75) levelRating = 'Advanced';
    else if (accuracy >= 45) levelRating = 'Intermediate';

    const strongTopics: string[] = [];
    const weakTopics: string[] = [];
    topicScores.forEach((val, key) => {
      const pct = (val.right / val.total) * 100;
      if (pct >= 70) strongTopics.push(key);
      else weakTopics.push(key);
    });

    const nextStudyTip =
      weakTopics.length > 0
        ? `Revise study notes for ${weakTopics.slice(0, 3).join(', ')} and retake a targeted weak-topic mock.`
        : `Strong performance! Try increasing difficulty to ${difficulty === 'Easy' ? 'Moderate' : 'Hard'} or take a full-length mixed mock test.`;

    const attemptPayload: Omit<MockAttemptDoc, 'id' | 'createdAtMs'> = {
      examSlug: slugify(examName),
      examName,
      subject: mode === 'full' ? 'All Subjects' : subject || 'General',
      topic:
        mode === 'full'
          ? 'Full-Length Mixed'
          : mode === 'weak_retry'
            ? weakTargets.slice(0, 2).join(', ') || 'Weak Topics Retry'
            : topic || 'General',
      mode,
      difficulty,
      questionCount: totalQ,
      score,
      correctCount,
      wrongCount,
      skippedCount,
      accuracy,
      timeTakenSec: elapsedSec,
      levelRating,
      strongTopics,
      weakTopics,
      nextStudyTip,
      questionsSummary: summary,
    };

    try {
      const saved = await saveMockAttempt(uid, attemptPayload);
      setLatestResult(saved);
      onAttemptSaved(saved);
    } catch {
      // Still show result locally even if save fails
      setLatestResult({
        ...attemptPayload,
        id: `local_${Date.now()}`,
        createdAtMs: Date.now(),
      });
    } finally {
      setSubmitting(false);
      setPhase('result');
    }
  };

  // Countdown effect
  useEffect(() => {
    if (phase !== 'active') return;
    timerRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const chartData = useMemo(() => {
    return attempts
      .slice(0, 15)
      .reverse()
      .map((a, idx) => ({
        name: `#${idx + 1}`,
        accuracy: Math.round(a.accuracy),
      }));
  }, [attempts]);

  const examOptions = Array.from(
    new Set([
      ...(activeCareer?.primaryExams ?? []),
      ...cachedExams.map((e) => e.examName),
      'UPSC CSE (IAS/IPS)',
      'SSC CGL',
      'IBPS PO',
      'RRB NTPC',
      'GATE Computer Science',
      'JEE Main',
      'NEET UG',
    ])
  );

  // ---------- LOADING PHASE ----------
  if (phase === 'loading') {
    return (
      <div className="max-w-3xl">
        <LoadingPanel
          title={`Generating ${questionCount} fresh ${difficulty.toLowerCase()} questions...`}
          subtitle={
            mode === 'full'
              ? `Mixing all topics for ${examName}. Every attempt uses a brand-new set of questions.`
              : `Focusing on ${mode === 'weak_retry' ? 'your weak topics' : topic} for ${examName}.`
          }
        />
      </div>
    );
  }

  // ---------- ACTIVE TEST PHASE ----------
  if (phase === 'active' && questions[currentIdx]) {
    const q = questions[currentIdx];
    const selected = answers[currentIdx];
    const isMarked = Boolean(marked[currentIdx]);
    const answeredCount = Object.keys(answers).length;
    const markedCount = Object.values(marked).filter(Boolean).length;

    return (
      <div className="space-y-6">
        {/* Top test status bar */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {examName} · {difficulty} · {mode === 'full' ? 'Full-Length' : q.topic}
            </p>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              Question {currentIdx + 1} of {questions.length} · {answeredCount} answered · {markedCount} marked
            </p>
          </div>
          <div className="flex items-center gap-4">
            <span
              className={`inline-flex items-center gap-1.5 font-mono text-base font-semibold tabular-nums ${
                secondsLeft < 60
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              <Clock className="h-4 w-4" />
              {formatTimer(secondsLeft)}
            </span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit()}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {submitting ? 'Submitting...' : 'Submit Test'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Question card */}
          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between min-h-[380px]">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {q.subject} · {q.topic}
              </p>
              <h2 className="mt-3 text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                {q.question}
              </h2>

              <div className="mt-6 space-y-3">
                {q.options.map((opt, idx) => {
                  const active = selected === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setAnswers((prev) => ({ ...prev, [currentIdx]: idx }));
                        setSkipped((prev) => ({ ...prev, [currentIdx]: false }));
                      }}
                      className={`w-full rounded-lg border px-4 py-3 text-left text-sm transition-colors flex items-start gap-3 cursor-pointer ${
                        active
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-950 dark:text-blue-100 font-medium'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500'
                      }`}
                    >
                      <span className="font-mono text-xs font-semibold mt-0.5 shrink-0">
                        {String.fromCharCode(65 + idx)}.
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMarked((prev) => ({ ...prev, [currentIdx]: !prev[currentIdx] }))}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    isMarked
                      ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {isMarked ? 'Marked' : 'Mark for Review'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAnswers((prev) => {
                      const next = { ...prev };
                      delete next[currentIdx];
                      return next;
                    });
                    setSkipped((prev) => ({ ...prev, [currentIdx]: true }));
                    if (currentIdx < questions.length - 1) setCurrentIdx((i) => i + 1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  Skip
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={currentIdx === questions.length - 1}
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40 hover:bg-slate-800 dark:hover:bg-blue-700 cursor-pointer"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Question Navigator */}
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Question navigator
            </h3>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((_, idx) => {
                const isCurr = idx === currentIdx;
                const isAns = answers[idx] !== undefined;
                const isMrk = Boolean(marked[idx]);
                const isSkp = Boolean(skipped[idx]);

                let cls =
                  'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400';
                if (isMrk) {
                  cls =
                    'border-amber-400 bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200';
                } else if (isAns) {
                  cls =
                    'border-emerald-500 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200';
                } else if (isSkp) {
                  cls =
                    'border-slate-300 dark:border-slate-600 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
                }
                if (isCurr) {
                  cls += ' ring-2 ring-blue-600';
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-10 rounded-lg border text-xs font-semibold tabular-nums transition-colors cursor-pointer ${cls}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm bg-emerald-500" />
                Answered
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm bg-amber-400" />
                Marked
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm bg-slate-300 dark:bg-slate-600" />
                Skipped
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm border border-slate-300 dark:border-slate-600" />
                Not visited
              </span>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // ---------- RESULT PHASE ----------
  if (phase === 'result' && latestResult) {
    return (
      <div className="space-y-7 max-w-4xl">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
              {latestResult.examName} · {latestResult.difficulty} · {latestResult.topic}
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Test completed · {latestResult.levelRating}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {latestResult.weakTopics.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  void startTest({
                    examName: latestResult.examName,
                    mode: 'weak_retry',
                    subject: latestResult.subject,
                    topic: latestResult.weakTopics[0],
                    weakTopics: latestResult.weakTopics,
                  })
                }
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Retake Weak Topics
              </button>
            )}
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              New Mock Test
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Score</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {latestResult.score}/{latestResult.questionCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Accuracy</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {Math.round(latestResult.accuracy)}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Time Taken</p>
            <p className="mt-1 text-2xl font-bold tabular-nums font-mono text-slate-900 dark:text-slate-100">
              {formatTimer(latestResult.timeTakenSec)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Level Rating</p>
            <p className="mt-1 text-2xl font-bold text-blue-600 dark:text-blue-400">
              {latestResult.levelRating}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-5">
            <h3 className="text-sm font-semibold text-emerald-900 dark:text-emerald-300">
              Strong topics
            </h3>
            <p className="mt-2 text-sm text-emerald-800 dark:text-emerald-200">
              {latestResult.strongTopics.length > 0
                ? latestResult.strongTopics.join(' · ')
                : 'Keep practicing to lock in strong areas.'}
            </p>
          </div>
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-5">
            <h3 className="text-sm font-semibold text-rose-900 dark:text-rose-300">
              Weak topics
            </h3>
            <p className="mt-2 text-sm text-rose-800 dark:text-rose-200">
              {latestResult.weakTopics.length > 0
                ? latestResult.weakTopics.join(' · ')
                : 'No weak topics flagged in this attempt!'}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-5">
          <p className="text-xs font-semibold text-blue-800 dark:text-blue-300">
            What to study next
          </p>
          <p className="mt-1.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
            {latestResult.nextStudyTip}
          </p>
        </div>

        {/* Question-by-question review */}
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Answer key &amp; explanations
          </h2>
          {latestResult.questionsSummary.map((q, idx) => {
            const isCorrect = q.userIndex === q.correctIndex;
            const isSkipped = q.userIndex === null;
            return (
              <article
                key={idx}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Q{idx + 1} · {q.subject} · {q.topic}
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                      isSkipped
                        ? 'text-slate-500'
                        : isCorrect
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {isSkipped ? (
                      'Skipped'
                    ) : isCorrect ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Correct
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" /> Incorrect
                      </>
                    )}
                  </span>
                </div>
                <p className="text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100">
                  {q.question}
                </p>
                <div className="text-sm space-y-1">
                  <p className="text-emerald-700 dark:text-emerald-400 font-medium">
                    Correct: {String.fromCharCode(65 + q.correctIndex)}. {q.options[q.correctIndex]}
                  </p>
                  {q.userIndex !== null && !isCorrect && (
                    <p className="text-rose-600 dark:text-rose-400">
                      Your choice: {String.fromCharCode(65 + q.userIndex)}. {q.options[q.userIndex]}
                    </p>
                  )}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
                  {q.explanation}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------- SETUP & HISTORY PHASE ----------
  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Topic-wise mock tests
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Pick an exam, subject, and topic — or take a full-length mixed mock test. Every attempt generates a fresh set of questions and saves your score.
        </p>
      </div>

      {error && <ErrorPanel message={error} onRetry={() => void startTest()} />}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        {/* Mode segmented buttons */}
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(
            [
              { id: 'topic', label: 'Topic-Wise Test' },
              { id: 'full', label: 'Full-Length Mixed' },
              { id: 'weak_retry', label: 'Weak Topics Retry' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === m.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="mock-exam" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Exam
            </label>
            <input
              id="mock-exam"
              list="mock-exam-list"
              value={examName}
              onChange={(e) => setExamName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <datalist id="mock-exam-list">
              {examOptions.map((ex) => (
                <option key={ex} value={ex} />
              ))}
            </datalist>
          </div>

          {mode !== 'full' && (
            <div>
              <label htmlFor="mock-subject" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Subject
              </label>
              {subjectOptions.length > 0 ? (
                <select
                  id="mock-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {subjectOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="mock-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Indian Polity, Quantitative Aptitude"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              )}
            </div>
          )}

          {mode === 'topic' && (
            <div className="md:col-span-2">
              <label htmlFor="mock-topic" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Specific Topic
              </label>
              {topicOptions.length > 0 ? (
                <select
                  id="mock-topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {topicOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="mock-topic"
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Fundamental Rights, Percentages, Dynamic Programming"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              )}
            </div>
          )}

          {mode === 'weak_retry' && (
            <div className="md:col-span-2">
              <label htmlFor="mock-weak" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Weak Topics to Target (comma-separated)
              </label>
              <input
                id="mock-weak"
                type="text"
                value={weakTargets.join(', ')}
                onChange={(e) =>
                  setWeakTargets(
                    e.target.value
                      .split(',')
                      .map((x) => x.trim())
                      .filter(Boolean)
                  )
                }
                placeholder="e.g., Preamble, Directive Principles, Syllogism"
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
          <div>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              Difficulty
            </p>
            <div className="flex items-center gap-2">
              {(['Easy', 'Moderate', 'Hard'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setDifficulty(level)}
                  className={`flex-1 rounded-lg border py-2 text-sm font-medium transition-colors cursor-pointer ${
                    difficulty === level
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              Number of questions
            </p>
            <div className="flex items-center gap-2">
              {([10, 20, 30] as const).map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setQuestionCount(count)}
                  className={`flex-1 rounded-lg border py-2 text-sm font-medium tabular-nums transition-colors cursor-pointer ${
                    questionCount === count
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {count} Qs
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Time limit: {questionCount} minutes · Fresh unique questions generated per attempt
          </p>
          <button
            type="button"
            onClick={() => void startTest()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer"
          >
            <Play className="h-4 w-4" />
            Start Mock Test
          </button>
        </div>
      </div>

      {/* Progress over time */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Progress over time
            </h2>
          </div>
          <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {attempts.length} saved {attempts.length === 1 ? 'attempt' : 'attempts'}
          </span>
        </div>

        {attempts.length === 0 ? (
          <div className="py-8 text-center">
            <Target className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Take your first mock test above to start tracking your accuracy trend and weak topics.
            </p>
          </div>
        ) : (
          <>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 16, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown) => [`${val}%`, 'Accuracy']}
                  />
                  <Line
                    type="monotone"
                    dataKey="accuracy"
                    stroke="#2563EB"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#2563EB' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3">Exam &amp; Topic</th>
                    <th className="py-2 pr-3">Mode</th>
                    <th className="py-2 pr-3">Level</th>
                    <th className="py-2 pr-3 text-right tabular-nums">Score</th>
                    <th className="py-2 pr-3 text-right tabular-nums">Accuracy</th>
                    <th className="py-2 text-right">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {attempts.map((att) => (
                    <tr key={att.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[240px]">
                          {att.topic}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {att.examName} · {att.difficulty}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-400 capitalize">
                        {att.mode.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-200">
                        {att.levelRating}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-slate-800 dark:text-slate-200">
                        {att.score}/{att.questionCount}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {Math.round(att.accuracy)}%
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setLatestResult(att);
                            setPhase('result');
                          }}
                          className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
