import { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  Briefcase,
  Compass,
  GraduationCap,
  Shield,
  Wrench,
} from 'lucide-react';
import type { BackupPath, CareerRoadmap, RoadmapStep } from '../types';
import { OfficialDisclaimer } from './OfficialDisclaimer';

interface RouteMapViewProps {
  roadmaps: CareerRoadmap[];
  activeCareer: CareerRoadmap | null;
  onSelectCareer: (career: CareerRoadmap) => void;
  onOpenExam: (examName: string) => void;
  onOpenDiscover: () => void;
}

function StepIcon({ type }: { type: RoadmapStep['milestoneType'] }) {
  switch (type) {
    case 'exam':
      return <BookOpen className="h-4 w-4" />;
    case 'skill':
      return <Wrench className="h-4 w-4" />;
    case 'internship':
      return <Briefcase className="h-4 w-4" />;
    case 'job':
      return <Shield className="h-4 w-4" />;
    default:
      return <GraduationCap className="h-4 w-4" />;
  }
}

function BackupPathCard({
  label,
  path,
  tone,
  onOpenExam,
}: {
  label: string;
  path: BackupPath;
  tone: 'amber' | 'violet';
  onOpenExam: (examName: string) => void;
}) {
  const styles =
    tone === 'amber'
      ? {
          container:
            'border-amber-200 dark:border-amber-900/70 bg-amber-50/50 dark:bg-amber-950/20',
          label: 'text-amber-800 dark:text-amber-300',
          node: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
          stepBorder: 'border-amber-200/80 dark:border-amber-900/50 bg-white/90 dark:bg-slate-900/80',
          arrow: 'text-amber-500 dark:text-amber-400',
          examBtn:
            'text-amber-800 dark:text-amber-300 hover:underline font-semibold',
        }
      : {
          container:
            'border-violet-200 dark:border-violet-900/70 bg-violet-50/50 dark:bg-violet-950/20',
          label: 'text-violet-800 dark:text-violet-300',
          node: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200',
          stepBorder: 'border-violet-200/80 dark:border-violet-900/50 bg-white/90 dark:bg-slate-900/80',
          arrow: 'text-violet-500 dark:text-violet-400',
          examBtn:
            'text-violet-800 dark:text-violet-300 hover:underline font-semibold',
        };

  return (
    <section className={`rounded-xl border p-6 space-y-5 ${styles.container}`}>
      <div>
        <p className={`text-xs font-semibold ${styles.label}`}>
          {label} · Trigger: {path.triggerCondition}
        </p>
        <h3 className="mt-1.5 text-xl font-bold text-slate-900 dark:text-slate-100">
          {path.title}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300 max-w-3xl">
          {path.description}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {(path.steps ?? []).map((step, idx) => (
          <div key={`${label}-${idx}`} className="flex flex-col md:flex-row items-stretch gap-3">
            <div className={`flex-1 rounded-lg border p-4 flex flex-col justify-between ${styles.stepBorder}`}>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold tabular-nums ${styles.node}`}>
                    {idx + 1}
                  </span>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {step.duration}
                  </span>
                </div>
                <h4 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {step.title}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {step.description}
                </p>
              </div>
              {step.examNeeded && step.examNeeded.trim() && (
                <button
                  type="button"
                  onClick={() => onOpenExam(step.examNeeded)}
                  className={`mt-3 text-left text-xs inline-flex items-center gap-1 cursor-pointer ${styles.examBtn}`}
                >
                  <span>Prep: {step.examNeeded}</span>
                  <ArrowRight className="h-3 w-3 shrink-0" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function RouteMapView({
  roadmaps,
  activeCareer,
  onSelectCareer,
  onOpenExam,
  onOpenDiscover,
}: RouteMapViewProps) {
  const [filter, setFilter] = useState<'all' | 'A' | 'B' | 'C'>('all');

  if (!activeCareer) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-16 text-center max-w-2xl mx-auto">
        <Compass className="mx-auto h-10 w-10 text-blue-600 dark:text-blue-400" />
        <h2 className="mt-4 text-xl font-bold text-slate-900 dark:text-slate-100">
          No career route map yet
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Answer a few quick questions or enter your goal to generate a step-by-step route map with Plan B and Plan C backup options.
        </p>
        <button
          type="button"
          onClick={onOpenDiscover}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer"
        >
          Find my goal
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            {activeCareer.category} pathway · Click any exam to open syllabus, notes &amp; deadlines
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {activeCareer.title}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {activeCareer.reason}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {roadmaps.length > 1 && (
            <select
              aria-label="Switch saved career roadmap"
              value={activeCareer.id}
              onChange={(e) => {
                const chosen = roadmaps.find((r) => r.id === e.target.value);
                if (chosen) onSelectCareer(chosen);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {roadmaps.map((rm) => (
                <option key={rm.id} value={rm.id}>
                  {rm.title}
                </option>
              ))}
            </select>
          )}
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(
              [
                { id: 'all', label: 'All Plans' },
                { id: 'A', label: 'Plan A' },
                { id: 'B', label: 'Plan B' },
                { id: 'C', label: 'Plan C' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-400 border-y border-slate-200 dark:border-slate-800 py-3">
        <span className="inline-flex items-center gap-2 font-medium text-blue-700 dark:text-blue-400">
          <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" />
          Plan A: Primary Route
        </span>
        <span className="inline-flex items-center gap-2 font-medium text-amber-700 dark:text-amber-400">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
          Plan B: Backup Exam / Route
        </span>
        <span className="inline-flex items-center gap-2 font-medium text-violet-700 dark:text-violet-400">
          <span className="h-2.5 w-2.5 rounded-sm bg-violet-600" />
          Plan C: Safety-Net Path
        </span>
      </div>

      {/* Plan A Main Visual Route Map */}
      {(filter === 'all' || filter === 'A') && (
        <section className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/40 dark:bg-blue-950/20 p-6">
          <div className="mb-5">
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
              Plan A · Primary Career Route
            </p>
            <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
              Step-by-step milestone map
            </h2>
          </div>

          <div className="space-y-3">
            {activeCareer.steps.map((step, idx) => (
              <div key={step.id || idx}>
                <div className="rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-white dark:bg-slate-900 p-5 flex flex-col md:flex-row md:items-center gap-4">
                  <div className="flex items-center gap-3.5 md:w-56 shrink-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white shrink-0">
                      <StepIcon type={step.milestoneType} />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        Step {step.order || idx + 1} · {step.duration}
                      </p>
                      <p className="text-xs font-medium text-blue-700 dark:text-blue-400 capitalize">
                        {step.milestoneType}
                      </p>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {step.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {step.description}
                    </p>
                  </div>

                  {step.examNeeded && step.examNeeded.trim() && (
                    <button
                      type="button"
                      onClick={() => onOpenExam(step.examNeeded)}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{step.examNeeded}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {idx < activeCareer.steps.length - 1 && (
                  <div className="flex justify-center py-1 text-blue-400 dark:text-blue-500" aria-hidden="true">
                    <ArrowDown className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Plan B Backup Path */}
      {(filter === 'all' || filter === 'B') && activeCareer.planB && (
        <BackupPathCard
          label="Plan B"
          path={activeCareer.planB}
          tone="amber"
          onOpenExam={onOpenExam}
        />
      )}

      {/* Plan C Safety Net */}
      {(filter === 'all' || filter === 'C') && activeCareer.planC && (
        <BackupPathCard
          label="Plan C"
          path={activeCareer.planC}
          tone="violet"
          onOpenExam={onOpenExam}
        />
      )}

      <OfficialDisclaimer />
    </div>
  );
}
