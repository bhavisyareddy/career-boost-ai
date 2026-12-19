import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  RefreshCw,
  Search,
  Target,
  X,
} from 'lucide-react';
import type {
  CareerRoadmap,
  ExamPrepDoc,
  MockLaunchPreset,
  StudyNoteDoc,
  TopicProgressDoc,
} from '../types';
import {
  apiFetchExamDetails,
  apiGenerateStudyNotes,
} from '../lib/api';
import {
  getCachedExam,
  getCachedStudyNote,
  makeTopicKey,
  saveCachedExam,
  saveCachedStudyNote,
  slugify,
} from '../lib/firebase';
import { ErrorPanel, LoadingPanel } from './FeedbackPanels';
import { MarkdownView } from './MarkdownView';
import { OfficialDisclaimer } from './OfficialDisclaimer';

interface ExamPrepViewProps {
  uid: string;
  activeCareer: CareerRoadmap | null;
  cachedExams: ExamPrepDoc[];
  selectedExamName: string;
  progressMap: Record<string, TopicProgressDoc>;
  onSelectExamName: (name: string) => void;
  onExamSaved: (exam: ExamPrepDoc) => void;
  onToggleTopicComplete: (
    examName: string,
    subject: string,
    topic: string,
    completed: boolean
  ) => Promise<void>;
  onStartMock: (preset: MockLaunchPreset) => void;
  onOpenPapers: (examName: string) => void;
}

const POPULAR_EXAMS = [
  'UPSC CSE (IAS/IPS)',
  'SSC CGL',
  'IBPS PO',
  'RRB NTPC',
  'NDA',
  'GATE Computer Science',
  'JEE Main',
  'NEET UG',
  'CAT',
  'CLAT',
];

