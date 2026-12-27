import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  RefreshCw,
  Sparkles,
  Target,
} from 'lucide-react';
import type { InterviewScorecard } from '../types/interview';

interface ScorecardPhaseProps {
  scorecard: InterviewScorecard;
  onPracticeNextRound: (scorecard: InterviewScorecard) => void;
  onDrillWeakAreas: (scorecard: InterviewScorecard) => void;
  onNewInterview: () => void;
}

export function ScorecardPhase({
  scorecard,
  onPracticeNextRound,
  onDrillWeakAreas,
  onNewInterview,
}: ScorecardPhaseProps) {
  const defaultIdx = Math.max(
    0,
    scorecard.questionReviews.findIndex((q) => q.isWeakest)
  );
  const [selectedQIndex, setSelectedQIndex] = useState(defaultIdx);
  const [showTranscript, setShowTranscript] = useState(false);

  const selectedReview =
    scorecard.questionReviews[selectedQIndex] || scorecard.questionReviews[0];

  const durationMins = Math.max(1, Math.round(scorecard.durationSeconds / 60));
  const formattedDate = new Date(scorecard.createdAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  // Circular score ring math
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const clampedScore = Math.max(0, Math.min(100, scorecard.overallScore));
  const strokeDashoffset = circumference - (clampedScore / 100) * circumference;

  const eyeRadius = 18;
  const eyeCirc = 2 * Math.PI * eyeRadius;
  const eyeScore = Math.max(0, Math.min(100, scorecard.deliveryAnalytics.eyeContactScore));
  const eyeOffset = eyeCirc - (eyeScore / 100) * eyeCirc;

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="flex-1 min-w-0 bg-slate-50 px-8 py-7">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-500 no-print">
          <button
            type="button"
            onClick={onNewInterview}
            className="hover:text-slate-900 transition-colors"
          >
            Interviews
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-slate-700 font-medium">{scorecard.config.targetRole}</span>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 font-semibold">AI Scorecard</span>
        </div>

        {/* Page Title & Action Row */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Interview Scorecard &amp; AI Performance Report
            </h1>
            <p className="text-sm text-slate-500 mt-1 flex flex-wrap items-center gap-2">
              <span>{scorecard.config.interviewRound}</span>
              {scorecard.config.company && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{scorecard.config.company}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{formattedDate}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{durationMins} min session</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 no-print shrink-0">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Save PDF Report
            </button>
            <button
              type="button"
              onClick={() => onDrillWeakAreas(scorecard)}
              className="px-3.5 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Target className="w-3.5 h-3.5" />
              Drill Weak Areas
            </button>
            <button
              type="button"
              onClick={() => onPracticeNextRound(scorecard)}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              Practice Next Round
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Top 3-Column Bento Grid: Readiness Score, Strengths, Focus Areas */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
          {/* Card 1: Overall Readiness Score */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
            <h2 className="text-base font-semibold text-slate-900 mb-4">
              Overall Readiness Score
            </h2>

            <div className="flex items-center gap-6">
              <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                <svg className="w-36 h-36 -rotate-90" viewBox="0 0 140 140">
                  <defs>
                    <linearGradient id="scoreRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#4F46E5" />
                      <stop offset="100%" stopColor="#10B981" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="12"
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="url(#scoreRingGrad)"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <div className="text-3xl font-bold text-slate-900 font-display tabular-nums">
                    {clampedScore}
                    <span className="text-sm font-medium text-slate-400">/100</span>
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-700 mt-0.5 px-2 leading-tight">
                    {scorecard.readinessLabel}
                  </div>
                </div>
              </div>

              <div className="flex-1 min-w-0 space-y-3">
                <div className="text-xs text-slate-500 leading-relaxed">
                  {scorecard.benchmarkSummary}
                </div>

                <div className="space-y-2.5 pt-1">
                  {[
                    { label: 'Role Fit', value: scorecard.breakdown.roleFit },
                    {
                      label: 'Technical Competence',
                      value: scorecard.breakdown.technicalCompetence,
                    },
                    { label: 'Communication', value: scorecard.breakdown.communication },
                  ].map((metric) => (
                    <div key={metric.label}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-600">{metric.label}</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {metric.value}%
                        </span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 rounded-full"
                          style={{ width: `${Math.max(0, Math.min(100, metric.value))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Top Content Strengths */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <h2 className="text-base font-semibold text-slate-900">Top Content Strengths</h2>
            </div>

            <ul className="space-y-3.5">
              {scorecard.topStrengths.map((item, idx) => (
                <li key={idx} className="text-sm">
                  <div className="font-semibold text-slate-900">{item.title}</div>
                  <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {item.detail}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Card 3: Key Gaps & Red Flags */}
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <h2 className="text-base font-semibold text-slate-900">
                Key Gaps &amp; Red Flags
              </h2>
            </div>

            <ul className="space-y-3.5">
              {scorecard.gapsAndRedFlags.map((item, idx) => (
                <li key={idx} className="text-sm">
                  <div className="font-semibold text-slate-900">{item.title}</div>
                  <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {item.detail}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Video Presence & Delivery Analytics */}
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Video Presence &amp; Delivery Analytics
            </h2>
            <span className="text-xs text-slate-500">
              Observed live via webcam vision &amp; vocal stream
            </span>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed mb-5">
            {scorecard.deliveryAnalytics.videoPresenceSummary}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Metric 1: Eye Contact */}
            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/40">
              <div className="text-xs font-medium text-slate-600 mb-3">
                Eye Contact &amp; Engagement
              </div>
              <div className="flex items-center gap-3">
                <svg className="w-11 h-11 -rotate-90 shrink-0" viewBox="0 0 44 44">
                  <circle
                    cx="22"
                    cy="22"
                    r={eyeRadius}
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="4"
                  />
                  <circle
                    cx="22"
                    cy="22"
                    r={eyeRadius}
                    fill="none"
                    stroke="#4F46E5"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={eyeCirc}
                    strokeDashoffset={eyeOffset}
                  />
                </svg>
                <div>
                  <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                    {eyeScore}%
                  </div>
                  <div className="text-xs text-slate-500 leading-snug">
                    {scorecard.deliveryAnalytics.eyeContactNote}
                  </div>
                </div>
              </div>
            </div>

            {/* Metric 2: Speech Pacing */}
            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/40">
              <div className="text-xs font-medium text-slate-600 mb-3">Speech Pacing</div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {scorecard.deliveryAnalytics.speechPaceWpm}
                </span>
                <span className="text-xs font-medium text-slate-500">WPM</span>
                <span className="text-xs font-semibold text-emerald-700">
                  · {scorecard.deliveryAnalytics.speechPaceStatus}
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-1.5 leading-snug">
                {scorecard.deliveryAnalytics.speechPaceNote}
              </div>
            </div>

            {/* Metric 3: Filler Word Count */}
            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/40">
              <div className="text-xs font-medium text-slate-600 mb-3">Filler Word Count</div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {scorecard.deliveryAnalytics.fillerWordsPerMin.toFixed(1)}
                </span>
                <span className="text-xs text-slate-500">/ min</span>
              </div>
              <div className="text-xs text-slate-500 mt-1.5 leading-snug">
                {scorecard.deliveryAnalytics.fillerSummary}
              </div>
            </div>

            {/* Metric 4: Tone & Vocal Confidence */}
            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/40">
              <div className="text-xs font-medium text-slate-600 mb-3">
                Tone &amp; Vocal Confidence
              </div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                    {scorecard.deliveryAnalytics.toneFluencyScore}%
                  </div>
                  <div className="text-xs text-slate-500 mt-1 leading-snug">
                    {scorecard.deliveryAnalytics.toneNote}
                  </div>
                </div>
                <div className="flex items-center gap-0.5 h-8 shrink-0" aria-hidden="true">
                  {[35, 65, 45, 85, 100, 60, 75, 40].map((h, i) => (
                    <span
                      key={i}
                      className="w-1 rounded-full bg-indigo-200"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Question-by-Question Review & Upgraded Sample Answers */}
        {scorecard.questionReviews.length > 0 && selectedReview && (
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Question-by-Question Review &amp; Upgraded Sample Answers
              </h2>
              <span className="text-xs text-slate-500">
                2 weakest responses highlighted for targeted rewriting
              </span>
            </div>

            {/* Question Selector Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-px mb-5">
              {scorecard.questionReviews.map((q, idx) => {
                const isSelected = idx === selectedQIndex;
                return (
                  <button
                    key={q.questionNumber}
                    type="button"
                    onClick={() => setSelectedQIndex(idx)}
                    className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
                      isSelected
                        ? 'border-indigo-600 text-indigo-700 font-semibold'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span>
                      Q{q.questionNumber}: {q.topicLabel}
                    </span>
                    {q.isWeakest && (
                      <span className="text-[11px] text-amber-700 font-semibold">
                        (Upgrade)
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Active Question Banner */}
            <div className="bg-indigo-50/60 border border-indigo-100 rounded-lg px-4 py-3 mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-slate-900">
                <span className="font-semibold">
                  Question {selectedReview.questionNumber} · {selectedReview.questionType}:
                </span>{' '}
                &ldquo;{selectedReview.questionText}&rdquo;
              </div>
              <div className="text-xs font-mono font-semibold text-indigo-800 tabular-nums shrink-0">
                Score: {selectedReview.score}/100
              </div>
            </div>

            {/* 2-Column Response Comparison */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="border border-slate-200 rounded-xl p-5 bg-slate-50/60 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-800 mb-2">
                    Your Response (Transcribed &amp; Analyzed)
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                    &ldquo;{selectedReview.candidateResponse}&rdquo;
                  </p>
                </div>

                <div className="mt-4 pt-3.5 border-t border-slate-200 text-xs text-slate-600 leading-relaxed">
                  <span className="font-semibold text-indigo-700 inline-flex items-center gap-1 mr-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    AI Analysis:
                  </span>
                  {selectedReview.aiAnalysis}
                </div>
              </div>

              <div className="border border-emerald-200 rounded-xl p-5 bg-emerald-50/40 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-emerald-900">
                      Upgraded Sample Answer (Using Your CV)
                    </span>
                    {selectedReview.isWeakest && (
                      <span className="text-[11px] font-semibold text-amber-800">
                        Priority Rewrite
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                    &ldquo;{selectedReview.upgradedSampleAnswer}&rdquo;
                  </p>
                </div>

                {selectedReview.keyPillars.length > 0 && (
                  <div className="mt-4 pt-3.5 border-t border-emerald-200/70 text-xs text-emerald-900 font-medium flex flex-wrap items-center gap-2">
                    {selectedReview.keyPillars.map((pillar, i) => (
                      <React.Fragment key={pillar}>
                        {i > 0 && (
                          <span className="text-emerald-400" aria-hidden="true">
                            ·
                          </span>
                        )}
                        <span>{pillar}</span>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Next Round Recommendation & Verbatim Transcript */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h3 className="text-sm font-semibold text-slate-900">
              Recommended Next Step
            </h3>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              {scorecard.nextRoundRecommendation}
            </p>
          </div>

          <div className="flex items-center gap-2.5 no-print shrink-0">
            <button
              type="button"
              onClick={() => onDrillWeakAreas(scorecard)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Drill Weak Areas
            </button>
            <button
              type="button"
              onClick={() => onPracticeNextRound(scorecard)}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors inline-flex items-center gap-1.5"
            >
              Start Next Round
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Full Transcript Accordion */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
          <button
            type="button"
            onClick={() => setShowTranscript((v) => !v)}
            className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
          >
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Full Session Transcript
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {scorecard.transcript.length} recorded turns across this interview
              </div>
            </div>
            {showTranscript ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {showTranscript && (
            <div className="px-6 pb-5 pt-2 border-t border-slate-100 space-y-3 max-h-96 overflow-y-auto">
              {scorecard.transcript.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No dialogue turns were captured during this session.
                </p>
              ) : (
                scorecard.transcript.map((entry) => (
                  <div key={entry.id} className="text-xs leading-relaxed flex gap-3">
                    <span className="font-mono text-slate-400 tabular-nums shrink-0 w-14">
                      Q{entry.questionNumber} ·{' '}
                      {Math.floor(entry.timestampSeconds / 60)}:
                      {String(entry.timestampSeconds % 60).padStart(2, '0')}
                    </span>
                    <div>
                      <span className="font-semibold text-slate-800 mr-1.5">
                        {entry.speaker === 'interviewer' ? 'Sarah:' : 'You:'}
                      </span>
                      <span className="text-slate-600">{entry.text}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
