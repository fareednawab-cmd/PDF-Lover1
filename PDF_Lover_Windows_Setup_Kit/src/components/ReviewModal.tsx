import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  ClipboardCheck,
  User,
  Briefcase,
  Stamp,
  Trash2,
  ArrowUpRight,
} from 'lucide-react';
import { DocumentReviewState, ReviewDecisionEntry, ReviewStatus } from '../types/pdf';

interface ReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  fileName: string;
  activePage: number;
  reviewState: DocumentReviewState;
  initialDecision?: Exclude<ReviewStatus, 'pending'>;
  onSubmitDecision: (payload: {
    decision: Exclude<ReviewStatus, 'pending'>;
    reviewerName: string;
    reviewerRole?: string;
    comment: string;
    stampOnPage: boolean;
  }) => void;
  onClearDecision?: (id: string) => void;
  onJumpToPage?: (pageNumber: number) => void;
}

export const REVIEW_DECISION_META: Record<
  ReviewStatus,
  {
    label: string;
    stampLabel: string;
    color: string;
    badgeBg: string;
    badgeText: string;
  }
> = {
  pending: {
    label: 'Pending Review',
    stampLabel: 'PENDING',
    color: '#64748b',
    badgeBg: 'bg-slate-100 dark:bg-slate-800',
    badgeText: 'text-slate-600 dark:text-slate-300',
  },
  'in-review': {
    label: 'In Review',
    stampLabel: 'UNDER REVIEW',
    color: '#1769bb',
    badgeBg: 'bg-[#e8f1fb] dark:bg-blue-950/60',
    badgeText: 'text-[#1769bb] dark:text-[#7ca8dc]',
  },
  approved: {
    label: 'Approved',
    stampLabel: 'APPROVED',
    color: '#16a34a',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
  },
  'changes-requested': {
    label: 'Changes Requested',
    stampLabel: 'CHANGES REQUESTED',
    color: '#ea580c',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/50',
    badgeText: 'text-amber-700 dark:text-amber-300',
  },
  rejected: {
    label: 'Rejected',
    stampLabel: 'REJECTED',
    color: '#dc2626',
    badgeBg: 'bg-red-50 dark:bg-red-950/50',
    badgeText: 'text-red-700 dark:text-red-300',
  },
};

const QUICK_COMMENTS: Record<Exclude<ReviewStatus, 'pending'>, string[]> = {
  approved: [
    'Approved for final release.',
    'Reviewed and confirmed accurate.',
    'All terms verified — good to proceed.',
  ],
  'in-review': [
    'Currently under review by team.',
    'Checking figures and compliance details.',
    'Pending secondary sign-off.',
  ],
  'changes-requested': [
    'Please update section totals before approval.',
    'Requires missing signature or date.',
    'Needs minor formatting corrections.',
  ],
  rejected: [
    'Rejected — terms do not match agreement.',
    'Incorrect figures or incomplete documentation.',
    'Superseded by a newer revision.',
  ],
};

