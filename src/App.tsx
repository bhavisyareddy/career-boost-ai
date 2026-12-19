import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  Compass,
  FileText,
  LayoutDashboard,
  Loader2,
  LogOut,
  Map,
  Menu,
  Target,
  X,
} from 'lucide-react';
import type {
  AppView,
  CareerRoadmap,
  CareerSuggestion,
  ChatMessageItem,
  ExamPrepDoc,
  MockAttemptDoc,
  MockLaunchPreset,
  TopicProgressDoc,
  UserProfile,
} from './types';
import {
  auth,
  deleteCareerRoadmap,
  ensureUserProfile,
  listCachedExams,
  listCareerRoadmaps,
  listChatHistory,
  listMockAttempts,
  listTopicProgress,
  saveCareerRoadmap,
  setTopicCompletion,
  signInWithGoogle,
  signOutUser,
  slugify,
  updateUserProfileFields,
} from './lib/firebase';
import { apiGenerateRoadmap } from './lib/api';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { DashboardView } from './components/DashboardView';
import { GoalFinderView } from './components/GoalFinderView';
import { RouteMapView } from './components/RouteMapView';
import { ExamPrepView } from './components/ExamPrepView';
import { PreviousPapersView } from './components/PreviousPapersView';
import { MockTestsView } from './components/MockTestsView';
import { DoubtAssistantDrawer } from './components/DoubtAssistantDrawer';
import { ThemeToggle } from './components/ThemeToggle';

const NAV_ITEMS: Array<{
  id: AppView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'discover', label: 'Find My Goal', icon: Compass },
  { id: 'roadmap', label: 'Route Map', icon: Map },
  { id: 'exams', label: 'Exam Prep', icon: BookOpen },
  { id: 'papers', label: 'Previous Papers', icon: FileText },
  { id: 'mock-tests', label: 'Mock Tests', icon: Target },
];

function PathFinderApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
  });

  const [view, setView] = useState<AppView>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Student data loaded from Firestore
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [roadmaps, setRoadmaps] = useState<CareerRoadmap[]>([]);
  const [activeCareer, setActiveCareer] = useState<CareerRoadmap | null>(null);
  const [cachedExams, setCachedExams] = useState<ExamPrepDoc[]>([]);
  const [mockAttempts, setMockAttempts] = useState<MockAttemptDoc[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, TopicProgressDoc>>({});
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);

  // Cross-view contextual selection
  const [selectedExamName, setSelectedExamName] = useState('');
  const [mockPreset, setMockPreset] = useState<MockLaunchPreset | null>(null);

  const applyTheme = useCallback((dark: boolean) => {
    setIsDark(dark);
    if (dark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('pathfinder_theme', dark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleToggleTheme = () => {
    const next = !isDark;
    applyTheme(next);
    if (user) {
      void updateUserProfileFields(user.uid, { themePreference: next ? 'dark' : 'light' }).catch(() => {});
    }
  };

  const loadStudentData = useCallback(
    async (firebaseUser: User) => {
      setLoadingData(true);
      setDataError('');
      try {
        const [prof, rms, exs, atts, prog, chats] = await Promise.all([
          ensureUserProfile(firebaseUser),
          listCareerRoadmaps(firebaseUser.uid),
          listCachedExams(firebaseUser.uid),
          listMockAttempts(firebaseUser.uid),
          listTopicProgress(firebaseUser.uid),
          listChatHistory(firebaseUser.uid),
        ]);

        setProfile(prof);
        setRoadmaps(rms);
        setCachedExams(exs);
        setMockAttempts(atts);
        setProgressMap(prog);
        setChatMessages(chats);

        if (prof.themePreference === 'dark') applyTheme(true);
        else if (prof.themePreference === 'light') applyTheme(false);

        const active =
          rms.find((r) => r.id === prof.activeCareerId) || rms[0] || null;
        setActiveCareer(active);
        setSelectedExamName(
          prof.activeExamName || active?.primaryExams?.[0] || exs[0]?.examName || ''
        );
      } catch (err) {
        setDataError(
          err instanceof Error
            ? 'We had trouble loading your saved study data. Please retry.'
            : 'Failed to load student data.'
        );
      } finally {
        setLoadingData(false);
      }
    },
    [applyTheme]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void loadStudentData(firebaseUser);
      } else {
        setProfile(null);
        setRoadmaps([]);
        setActiveCareer(null);
        setCachedExams([]);
        setMockAttempts([]);
        setProgressMap({});
        setChatMessages([]);
      }
    });
    return unsubscribe;
  }, [loadStudentData]);

  const handleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Google sign-in failed. Please allow popups and try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setView('dashboard');
  };

  const handleSaveProfileInputs = async (inputs: {
    educationLevel: string;
    interests: string;
    favoriteSubjects: string;
    strengths: string;
  }) => {
    if (!user) return;
    await updateUserProfileFields(user.uid, inputs);
    setProfile((prev) => (prev ? { ...prev, ...inputs } : prev));
  };

  const handleSelectCareerGoal = async (
    suggestion: CareerSuggestion,
    educationLevel: string
  ) => {
    if (!user) return;
    const roadmapData = await apiGenerateRoadmap({
      careerTitle: suggestion.title,
      category: suggestion.category,
      educationLevel,
      reason: suggestion.reason,
    });
    const careerId = slugify(suggestion.title);
    const saved = await saveCareerRoadmap(user.uid, careerId, {
      title: suggestion.title,
      category: suggestion.category,
      reason: suggestion.reason,
      primaryExams:
        roadmapData.primaryExams?.length > 0
          ? roadmapData.primaryExams
          : suggestion.primaryExams,
      steps: roadmapData.steps,
      planB: roadmapData.planB,
      planC: roadmapData.planC,
    });

    setRoadmaps((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
    setActiveCareer(saved);
    const firstExam = saved.primaryExams?.[0] || '';
    setSelectedExamName(firstExam);
    await updateUserProfileFields(user.uid, {
      activeCareerId: saved.id,
      activeCareerTitle: saved.title,
      activeExamName: firstExam,
    });
    setView('roadmap');
  };

  const handleSelectCareer = (career: CareerRoadmap) => {
    setActiveCareer(career);
    const firstExam = career.primaryExams?.[0] || selectedExamName;
    if (firstExam) setSelectedExamName(firstExam);
    if (user) {
      void updateUserProfileFields(user.uid, {
        activeCareerId: career.id,
        activeCareerTitle: career.title,
        activeExamName: firstExam,
      }).catch(() => {});
    }
  };

  const handleDeleteCareer = async (careerId: string) => {
    if (!user) return;
    await deleteCareerRoadmap(user.uid, careerId);
    const remaining = roadmaps.filter((r) => r.id !== careerId);
    setRoadmaps(remaining);
    if (activeCareer?.id === careerId) {
      const nextActive = remaining[0] || null;
      setActiveCareer(nextActive);
      await updateUserProfileFields(user.uid, {
        activeCareerId: nextActive?.id || '',
        activeCareerTitle: nextActive?.title || '',
      });
    }
  };

  const handleOpenExam = (examName: string) => {
    setSelectedExamName(examName);
    setView('exams');
    if (user) {
      void updateUserProfileFields(user.uid, { activeExamName: examName }).catch(() => {});
    }
  };

  const handleExamSaved = (exam: ExamPrepDoc) => {
    setCachedExams((prev) => [
      exam,
      ...prev.filter((e) => e.examSlug !== exam.examSlug),
    ]);
  };

  const handleToggleTopicComplete = async (
    examName: string,
    subject: string,
    topic: string,
    completed: boolean
  ) => {
    if (!user) return;
    const saved = await setTopicCompletion(user.uid, examName, subject, topic, completed);
    setProgressMap((prev) => ({
      ...prev,
      [saved.id]: saved,
    }));
  };

  const handleStartMock = (preset: MockLaunchPreset) => {
    setMockPreset(preset);
    setView('mock-tests');
  };

  const handleOpenPapers = (examName: string) => {
    setSelectedExamName(examName);
    setView('papers');
  };

  const navigate = (nextView: AppView) => {
    setView(nextView);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120]">
        <Loader2 className="h-7 w-7 animate-spin text-blue-600 dark:text-blue-400" />
      </div>
    );
  }

  if (!user) {
    return (
      <LandingPage
        onSignIn={handleSignIn}
        signingIn={signingIn}
        authError={authError}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  const activeNavItem = NAV_ITEMS.find((i) => i.id === view) || NAV_ITEMS[0];

  const SidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap cursor-pointer"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          PathFinder AI
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center gap-3 min-w-0">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Student'}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <div className="h-8 w-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
              {(user.displayName || 'S').charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {user.displayName || 'Student'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user.email}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 max-w-[82vw] h-full">{SidebarContent}</div>
          <button
            type="button"
            aria-label="Close sidebar overlay"
            className="flex-1 bg-slate-950/40"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Single compact top bar (56px) */}
        <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800 bg-[#F8FAFC]/90 dark:bg-[#0B1120]/90 backdrop-blur-md px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {activeNavItem.label}
              </span>
              {activeCareer && (
                <>
                  <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-700">
                    /
                  </span>
                  <span className="hidden sm:inline text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                    {activeCareer.title}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle isDark={isDark} onToggle={handleToggleTheme} />
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-7 pb-24 max-w-[1280px] w-full mx-auto">
          {dataError && (
            <div className="mb-6 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 flex items-center justify-between gap-3 text-sm text-rose-800 dark:text-rose-200">
              <span>{dataError}</span>
              <button
                type="button"
                onClick={() => void loadStudentData(user)}
                className="font-semibold underline cursor-pointer whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {loadingData ? (
            <div className="py-24 flex flex-col items-center justify-center text-center">
              <Loader2 className="h-7 w-7 animate-spin text-blue-600 dark:text-blue-400" />
              <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-400">
                Loading your study workspace...
              </p>
            </div>
          ) : (
            <>
              {view === 'dashboard' && (
                <DashboardView
                  studentName={profile?.displayName || user.displayName || 'Student'}
                  roadmaps={roadmaps}
                  activeCareer={activeCareer}
                  cachedExams={cachedExams}
                  mockAttempts={mockAttempts}
                  progressMap={progressMap}
                  onNavigate={navigate}
                  onSelectCareer={handleSelectCareer}
                  onDeleteCareer={handleDeleteCareer}
                  onOpenExam={handleOpenExam}
                  onStartMock={handleStartMock}
                />
              )}

              {view === 'discover' && (
                <GoalFinderView
                  profile={profile}
                  onSaveProfileInputs={handleSaveProfileInputs}
                  onSelectCareerGoal={handleSelectCareerGoal}
                />
              )}

              {view === 'roadmap' && (
                <RouteMapView
                  roadmaps={roadmaps}
                  activeCareer={activeCareer}
                  onSelectCareer={handleSelectCareer}
                  onOpenExam={handleOpenExam}
                  onOpenDiscover={() => navigate('discover')}
                />
              )}

              {view === 'exams' && (
                <ExamPrepView
                  uid={user.uid}
                  activeCareer={activeCareer}
                  cachedExams={cachedExams}
                  selectedExamName={selectedExamName}
                  progressMap={progressMap}
                  onSelectExamName={setSelectedExamName}
                  onExamSaved={handleExamSaved}
                  onToggleTopicComplete={handleToggleTopicComplete}
                  onStartMock={handleStartMock}
                  onOpenPapers={handleOpenPapers}
                />
              )}

              {view === 'papers' && (
                <PreviousPapersView
                  uid={user.uid}
                  activeCareer={activeCareer}
                  cachedExams={cachedExams}
                  initialExamName={selectedExamName}
                />
              )}

              {view === 'mock-tests' && (
                <MockTestsView
                  uid={user.uid}
                  activeCareer={activeCareer}
                  cachedExams={cachedExams}
                  attempts={mockAttempts}
                  preset={mockPreset}
                  onPresetConsumed={() => setMockPreset(null)}
                  onAttemptSaved={(att) =>
                    setMockAttempts((prev) => [att, ...prev])
                  }
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Persistent Doubt Assistant on every page */}
      <DoubtAssistantDrawer
        uid={user.uid}
        careerContext={activeCareer?.title || ''}
        examContext={selectedExamName || activeCareer?.primaryExams?.[0] || ''}
        messages={chatMessages}
        onMessagesChange={setChatMessages}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PathFinderApp />
    </ErrorBoundary>
  );
}
