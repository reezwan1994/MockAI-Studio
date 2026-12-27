import React, { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  FileBarChart2,
  MessageSquareQuote,
  Trash2,
} from 'lucide-react';
import type {
  InterviewScorecard,
  SavedRolePreset,
} from '../types/interview';
import type { AppSettings } from '../utils/storage';

interface SavedRolesViewProps {
  roles: SavedRolePreset[];
  onLoadRole: (role: SavedRolePreset) => void;
  onDeleteRole: (id: string) => void;
  onNewInterview: () => void;
}

export function SavedRolesView({
  roles,
  onLoadRole,
  onDeleteRole,
  onNewInterview,
}: SavedRolesViewProps) {
  return (
    <div className="flex-1 min-w-0 bg-slate-50 px-8 py-7">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Saved Roles</h1>
            <p className="text-sm text-slate-500 mt-1">
              Reuse saved target roles and job descriptions for rapid multi-round practice.
            </p>
          </div>
          <button
            type="button"
            onClick={onNewInterview}
            className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap"
          >
            New Interview Setup
          </button>
        </div>

        {roles.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <Bookmark className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h2 className="text-base font-semibold text-slate-900">No saved roles yet</h2>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Save any Target Role and Job Description from the interview setup screen to revisit it across HR, Technical, and Situational rounds.
            </p>
            <button
              type="button"
              onClick={onNewInterview}
              className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors"
            >
              Configure a Role
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {roles.map((role) => (
              <div
                key={role.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">
                        {role.targetRole}
                      </h3>
                      <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                        {role.company && (
                          <>
                            <span>{role.company}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{role.interviewRound}</span>
                        <span aria-hidden="true">·</span>
                        <span>{role.difficultyLevel}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteRole(role.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition-colors"
                      aria-label={`Delete ${role.targetRole}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 mt-3 line-clamp-3 leading-relaxed">
                    {role.jobDescription}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-400">
                    Saved {new Date(role.savedAt).toLocaleDateString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => onLoadRole(role)}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
                  >
                    Use in Setup
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface PastReportsViewProps {
  reports: InterviewScorecard[];
  onOpenReport: (report: InterviewScorecard) => void;
  onDeleteReport: (id: string) => void;
  onNewInterview: () => void;
}

export function PastReportsView({
  reports,
  onOpenReport,
  onDeleteReport,
  onNewInterview,
}: PastReportsViewProps) {
  return (
    <div className="flex-1 min-w-0 bg-slate-50 px-8 py-7">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Past Reports</h1>
            <p className="text-sm text-slate-500 mt-1">
              Review your completed mock interviews, video delivery metrics, and readiness progression.
            </p>
          </div>
          <button
            type="button"
            onClick={onNewInterview}
            className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap"
          >
            Start New Interview
          </button>
        </div>

        {reports.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <FileBarChart2 className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h2 className="text-base font-semibold text-slate-900">No interview reports yet</h2>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Complete a live video mock interview to receive a detailed readiness score, webcam presence breakdown, and rewritten sample answers.
            </p>
            <button
              type="button"
              onClick={onNewInterview}
              className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors"
            >
              Start Your First Interview
            </button>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4">Target Role</th>
                  <th className="py-3 px-4">Round</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Readiness</th>
                  <th className="py-3 px-4 text-right">Eye Contact</th>
                  <th className="py-3 px-4 text-right">Pace</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {reports.map((report) => (
                  <tr key={report.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">
                        {report.config.targetRole}
                      </div>
                      {report.config.company && (
                        <div className="text-xs text-slate-500">{report.config.company}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {report.config.interviewRound}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 tabular-nums">
                      {new Date(report.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-indigo-700 tabular-nums">
                      {report.overallScore}/100
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                      {report.deliveryAnalytics.eyeContactScore}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                      {report.deliveryAnalytics.speechPaceWpm} WPM
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenReport(report)}
                          className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 px-2 py-1"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteReport(report.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded"
                          aria-label="Delete report"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

interface FeedbackBankViewProps {
  reports: InterviewScorecard[];
  onNewInterview: () => void;
}

export function FeedbackBankView({ reports, onNewInterview }: FeedbackBankViewProps) {
  const upgrades = reports.flatMap((r) =>
    r.questionReviews
      .filter((q) => q.isWeakest || q.upgradedSampleAnswer)
      .map((q) => ({
        role: r.config.targetRole,
        round: r.config.interviewRound,
        date: r.createdAt,
        ...q,
      }))
  );

  return (
    <div className="flex-1 min-w-0 bg-slate-50 px-8 py-7">
      <div className="max-w-5xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Upgraded Sample Answers
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Your weakest spoken answers rewritten into high-impact, CV-grounded responses for quick rehearsal.
          </p>
        </div>

        {upgrades.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <MessageSquareQuote className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h2 className="text-base font-semibold text-slate-900">
              No upgraded answers collected yet
            </h2>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              After each mock interview, Sarah rewrites your weakest answers using real experience from your CV and stores them here.
            </p>
            <button
              type="button"
              onClick={onNewInterview}
              className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors"
            >
              Start a Mock Interview
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {upgrades.map((item, idx) => (
              <div
                key={`${item.questionNumber}-${idx}`}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-800">
                    {item.role} · Q{item.questionNumber} ({item.topicLabel})
                  </span>
                  <span>
                    {item.isWeakest ? 'Priority Rewrite · ' : ''}
                    Score: {item.score}/100
                  </span>
                </div>
                <div className="text-sm font-medium text-slate-900">
                  &ldquo;{item.questionText}&rdquo;
                </div>
                <div className="p-4 rounded-lg bg-emerald-50/50 border border-emerald-200 text-sm text-slate-800 leading-relaxed">
                  {item.upgradedSampleAnswer}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
}

export function SettingsView({ settings, onUpdateSettings }: SettingsViewProps) {
  const [name, setName] = useState(settings.candidateName);
  const [voiceName, setVoiceName] = useState(settings.voiceName);
  const [defaultCaptions, setDefaultCaptions] = useState(settings.defaultCaptions);
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      candidateName: name.trim() || 'Candidate',
      voiceName,
      defaultCaptions,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="flex-1 min-w-0 bg-slate-50 px-8 py-7">
      <div className="max-w-2xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Studio Settings</h1>
          <p className="text-sm text-slate-500 mt-1">
            Customize your candidate profile, hiring manager voice persona, and live call defaults.
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div>
            <label htmlFor="candidate-name" className="block text-sm font-medium text-slate-800 mb-1.5">
              Display Name
            </label>
            <input
              id="candidate-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="interviewer-voice" className="block text-sm font-medium text-slate-800 mb-1.5">
              Hiring Manager Voice Persona
            </label>
            <select
              id="interviewer-voice"
              value={voiceName}
              onChange={(e) =>
                setVoiceName(e.target.value as AppSettings['voiceName'])
              }
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="Kore">Kore — Warm, articulate executive tone (Default)</option>
              <option value="Zephyr">Zephyr — Bright, conversational lead</option>
              <option value="Charon">Charon — Calm, analytical engineering director</option>
              <option value="Puck">Puck — Energetic, fast-paced startup founder</option>
            </select>
          </div>

          <label className="flex items-center gap-3 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={defaultCaptions}
              onChange={(e) => setDefaultCaptions(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-sm text-slate-700">
              Enable live closed captions automatically during interviews
            </span>
          </label>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs text-emerald-700 font-medium">
              {saved ? 'Settings saved.' : ''}
            </span>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors"
            >
              Save Preferences
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
