import { ExternalLink, Info } from 'lucide-react';

interface OfficialDisclaimerProps {
  officialUrl?: string;
  compact?: boolean;
  label?: string;
}

export function OfficialDisclaimer({
  officialUrl,
  compact = false,
  label = 'Verify all exam details, dates, eligibility, and syllabus on the official website before applying.',
}: OfficialDisclaimerProps) {
  const safeHref =
    officialUrl && (officialUrl.startsWith('https://') || officialUrl.startsWith('http://'))
      ? officialUrl
      : '';

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
        <Info className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>Verify on the official website.</span>
        {safeHref && (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 underline underline-offset-2 whitespace-nowrap"
          >
            Official site
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3 text-sm text-amber-950 dark:text-amber-200">
      <div className="flex items-start gap-2.5">
        <Info className="h-4 w-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
        <p className="leading-relaxed text-xs sm:text-sm">{label}</p>
      </div>
      {safeHref && (
        <a
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold text-xs sm:text-sm text-amber-900 dark:text-amber-200 hover:underline underline-offset-2 whitespace-nowrap shrink-0"
        >
          Verify on the official website
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
    </div>
  );
}
