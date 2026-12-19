import { useState } from 'react';
import { ArrowRight, BookOpen, Compass, Loader2, Map, ShieldCheck } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

interface LandingPageProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string;
  isDark: boolean;
  onToggleTheme: () => void;
}

export function LandingPage({
  onSignIn,
  signingIn,
  authError,
  isDark,
  onToggleTheme,
}: LandingPageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#F8FAFC]/90 dark:bg-[#0B1120]/90 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            PathFinder AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a
              href="#pathways"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Pathways
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#mock-practice"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Mock Tests
            </a>
            <a
              href="#assistant"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Doubt Tutor
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggle isDark={isDark} onToggle={onToggleTheme} compact />
            <button
              type="button"
              onClick={() => void onSignIn()}
              disabled={signingIn}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {signingIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in
                </>
              ) : (
                'Sign in with Google'
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-blue-600 dark:text-blue-400">
                Career clarity &amp; competitive exam preparation
              </p>
              <h1 className="mt-4 text-4xl sm:text-5xl font-bold tracking-tight leading-[1.1] text-slate-900 dark:text-slate-100">
                Find your career path and prepare for every exam step by step
              </h1>
              <p className="mt-5 text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-400 max-w-xl">
                Stop guessing what to become, which exams matter, or what to study next. Build a visual route map with backup plans, track official deadlines, read cached study notes, and take unlimited topic-wise mock tests.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2.5 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {signingIn ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span>Continue with Google</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 px-2 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap"
                >
                  Explore how it works
                </a>
              </div>

              {authError && (
                <p className="mt-4 text-sm text-rose-600 dark:text-rose-400" role="alert">
                  {authError}
                </p>
              )}

              <p className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                Covers UPSC, SSC, Banking, Railways, Defence, State PSC, GATE, entrance exams, and private-sector careers · Private per-student workspace
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] lg:min-h-[420px] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_pathfinder_desk_1797671924671.jpg"
                    alt="Minimalist sunlit student study desk with compass, open notebook, and reference books"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-blue-50 dark:from-slate-900 dark:to-slate-800 p-8 text-center">
                    <Compass className="h-12 w-12 text-blue-600 dark:text-blue-400" />
                    <p className="mt-3 text-lg font-semibold text-slate-800 dark:text-slate-100">
                      PathFinder AI
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Pathways Showcase */}
        <section
          id="pathways"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-24"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Government exams, entrance routes, and private careers in one place
              </h2>
              <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
                Answer a few simple questions or type your target career directly. Every suggestion balances ambition with practical Plan B and Plan C safety nets.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
              <article className="flex flex-col">
                <div className="aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
                  <img
                    src="/src/assets/images/career_civil_services_1797671925001.jpg"
                    alt="Classical government courthouse and public library architecture"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="mt-4 text-xs font-medium text-slate-500 dark:text-slate-400">
                  01 · Public Service
                </p>
                <h3 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Government &amp; Civil Services
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Explore UPSC IAS/IPS, SSC CGL, IBPS &amp; SBI banking, Railways RRB, Defence NDA/CDS, and State PSC paths with age and attempt limit notes.
                </p>
              </article>

              <article className="flex flex-col">
                <div className="aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
                  <img
                    src="/src/assets/images/career_engineering_lab_1797671925293.jpg"
                    alt="Modern university engineering studio and workspace"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="mt-4 text-xs font-medium text-slate-500 dark:text-slate-400">
                  02 · Technical &amp; Corporate
                </p>
                <h3 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Entrance Exams &amp; Private Careers
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Plan routes through GATE, JEE, NEET, CAT, CLAT, and CUET alongside high-growth private-sector roles in engineering, analytics, finance, and design.
                </p>
              </article>

              <article className="flex flex-col">
                <div className="aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
                  <img
                    src="/src/assets/images/career_exam_prep_1797671925136.jpg"
                    alt="Neatly aligned study notebooks and analog stopwatch on stone desk"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="mt-4 text-xs font-medium text-slate-500 dark:text-slate-400">
                  03 · Practice &amp; Mastery
                </p>
                <h3 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Syllabus Notes &amp; Timed Mock Tests
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Study notes are saved so they never need regenerating. Take fresh 10, 20, or 30-question topic mocks, retry weak areas, and track scores over time.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="mx-auto max-w-6xl px-6 py-16 lg:py-24">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Four clear steps from confusion to exam readiness
          </h2>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 border-t border-slate-200 dark:border-slate-800 pt-8">
            <div>
              <Compass className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
                1. Find your goal
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Share your education level, interests, favorite subjects, and strengths — or enter a goal you already have in mind.
              </p>
            </div>
            <div>
              <Map className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
                2. Follow the route map
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                See each milestone with duration and exam needed, plus color-coded Plan B and Plan C backup options.
              </p>
            </div>
            <div id="mock-practice">
              <BookOpen className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
                3. Study &amp; practice daily
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Read complete saved syllabus notes, solve past-pattern questions, and test yourself with unlimited fresh mock tests.
              </p>
            </div>
            <div id="assistant">
              <ShieldCheck className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
                4. Resolve doubts anytime
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Ask by typing, uploading a photo or PDF of a question, or speaking aloud — and listen to clear step-by-step explanations.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 py-8">
        <div className="mx-auto max-w-6xl px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p>PathFinder AI · Student career &amp; exam preparation workspace</p>
          <p>Always verify exam dates, eligibility, and syllabus on official conducting-body websites.</p>
        </div>
      </footer>
    </div>
  );
}
