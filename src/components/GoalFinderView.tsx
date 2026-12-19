import { useState } from 'react';
import { ArrowRight, Compass, Loader2, Sparkles } from 'lucide-react';
import type { CareerSuggestion, UserProfile } from '../types';
import { apiSuggestCareers } from '../lib/api';
import { ErrorPanel, LoadingPanel } from './FeedbackPanels';

interface GoalFinderViewProps {
  profile: UserProfile | null;
  onSaveProfileInputs: (inputs: {
    educationLevel: string;
    interests: string;
    favoriteSubjects: string;
    strengths: string;
  }) => Promise<void>;
  onSelectCareerGoal: (suggestion: CareerSuggestion, educationLevel: string) => Promise<void>;
}

const EDUCATION_OPTIONS = [
  'Class 10 Student',
  'Class 11–12 (Science)',
  'Class 11–12 (Commerce)',
  'Class 11–12 (Arts / Humanities)',
  'Undergraduate Student',
  'Graduate / Working Professional',
];

export function GoalFinderView({
  profile,
  onSaveProfileInputs,
  onSelectCareerGoal,
}: GoalFinderViewProps) {
  const [mode, setMode] = useState<'quiz' | 'direct'>('quiz');
  const [educationLevel, setEducationLevel] = useState(profile?.educationLevel || 'Class 11–12 (Science)');
  const [interests, setInterests] = useState(profile?.interests || '');
  const [favoriteSubjects, setFavoriteSubjects] = useState(profile?.favoriteSubjects || '');
  const [strengths, setStrengths] = useState(profile?.strengths || '');
  const [customGoal, setCustomGoal] = useState('');

  const [suggestions, setSuggestions] = useState<CareerSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [buildingTitle, setBuildingTitle] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleFindCareers = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    if (mode === 'direct' && !customGoal.trim()) {
      setError('Please enter the career or exam goal you already have in mind.');
      return;
    }
    if (mode === 'quiz' && !interests.trim() && !favoriteSubjects.trim() && !strengths.trim()) {
      setError('Please share at least one interest, favorite subject, or strength.');
      return;
    }
    setLoading(true);
    try {
      await onSaveProfileInputs({ educationLevel, interests, favoriteSubjects, strengths });
      const results = await apiSuggestCareers({
        educationLevel,
        interests,
        favoriteSubjects,
        strengths,
        customGoal: mode === 'direct' ? customGoal.trim() : '',
      });
      setSuggestions(results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch career suggestions. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  const handleChoose = async (suggestion: CareerSuggestion) => {
    setError('');
    setBuildingTitle(suggestion.title);
    try {
      await onSelectCareerGoal(suggestion, educationLevel);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build your route map. Please retry.');
    } finally {
      setBuildingTitle(null);
    }
  };

  const categoryColor = (cat: CareerSuggestion['category']) => {
    if (cat === 'Government') return 'text-emerald-700 dark:text-emerald-400';
    if (cat === 'Entrance') return 'text-blue-700 dark:text-blue-400';
    if (cat === 'Private') return 'text-violet-700 dark:text-violet-400';
    return 'text-amber-700 dark:text-amber-400';
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Find my goal
        </h1>
        <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
          Answer a few simple questions—or type your target career directly. You&apos;ll get 4 tailored options across government exams, entrance pathways, and private-sector careers.
        </p>
      </div>

      {/* Interactive segmented mode switcher */}
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => setMode('quiz')}
          className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            mode === 'quiz'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          Help me discover
        </button>
        <button
          type="button"
          onClick={() => setMode('direct')}
          className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            mode === 'direct'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          I already have a goal
        </button>
      </div>

      <form
        onSubmit={(e) => void handleFindCareers(e)}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
      >
        <div>
          <label
            htmlFor="edu-level"
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
          >
            Current education level
          </label>
          <select
            id="edu-level"
            value={educationLevel}
            onChange={(e) => setEducationLevel(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {EDUCATION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        {mode === 'direct' ? (
          <div>
            <label
              htmlFor="custom-goal"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Your target career or exam
            </label>
            <input
              id="custom-goal"
              type="text"
              value={customGoal}
              onChange={(e) => setCustomGoal(e.target.value)}
              placeholder="e.g., IAS Officer (UPSC CSE), Software Engineer, SSC CGL, Banking PO, GATE CS..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              We&apos;ll include your exact goal plus 3 smart backup options across government, entrance, and private paths.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="md:col-span-2">
              <label
                htmlFor="interests"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Interests &amp; what excites you
              </label>
              <textarea
                id="interests"
                rows={2}
                value={interests}
                onChange={(e) => setInterests(e.target.value)}
                placeholder="e.g., public administration, solving coding puzzles, leading teams, defence, helping people, finance..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="fav-subjects"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Favorite subjects
              </label>
              <input
                id="fav-subjects"
                type="text"
                value={favoriteSubjects}
                onChange={(e) => setFavoriteSubjects(e.target.value)}
                placeholder="e.g., Mathematics, Polity, Physics, Economics, History"
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="strengths"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Your strengths
              </label>
              <input
                id="strengths"
                type="text"
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
                placeholder="e.g., Analytical thinking, discipline, writing, problem solving"
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        )}

        <div className="pt-1 flex items-center justify-between gap-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Includes government exams, entrance pathways &amp; private careers
          </p>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Finding careers...
              </>
            ) : (
              <>
                <Compass className="h-4 w-4" />
                Suggest 4 Careers
              </>
            )}
          </button>
        </div>
      </form>

      {error && <ErrorPanel message={error} onRetry={() => void handleFindCareers()} />}

      {loading && (
        <LoadingPanel
          title="Analyzing your profile..."
          subtitle="Matching you with government exams, entrance routes, and private-sector careers."
        />
      )}

      {!loading && suggestions.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Choose one career to build your route map
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {suggestions.map((s) => {
              const isBuilding = buildingTitle === s.title;
              return (
                <article
                  key={s.title}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium">
                      <span className={categoryColor(s.category)}>{s.category}</span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">{s.typicalTimeline}</span>
                    </div>
                    <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-slate-100">
                      {s.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {s.reason}
                    </p>
                    {s.primaryExams && s.primaryExams.length > 0 && (
                      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                        Key exams: <span className="font-medium text-slate-700 dark:text-slate-300">{s.primaryExams.join(' · ')}</span>
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={buildingTitle !== null}
                    onClick={() => void handleChoose(s)}
                    className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 dark:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {isBuilding ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Building route map...
                      </>
                    ) : (
                      <>
                        <span>Pick this career</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