export const ReviewModal: React.FC<ReviewModalProps> = ({
  isOpen,
  onClose,
  fileName,
  activePage,
  reviewState,
  initialDecision = 'approved',
  onSubmitDecision,
  onClearDecision,
  onJumpToPage,
}) => {
  const [decision, setDecision] = useState<Exclude<ReviewStatus, 'pending'>>(initialDecision);
  const [reviewerName, setReviewerName] = useState<string>(() => {
    try {
      return localStorage.getItem('pdf-lover-reviewer-name') || 'Document Reviewer';
    } catch {
      return 'Document Reviewer';
    }
  });
  const [reviewerRole, setReviewerRole] = useState<string>(() => {
    try {
      return localStorage.getItem('pdf-lover-reviewer-role') || '';
    } catch {
      return '';
    }
  });
  const [comment, setComment] = useState('');
  const [stampOnPage, setStampOnPage] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDecision(initialDecision);
      setError(null);
      setComment('');
    }
  }, [isOpen, initialDecision]);

  if (!isOpen) return null;

  const statusMeta = REVIEW_DECISION_META[reviewState.status];

  const decisionCards: Array<{
    id: Exclude<ReviewStatus, 'pending'>;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }> = [
    {
      id: 'approved',
      title: 'Approve',
      subtitle: 'Sign off & mark ready',
      icon: CheckCircle2,
      accent: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      id: 'in-review',
      title: 'In Review',
      subtitle: 'Mark actively checking',
      icon: Clock,
      accent: 'text-[#1769bb] dark:text-[#7ca8dc]',
    },
    {
      id: 'changes-requested',
      title: 'Request Changes',
      subtitle: 'Needs edits before approval',
      icon: AlertTriangle,
      accent: 'text-amber-600 dark:text-amber-400',
    },
    {
      id: 'rejected',
      title: 'Reject',
      subtitle: 'Decline with reason',
      icon: XCircle,
      accent: 'text-red-600 dark:text-red-400',
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = reviewerName.trim();
    if (!cleanName) {
      setError('Please enter your reviewer name.');
      return;
    }
    if ((decision === 'rejected' || decision === 'changes-requested') && !comment.trim()) {
      setError('Please include a brief reason or note when rejecting or requesting changes.');
      return;
    }

    try {
      localStorage.setItem('pdf-lover-reviewer-name', cleanName);
      localStorage.setItem('pdf-lover-reviewer-role', reviewerRole.trim());
    } catch {
      // ignore storage failure
    }

    onSubmitDecision({
      decision,
      reviewerName: cleanName,
      reviewerRole: reviewerRole.trim() || undefined,
      comment: comment.trim(),
      stampOnPage,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#123b70] text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardCheck className="w-5 h-5 text-[#7ca8dc] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold tracking-tight">
                Document Review &amp; Approval
              </h2>
              <p className="text-[11px] text-[#b8d0ef] truncate">
                {fileName} · Page {activePage}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wide ${statusMeta.badgeBg} ${statusMeta.badgeText}`}
            >
              {statusMeta.label}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#b8d0ef] hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Decision Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
              Select Review Action
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {decisionCards.map((card) => {
                const Icon = card.icon;
                const active = decision === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setDecision(card.id);
                      setError(null);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-[#1769bb] bg-[#eef5fc] dark:bg-blue-950/35 ring-1 ring-[#1769bb]'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <Icon className={`w-5 h-5 mb-1.5 ${card.accent}`} />
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {card.title}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {card.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reviewer Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                <User className="w-3.5 h-3.5 text-slate-400" />
                Reviewer Name
              </label>
              <input
                type="text"
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder="e.g. Fareed Nawab"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                Role / Department (Optional)
              </label>
              <input
                type="text"
                value={reviewerRole}
                onChange={(e) => setReviewerRole(e.target.value)}
                placeholder="e.g. Finance Director, Legal"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb]"
              />
            </div>
          </div>

          {/* Review Note + Quick Templates */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Review Notes / Reason{' '}
                {(decision === 'rejected' || decision === 'changes-requested') && (
                  <span className="text-red-500">*</span>
                )}
              </label>
              <span className="text-[10px] text-slate-400">
                Quick templates:
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 mb-2">
              {QUICK_COMMENTS[decision].map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  onClick={() => {
                    setComment(tpl);
                    setError(null);
                  }}
                  className="px-2 py-1 text-[11px] rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-[#eef5fc] dark:hover:bg-blue-950/50 text-slate-700 dark:text-slate-300 hover:text-[#1769bb] transition-colors cursor-pointer"
                >
                  {tpl}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={comment}
              onChange={(e) => {
                setComment(e.target.value);
                setError(null);
              }}
              placeholder="Add approval notes, review feedback, or rejection reason..."
              className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1769bb] resize-none"
            />
          </div>

          {/* Stamp Toggle */}
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 cursor-pointer">
            <input
              type="checkbox"
              checked={stampOnPage}
              onChange={(e) => setStampOnPage(e.target.checked)}
              className="rounded border-slate-300 text-[#1769bb] w-4 h-4"
            />
            <Stamp className="w-4 h-4 text-[#1769bb] dark:text-[#7ca8dc] shrink-0" />
            <div className="text-xs text-slate-700 dark:text-slate-300">
              <span className="font-semibold">
                Place &quot;{REVIEW_DECISION_META[decision].stampLabel}&quot; stamp on Page {activePage}
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Adds a draggable status stamp with reviewer name and date that burns into exported PDFs.
              </span>
            </div>
          </label>

          {error && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          {/* Decision Audit History */}
          {reviewState.decisions.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Review Audit Trail ({reviewState.decisions.length})
                </h3>
                <span className="text-[10px] text-slate-400">
                  Embedded inside saved PDFs
                </span>
              </div>

              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {reviewState.decisions.map((entry: ReviewDecisionEntry) => {
                  const meta = REVIEW_DECISION_META[entry.decision];
                  return (
                    <div
                      key={entry.id}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${meta.badgeBg} ${meta.badgeText}`}
                          >
                            {meta.label}
                          </span>
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {entry.reviewerName}
                          </span>
                          {entry.reviewerRole && (
                            <span className="text-[11px] text-slate-500">
                              · {entry.reviewerRole}
                            </span>
                          )}
                        </div>
                        {entry.comment && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            {entry.comment}
                          </p>
                        )}
                        <p className="text-[10px] font-mono text-slate-400">
                          {new Date(entry.timestamp).toLocaleString()} · Page {entry.pageNumber}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {onJumpToPage && (
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToPage(entry.pageNumber);
                              onClose();
                            }}
                            className="p-1 text-slate-400 hover:text-[#1769bb] rounded cursor-pointer"
                            title={`Jump to Page ${entry.pageNumber}`}
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onClearDecision && (
                          <button
                            type="button"
                            onClick={() => onClearDecision(entry.id)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                            title="Remove decision"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Submit */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white rounded-lg shadow-sm transition-colors cursor-pointer"
              style={{ backgroundColor: REVIEW_DECISION_META[decision].color }}
            >
              Record {REVIEW_DECISION_META[decision].label}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
