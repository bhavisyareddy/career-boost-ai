import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, FileText, Info, XCircle } from 'lucide-react';
import type { CareerRoadmap, ExamPrepDoc, PreviousPaperSetDoc } from '../types';
import { apiGeneratePreviousPaper } from '../lib/api';
import { getCachedPaper, saveCachedPaper, slugify } from '../lib/firebase';
import { ErrorPanel, LoadingPanel } from './FeedbackPanels';
import { OfficialDisclaimer } from './OfficialDisclaimer';

interface PreviousPapersViewProps {
  uid: string;
  activeCareer: CareerRoadmap | null;
  cachedExams: ExamPrepDoc[];
  initialExamName: string;
}

const YEARS = ['2025', '2024', '2023', '2022', '2021'];

const FALLBACK_EXAMS = ['UPSC CSE (IAS/IPS)', 'SSC CGL', 'IBPS PO', 'RRB NTPC', 'GATE Computer Science', 'JEE Main', 'NEET UG'];

export function PreviousPapersView({
  uid,
  activeCareer,
  cachedExams,
  initialExamName,
}: PreviousPapersViewProps) {
  const defaultExam =
    initialExamName || activeCareer?.primaryExams?.[0] || cachedExams[0]?.examName || 'UPSC CSE (IAS/IPS)';

  const [examName, setExamName] = useState(defaultExam);
  const [year, setYear] = useState('2025');
  const [paper, setPaper] = useState<PreviousPaperSetDoc | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});

  useEffect(() => {
    if (initialExamName) {
      setExamName(initialExamName);
    }
  }, [initialExamName]);

  const examOptions = Array.from(
    new Set([
      ...(activeCareer?.primaryExams ?? []),
      ...cachedExams.map((e) => e.examName),
      ...FALLBACK_EXAMS,
    ])
  );

  const matchedExamDoc = cachedExams.find((e) => slugify(e.examName) === slugify(examName));
  const officialUrl =
    matchedExamDoc?.overview?.officialPapersUrl || matchedExamDoc?.overview?.officialWebsite || '';

  const loadPaper = async (targetExam: string, targetYear: string) => {
    setError('');
    setLoading(true);
    setSelectedAnswers({});
    try {
      const cached = await getCachedPaper(uid, targetExam, targetYear);
      if (cached) {
        setPaper(cached);
        setFromCache(true);
        setLoading(false);
        return;
      }
      const fresh = await apiGeneratePreviousPaper({
        examName: targetExam,
        year: targetYear,
        officialSourceUrl: officialUrl,
      });
      const saved = await saveCachedPaper(uid, {
        examSlug: slugify(targetExam),
        examName: targetExam,
        year: targetYear,
        officialSourceUrl: fresh.officialSourceUrl || officialUrl,
        questions: fresh.questions,
      });
      setPaper(saved);
      setFromCache(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load practice paper. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-7 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Previous year papers
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Year-wise practice questions modeled after past exam patterns, plus links to official sources for real downloadable papers.
        </p>
      </div>

      {/* Explicit transparency label required by prompt */}
      <div className="rounded-lg border border-blue-200 dark:border-blue-900/70 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-3 flex items-start gap-2.5 text-sm text-blue-950 dark:text-blue-200">
        <Info className="h-4 w-4 mt-0.5 shrink-0 text-blue-600 dark:text-blue-400" />
        <p className="text-xs sm:text-sm leading-relaxed">
          All AI-generated sets below are clearly labeled as <strong>practice questions based on past patterns</strong> (not verbatim official papers). Use the official source link to download genuine past papers.
        </p>
      </div>

      {/* Selector */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-6">
            <label htmlFor="pyq-exam" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Select Exam
            </label>
            <input
              id="pyq-exam"
              list="pyq-exam-list"
              value={examName}
              onChange={(e) => setExamName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <datalist id="pyq-exam-list">
              {examOptions.map((ex) => (
                <option key={ex} value={ex} />
              ))}
            </datalist>
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="pyq-year" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Pattern Year
            </label>
            <select
              id="pyq-year"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  {y} Pattern
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <button
              type="button"
              onClick={() => void loadPaper(examName, year)}
              disabled={loading || !examName.trim()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <FileText className="h-4 w-4" />
              Load Questions
            </button>
          </div>
        </div>

        {officialUrl && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Official downloadable question paper archive
            </span>
            <a
              href={officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Visit official archive
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
      </div>

      {error && <ErrorPanel message={error} onRetry={() => void loadPaper(examName, year)} />}

      {loading && (
        <LoadingPanel
          title={`Preparing ${examName} (${year}) practice set...`}
          subtitle="Creating realistic practice questions based on past exam patterns."
        />
      )}

      {!loading && paper && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span>
              <strong className="text-slate-900 dark:text-slate-100">{paper.examName}</strong> · {paper.year} · Practice questions based on past patterns
            </span>
            <span>{fromCache ? 'Loaded from saved archive' : 'Saved for quick review'}</span>
          </div>

          <div className="space-y-4">
            {paper.questions.map((q, idx) => {
              const chosen = selectedAnswers[q.id];
              const answered = chosen !== undefined;
              return (
                <article
                  key={q.id || idx}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                      Q{idx + 1}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{q.subject}</span>
                    <span aria-hidden="true">·</span>
                    <span>{q.topic}</span>
                    <span aria-hidden="true">·</span>
                    <span>{q.difficulty}</span>
                  </div>

                  <p className="mt-2.5 text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                    {q.question}
                  </p>

                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, oIdx) => {
                      const isCorrect = oIdx === q.correctIndex;
                      const isPicked = chosen === oIdx;
                      let btnClass =
                        'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-blue-400';
                      if (answered) {
                        if (isCorrect) {
                          btnClass =
                            'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200';
                        } else if (isPicked && !isCorrect) {
                          btnClass =
                            'border-rose-500 bg-rose-50 dark:bg-rose-950/35 text-rose-900 dark:text-rose-200';
                        } else {
                          btnClass =
                            'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 text-slate-500 dark:text-slate-500';
                        }
                      }
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() =>
                            setSelectedAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                          }
                          className={`rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors flex items-start gap-2.5 cursor-pointer ${btnClass}`}
                        >
                          <span className="font-mono text-xs font-semibold mt-0.5 shrink-0">
                            {String.fromCharCode(65 + oIdx)}.
                          </span>
                          <span className="flex-1">{opt}</span>
                          {answered && isCorrect && (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          )}
                          {answered && isPicked && !isCorrect && (
                            <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {answered && (
                    <div className="mt-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 text-sm">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {chosen === q.correctIndex ? 'Correct answer!' : `Correct answer: ${String.fromCharCode(65 + q.correctIndex)}`}
                      </p>
                      <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
                        {q.explanation}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <OfficialDisclaimer officialUrl={paper.officialSourceUrl || officialUrl} />
        </div>
      )}
    </div>
  );
}