function daysUntil(isoDate: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const d = new Date(`${isoDate}T23:59:59`);
  if (Number.isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

export function ExamPrepView({
  uid,
  activeCareer,
  cachedExams,
  selectedExamName,
  progressMap,
  onSelectExamName,
  onExamSaved,
  onToggleTopicComplete,
  onStartMock,
  onOpenPapers,
}: ExamPrepViewProps) {
  const [searchInput, setSearchInput] = useState(selectedExamName || '');
  const [exam, setExam] = useState<ExamPrepDoc | null>(null);
  const [loadingExam, setLoadingExam] = useState(false);
  const [examError, setExamError] = useState('');
  const [fromCache, setFromCache] = useState(false);

  // Study notes viewer state
  const [activeNoteTarget, setActiveNoteTarget] = useState<{ subject: string; topic: string } | null>(null);
  const [noteDoc, setNoteDoc] = useState<StudyNoteDoc | null>(null);
  const [noteFromCache, setNoteFromCache] = useState(false);
  const [loadingNote, setLoadingNote] = useState(false);
  const [noteError, setNoteError] = useState('');

  const suggestedExams = useMemo(() => {
    const list: string[] = [];
    const pushUnique = (name: string) => {
      const clean = name.trim();
      if (clean && !list.some((x) => x.toLowerCase() === clean.toLowerCase())) {
        list.push(clean);
      }
    };
    activeCareer?.primaryExams?.forEach(pushUnique);
    cachedExams.forEach((e) => pushUnique(e.examName));
    POPULAR_EXAMS.forEach(pushUnique);
    return list.slice(0, 12);
  }, [activeCareer, cachedExams]);

  const loadExam = async (name: string, forceRefresh = false) => {
    const clean = name.trim();
    if (!clean) return;
    setExamError('');
    setLoadingExam(true);
    setActiveNoteTarget(null);
    setNoteDoc(null);
    setSearchInput(clean);
    onSelectExamName(clean);

    try {
      if (!forceRefresh) {
        const cached = await getCachedExam(uid, clean);
        if (cached) {
          setExam(cached);
          setFromCache(true);
          onExamSaved(cached);
          setLoadingExam(false);
          return;
        }
      }
      const fresh = await apiFetchExamDetails(clean);
      const saved = await saveCachedExam(uid, fresh);
      setExam(saved);
      setFromCache(false);
      onExamSaved(saved);
    } catch (err) {
      setExamError(err instanceof Error ? err.message : 'Failed to load exam details. Please retry.');
    } finally {
      setLoadingExam(false);
    }
  };

  useEffect(() => {
    if (selectedExamName && (!exam || slugify(exam.examName) !== slugify(selectedExamName))) {
      void loadExam(selectedExamName);
    } else if (!selectedExamName && !exam && activeCareer?.primaryExams?.[0]) {
      void loadExam(activeCareer.primaryExams[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedExamName]);

  const openNotes = async (subject: string, topic: string) => {
    if (!exam) return;
    setActiveNoteTarget({ subject, topic });
    setNoteError('');
    setNoteDoc(null);
    setLoadingNote(true);
    try {
      const cached = await getCachedStudyNote(uid, exam.examName, subject, topic);
      if (cached) {
        setNoteDoc(cached);
        setNoteFromCache(true);
        setLoadingNote(false);
        return;
      }
      const generated = await apiGenerateStudyNotes({
        examName: exam.examName,
        subject,
        topic,
      });
      const saved = await saveCachedStudyNote(uid, {
        examSlug: exam.examSlug,
        examName: exam.examName,
        subject,
        topic,
        content: generated.content,
        keyPoints: generated.keyPoints,
      });
      setNoteDoc(saved);
      setNoteFromCache(false);
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : 'Could not load study notes. Please retry.');
    } finally {
      setLoadingNote(false);
    }
  };

  const progressStats = useMemo(() => {
    if (!exam) return { total: 0, done: 0, pct: 0 };
    let total = 0;
    let done = 0;
    for (const sub of exam.syllabus) {
      for (const topic of sub.topics) {
        total += 1;
        const key = makeTopicKey(exam.examSlug, sub.subjectName, topic);
        if (progressMap[key]?.completed) done += 1;
      }
    }
    return { total, done, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
  }, [exam, progressMap]);

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Exam preparation
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Check eligibility, official dates, full syllabus, and saved AI study notes for any exam.
          </p>
        </div>
        {exam && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenPapers(exam.examName)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileText className="h-4 w-4 text-slate-500" />
              Previous Papers
            </button>
            <button
              type="button"
              onClick={() =>
                onStartMock({
                  examName: exam.examName,
                  mode: 'full',
                })
              }
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Target className="h-4 w-4" />
              Full-Length Mock
            </button>
          </div>
        )}
      </div>

      {/* Exam search & quick selection */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadExam(searchInput);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Enter an exam name (e.g., UPSC CSE, SSC CGL, IBPS PO, GATE CS, NEET UG)..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={loadingExam || !searchInput.trim()}
            className="rounded-lg bg-slate-900 dark:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            Load Exam
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Quick access:</span>
          {suggestedExams.slice(0, 8).map((name) => {
            const active = exam && slugify(exam.examName) === slugify(name);
            return (
              <button
                key={name}
                type="button"
                onClick={() => void loadExam(name)}
                className={`transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'font-semibold text-blue-600 dark:text-blue-400 underline underline-offset-4'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      </div>

      {examError && <ErrorPanel message={examError} onRetry={() => void loadExam(searchInput)} />}

      {loadingExam && (
        <LoadingPanel
          title={`Loading ${searchInput}...`}
          subtitle="Checking official exam dates, eligibility, marking scheme, and syllabus."
        />
      )}

      {!loadingExam && exam && (
        <div className="space-y-6">
          <OfficialDisclaimer
            officialUrl={exam.overview.officialWebsite}
            label={`${exam.overview.dateConfidenceNote} Verify all exam details, dates, and syllabus on the official website.`}
          />

          {/* Overview header + cache info */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {exam.category} · {fromCache ? 'Loaded from saved notes (not regenerated)' : 'Freshly researched & saved'}
                </p>
                <h2 className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {exam.examName}
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void loadExam(exam.examName, true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh dates
                </button>
                {exam.overview.officialWebsite && (
                  <a
                    href={exam.overview.officialWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    Official site
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5 text-sm">
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Eligibility</dt>
                <dd className="mt-1 text-slate-800 dark:text-slate-200 leading-relaxed">
                  {exam.overview.eligibility}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Exam Pattern</dt>
                <dd className="mt-1 text-slate-800 dark:text-slate-200 leading-relaxed">
                  {exam.overview.pattern}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Marking Scheme</dt>
                <dd className="mt-1 text-slate-800 dark:text-slate-200 leading-relaxed">
                  {exam.overview.markingScheme}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Age Limit</dt>
                <dd className="mt-1 text-slate-800 dark:text-slate-200 leading-relaxed">
                  {exam.overview.ageLimit}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Attempt Limit</dt>
                <dd className="mt-1 text-slate-800 dark:text-slate-200 leading-relaxed">
                  {exam.overview.attemptLimit}
                </dd>
              </div>
              {exam.sources && exam.sources.length > 0 && (
                <div>
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Verified Sources</dt>
                  <dd className="mt-1 space-y-1">
                    {exam.sources.slice(0, 3).map((s) => (
                      <a
                        key={s.url}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline truncate"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">{s.title}</span>
                      </a>
                    ))}
                  </dd>
                </div>
              )}
            </dl>

            {/* Key dates strip */}
            {exam.deadlines && exam.deadlines.length > 0 && (
              <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 mb-3">
                  <CalendarClock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Key exam dates
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {exam.deadlines.map((dl, idx) => {
                    const days = daysUntil(dl.isoDate);
                    return (
                      <div
                        key={`${dl.label}-${idx}`}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5"
                      >
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {dl.label}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {dl.dateText}
                        </p>
                        <p className="mt-1 text-xs tabular-nums text-amber-700 dark:text-amber-400 font-medium">
                          {days !== null ? (days >= 0 ? `${days} days left` : 'Date passed') : dl.statusNote}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Syllabus & Study Notes Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className={`${activeNoteTarget ? 'lg:col-span-5' : 'lg:col-span-12'} space-y-4`}>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Complete syllabus
                    </h3>
                    <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {progressStats.done} of {progressStats.total} topics completed ({progressStats.pct}%)
                    </p>
                  </div>
                </div>
                <div className="mt-3 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                    style={{ width: `${progressStats.pct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-4">
                {exam.syllabus.map((subject) => (
                  <div
                    key={subject.subjectName}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                  >
                    <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {subject.subjectName}
                      </h4>
                    </div>
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                      {subject.topics.map((topic) => {
                        const key = makeTopicKey(exam.examSlug, subject.subjectName, topic);
                        const completed = Boolean(progressMap[key]?.completed);
                        const isSelected =
                          activeNoteTarget?.subject === subject.subjectName &&
                          activeNoteTarget?.topic === topic;
                        return (
                          <li
                            key={topic}
                            className={`px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition-colors ${
                              isSelected ? 'bg-blue-50/60 dark:bg-blue-950/30' : ''
                            }`}
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <button
                                type="button"
                                onClick={() =>
                                  void onToggleTopicComplete(
                                    exam.examName,
                                    subject.subjectName,
                                    topic,
                                    !completed
                                  )
                                }
                                aria-label={completed ? `Mark ${topic} incomplete` : `Mark ${topic} completed`}
                                className="mt-0.5 shrink-0 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                              >
                                {completed ? (
                                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Circle className="h-5 w-5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => void openNotes(subject.subjectName, topic)}
                                className={`text-left text-sm font-medium transition-colors cursor-pointer ${
                                  completed
                                    ? 'line-through text-slate-500 dark:text-slate-400'
                                    : 'text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400'
                                }`}
                              >
                                {topic}
                              </button>
                            </div>

                            <div className="flex items-center gap-3 pl-8 sm:pl-0 shrink-0">
                              <button
                                type="button"
                                onClick={() => void openNotes(subject.subjectName, topic)}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 whitespace-nowrap cursor-pointer"
                              >
                                <BookOpen className="h-3.5 w-3.5" />
                                Study Notes
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onStartMock({
                                    examName: exam.examName,
                                    subject: subject.subjectName,
                                    topic,
                                    mode: 'topic',
                                  })
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer"
                              >
                                <Target className="h-3.5 w-3.5" />
                                Take Mock Test
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </section>

            {/* Full Study Notes Drawer / Panel */}
            {activeNoteTarget && (
              <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 lg:sticky lg:top-20 max-h-[82vh] overflow-y-auto scrollbar-thin">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                      {activeNoteTarget.subject} · {noteFromCache ? 'Saved note' : 'Generated & saved'}
                    </p>
                    <h3 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                      {activeNoteTarget.topic}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNoteTarget(null)}
                    aria-label="Close study notes"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {loadingNote && (
                  <div className="py-8">
                    <LoadingPanel
                      title="Writing detailed study notes..."
                      subtitle="Explaining concepts, worked examples, and common exam mistakes. These will be saved permanently so you won't wait again."
                    />
                  </div>
                )}

                {noteError && (
                  <div className="mt-5">
                    <ErrorPanel
                      message={noteError}
                      onRetry={() => void openNotes(activeNoteTarget.subject, activeNoteTarget.topic)}
                    />
                  </div>
                )}

                {!loadingNote && noteDoc && (
                  <div className="mt-5 space-y-6">
                    {noteDoc.keyPoints && noteDoc.keyPoints.length > 0 && (
                      <div className="rounded-lg border border-blue-200/70 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/25 p-4">
                        <p className="text-xs font-semibold text-blue-800 dark:text-blue-300">
                          Key takeaways
                        </p>
                        <ul className="mt-2 space-y-1.5 text-sm text-slate-800 dark:text-slate-200 list-disc pl-5">
                          {noteDoc.keyPoints.map((kp, i) => (
                            <li key={i}>{kp}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <MarkdownView content={noteDoc.content} />

                    <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          void onToggleTopicComplete(
                            exam.examName,
                            activeNoteTarget.subject,
                            activeNoteTarget.topic,
                            !progressMap[
                              makeTopicKey(exam.examSlug, activeNoteTarget.subject, activeNoteTarget.topic)
                            ]?.completed
                          )
                        }
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        {progressMap[
                          makeTopicKey(exam.examSlug, activeNoteTarget.subject, activeNoteTarget.topic)
                        ]?.completed
                          ? 'Completed'
                          : 'Mark as completed'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onStartMock({
                            examName: exam.examName,
                            subject: activeNoteTarget.subject,
                            topic: activeNoteTarget.topic,
                            mode: 'topic',
                          })
                        }
                        className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
                      >
                        <Target className="h-4 w-4" />
                        Take Mock Test on This Topic
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
