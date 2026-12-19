import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Compass,
  ExternalLink,
  Map as MapIcon,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AppView,
  CareerRoadmap,
  ExamPrepDoc,
  MockAttemptDoc,
  MockLaunchPreset,
  TopicProgressDoc,
} from '../types';
import { OfficialDisclaimer } from './OfficialDisclaimer';

interface DashboardViewProps {
  studentName: string;
  roadmaps: CareerRoadmap[];
  activeCareer: CareerRoadmap | null;
  cachedExams: ExamPrepDoc[];
  mockAttempts: MockAttemptDoc[];
  progressMap: Record<string, TopicProgressDoc>;
  onNavigate: (view: AppView) => void;
  onSelectCareer: (career: CareerRoadmap) => void;
  onDeleteCareer: (careerId: string) => Promise<void>;
  onOpenExam: (examName: string) => void;
  onStartMock: (preset: MockLaunchPreset) => void;
}

function getDaysRemaining(isoDate: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const target = new Date(`${isoDate}T23:59:59`);
  if (Number.isNaN(target.getTime())) return null;
  const diffMs = target.getTime() - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function DashboardView({
  studentName,
  roadmaps,
  activeCareer,
  cachedExams,
  mockAttempts,
  progressMap,
  onNavigate,
  onSelectCareer,
  onDeleteCareer,
  onOpenExam,
  onStartMock,
}: DashboardViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const firstName = (studentName || 'Student').split(' ')[0];

  const stats = useMemo(() => {
    const totalTopics = cachedExams.reduce(
      (sum, ex) => sum + ex.syllabus.reduce((s2, sub) => s2 + sub.topics.length, 0),
      0
    );
    const completedTopics = Object.values(progressMap).filter((p) => p.completed).length;
    const pct = totalTopics > 0 ? Math.min(100, Math.round((completedTopics / totalTopics) * 100)) : 0;
    const avgAccuracy =
      mockAttempts.length > 0
        ? Math.round(mockAttempts.reduce((sum, a) => sum + a.accuracy, 0) / mockAttempts.length)
        : 0;
    return { totalTopics, completedTopics, pct, avgAccuracy };
  }, [cachedExams, progressMap, mockAttempts]);

  const upcomingDeadlines = useMemo(() => {
    const items: Array<{
      examName: string;
      label: string;
      dateText: string;
      isoDate: string;
      statusNote: string;
      officialUrl: string;
      daysLeft: number | null;
    }> = [];
    for (const exam of cachedExams) {
      for (const dl of exam.deadlines ?? []) {
        items.push({
          examName: exam.examName,
          label: dl.label,
          dateText: dl.dateText,
          isoDate: dl.isoDate,
          statusNote: dl.statusNote,
          officialUrl: exam.overview?.officialWebsite || '',
          daysLeft: getDaysRemaining(dl.isoDate),
        });
      }
    }
    return items
      .sort((a, b) => {
        const aVal = a.daysLeft !== null && a.daysLeft >= 0 ? a.daysLeft : 99999;
        const bVal = b.daysLeft !== null && b.daysLeft >= 0 ? b.daysLeft : 99999;
        return aVal - bVal;
      })
      .slice(0, 6);
  }, [cachedExams]);

  const nextDeadlineWithDate = useMemo(
    () => upcomingDeadlines.find((d) => d.daysLeft !== null && d.daysLeft >= 0) || null,
    [upcomingDeadlines]
  );

  const weakTopicsSummary = useMemo(() => {
    const counts = new Map<string, { topic: string; examName: string; count: number }>();
    for (const att of mockAttempts.slice(0, 10)) {
      for (const wt of att.weakTopics ?? []) {
        const key = `${att.examName}::${wt}`;
        const prev = counts.get(key);
        counts.set(key, {
          topic: wt,
          examName: att.examName,
          count: (prev?.count || 0) + 1,
        });
      }
    }
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [mockAttempts]);

  const nextStudyRecommendation = useMemo(() => {
    if (weakTopicsSummary.length > 0) {
      const top = weakTopicsSummary[0];
      return {
        heading: `Revise "${top.topic}"`,
        reason: `This topic showed up as a weak area in ${top.count} recent mock ${top.count === 1 ? 'attempt' : 'attempts'} for ${top.examName}.`,
        actionLabel: 'Take weak-topic test',
        onClick: () =>
          onStartMock({
            examName: top.examName,
            topic: top.topic,
            mode: 'weak_retry',
            weakTopics: weakTopicsSummary.filter((w) => w.examName === top.examName).map((w) => w.topic),
          }),
      };
    }
    for (const exam of cachedExams) {
      for (const sub of exam.syllabus) {
        for (const topic of sub.topics) {
          const matched = Object.values(progressMap).find(
            (p) => p.examName === exam.examName && p.subject === sub.subjectName && p.topic === topic && p.completed
          );
          if (!matched) {
            return {
              heading: `Study "${topic}"`,
              reason: `Next uncompleted topic in ${sub.subjectName} for ${exam.examName}.`,
              actionLabel: 'Open Exam Prep',
              onClick: () => onOpenExam(exam.examName),
            };
          }
        }
      }
    }
    if (activeCareer && activeCareer.primaryExams.length > 0) {
      const firstExam = activeCareer.primaryExams[0];
      return {
        heading: `Load syllabus for ${firstExam}`,
        reason: `Start tracking deadlines, study notes, and topic-wise mock tests for your active ${activeCareer.title} roadmap.`,
        actionLabel: 'Open Exam Prep',
        onClick: () => onOpenExam(firstExam),
      };
    }
    return {
      heading: 'Discover your career goal',
      reason: 'Answer 4 simple questions to get tailored Government, Entrance, and Private career options.',
      actionLabel: 'Find My Goal',
      onClick: () => onNavigate('discover'),
    };
  }, [weakTopicsSummary, cachedExams, progressMap, activeCareer, onNavigate, onOpenExam, onStartMock]);

  const chartData = useMemo(() => {
    return mockAttempts
      .slice(0, 12)
      .reverse()
      .map((a, idx) => ({
        label: `#${idx + 1}`,
        accuracy: Math.round(a.accuracy),
        score: Number(a.score.toFixed(1)),
        topic: a.topic || a.examName,
      }));
  }, [mockAttempts]);

  const handleConfirmDelete = async (careerId: string) => {
    setDeletingId(careerId);
    try {
      await onDeleteCareer(careerId);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {activeCareer
              ? `Active goal: ${activeCareer.title} · ${activeCareer.category}`
              : 'Pick a career goal to build your visual route map and study plan.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('discover')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Compass className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            Find My Goal
          </button>
          <button
            type="button"
            onClick={() => onNavigate('mock-tests')}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Target className="h-4 w-4" />
            Take Mock Test
          </button>
        </div>
      </div>

      {/* Metrics row (tabular numerals, single elevation) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Saved Roadmaps</p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {roadmaps.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {activeCareer ? 'With Plan B & C backups' : 'Create your first map'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Syllabus Progress</p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {stats.pct}%
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
              style={{ width: `${stats.pct}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {stats.completedTopics} of {stats.totalTopics} topics completed
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Mock Accuracy</p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {mockAttempts.length > 0 ? `${stats.avgAccuracy}%` : '—'}
          </p>
          <p className="mt-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
            Across {mockAttempts.length} {mockAttempts.length === 1 ? 'attempt' : 'attempts'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Next Deadline</p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {nextDeadlineWithDate && nextDeadlineWithDate.daysLeft !== null
              ? `${nextDeadlineWithDate.daysLeft}d`
              : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
            {nextDeadlineWithDate
              ? `${nextDeadlineWithDate.examName} · ${nextDeadlineWithDate.label}`
              : 'Open an exam to check dates'}
          </p>
        </div>
      </div>

      {/* What to study next + Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              What to study next
            </h2>
            <CheckCircle2 className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>
          <h3 className="mt-4 text-xl font-bold text-slate-900 dark:text-slate-100">
            {nextStudyRecommendation.heading}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400 max-w-xl">
            {nextStudyRecommendation.reason}
          </p>
          <button
            type="button"
            onClick={nextStudyRecommendation.onClick}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer"
          >
            {nextStudyRecommendation.actionLabel}
            <ArrowRight className="h-4 w-4" />
          </button>

          {weakTopicsSummary.length > 0 && (
            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Weak topics from recent mock tests
              </p>
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {weakTopicsSummary.slice(0, 4).map((item) => (
                  <div
                    key={`${item.examName}-${item.topic}`}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                        {item.topic}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {item.examName} · Missed {item.count}×
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onStartMock({
                          examName: item.examName,
                          topic: item.topic,
                          mode: 'weak_retry',
                          weakTopics: [item.topic],
                        })
                      }
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Practice
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Deadlines */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Deadlines
            </h2>
            <CalendarClock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
          </div>

          {upcomingDeadlines.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No exam dates loaded yet. Open an exam from your route map or Exam Prep tab to check application, exam, and result dates.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('exams')}
                className="mt-4 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Explore exams
              </button>
            </div>
          ) : (
            <div className="mt-4 flex-1 divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingDeadlines.map((dl, idx) => (
                <div key={`${dl.examName}-${dl.label}-${idx}`} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {dl.examName} · {dl.label}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                      {dl.dateText}
                    </p>
                    {dl.officialUrl && (
                      <a
                        href={dl.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Verify on the official website
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {dl.daysLeft !== null
                        ? dl.daysLeft >= 0
                          ? `${dl.daysLeft}d left`
                          : 'Passed'
                        : dl.statusNote}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
            <OfficialDisclaimer compact />
          </div>
        </section>
      </div>

      {/* Saved Roadmaps & Progress Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Saved roadmaps
            </h2>
            <MapIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>

          {roadmaps.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                You haven&apos;t saved a career roadmap yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('discover')}
                className="mt-3 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Find my goal now
              </button>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {roadmaps.map((rm) => {
                const isActive = activeCareer?.id === rm.id;
                return (
                  <div key={rm.id} className="py-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCareer(rm);
                        onNavigate('roadmap');
                      }}
                      className="min-w-0 text-left flex-1 group cursor-pointer"
                    >
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                        {rm.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {rm.category} · {rm.steps.length} steps{isActive ? ' · Active' : ''}
                      </p>
                    </button>
                    {confirmDeleteId === rm.id ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={deletingId === rm.id}
                          onClick={() => void handleConfirmDelete(rm.id)}
                          className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          {deletingId === rm.id ? 'Removing...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(rm.id)}
                        aria-label={`Remove ${rm.title}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Recent mock test scores
            </h2>
            <TrendingUp className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>

          {mockAttempts.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Complete your first topic-wise or full-length mock test to see your accuracy chart and weak areas here.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('mock-tests')}
                className="mt-3 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Open Mock Tests
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-5">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="accGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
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
                    <Area
                      type="monotone"
                      dataKey="accuracy"
                      stroke="#2563EB"
                      strokeWidth={2}
                      fill="url(#accGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3">Exam / Topic</th>
                      <th className="py-2 pr-3">Difficulty</th>
                      <th className="py-2 pr-3">Level</th>
                      <th className="py-2 text-right tabular-nums">Accuracy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {mockAttempts.slice(0, 5).map((att) => (
                      <tr key={att.id}>
                        <td className="py-2.5 pr-3">
                          <p className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[220px]">
                            {att.mode === 'full' ? `${att.examName} (Full Length)` : att.topic}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {att.examName} · {att.questionCount} Qs
                          </p>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-400">
                          {att.difficulty}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300 font-medium">
                          {att.levelRating}
                        </td>
                        <td className="py-2.5 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {Math.round(att.accuracy)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
