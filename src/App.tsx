import { useState } from 'react';
import { Loader2, AlertCircle } from 'lucide-react';
import type {
  AppPhase,
  InterviewConfig,
  InterviewRound,
  InterviewScorecard,
  SavedRolePreset,
  SidebarSection,
} from './types/interview';
import {
  deleteReport,
  deleteRolePreset,
  loadPastReports,
  loadSavedRoles,
  loadSettings,
  saveReport,
  saveRolePreset,
  saveSettings,
  type AppSettings,
} from './utils/storage';
import { Sidebar } from './components/Sidebar';
import { SetupPhase } from './components/SetupPhase';
import {
  LiveInterviewPhase,
  type CompletedSessionPayload,
} from './components/LiveInterviewPhase';
import { ScorecardPhase } from './components/ScorecardPhase';
import {
  FeedbackBankView,
  PastReportsView,
  SavedRolesView,
  SettingsView,
} from './components/WorkspaceViews';

function createBlankConfig(voiceName: string): InterviewConfig {
  return {
    id: crypto.randomUUID(),
    targetRole: '',
    company: '',
    jobDescription: '',
    cvText: '',
    interviewRound: 'HR & Behavioral',
    difficultyLevel: 'Senior (5+ years)',
    voiceName,
  };
}

function getNextRound(current: InterviewRound): InterviewRound {
  if (current === 'HR & Behavioral') return 'Technical & Role-Specific';
  if (current === 'Technical & Role-Specific') return 'Situational';
  return 'HR & Behavioral';
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [savedRoles, setSavedRoles] = useState<SavedRolePreset[]>(() => loadSavedRoles());
  const [pastReports, setPastReports] = useState<InterviewScorecard[]>(() => loadPastReports());

  const [phase, setPhase] = useState<AppPhase>('setup');
  const [sidebarSection, setSidebarSection] = useState<SidebarSection>('new-interview');
  const [setupConfig, setSetupConfig] = useState<InterviewConfig>(() =>
    createBlankConfig(settings.voiceName)
  );
  const [activeConfig, setActiveConfig] = useState<InterviewConfig | null>(null);
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);

  const [isGeneratingScorecard, setIsGeneratingScorecard] = useState(false);
  const [scorecardError, setScorecardError] = useState<string | null>(null);
  const [activeScorecard, setActiveScorecard] = useState<InterviewScorecard | null>(null);
  const [lastCompletedPayload, setLastCompletedPayload] =
    useState<CompletedSessionPayload | null>(null);

  const handleStartInterview = (config: InterviewConfig, stream: MediaStream) => {
    setSetupConfig(config);
    setActiveConfig(config);
    setActiveStream(stream);
    setScorecardError(null);
    setPhase('live');
  };

  const generateScorecard = async (payload: CompletedSessionPayload) => {
    setIsGeneratingScorecard(true);
    setScorecardError(null);
    setLastCompletedPayload(payload);

    try {
      const res = await fetch('/api/interview/scorecard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const rawText = await res.text();
      let data;
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(
          res.ok ? 'Invalid response from scorecard generator.' : `Scorecard generation failed (${res.status}).`
        );
      }
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate scorecard.');
      }

      const fullScorecard: InterviewScorecard = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        config: payload.config,
        durationSeconds: payload.durationSeconds,
        transcript: payload.transcript,
        overallScore: data.overallScore,
        readinessLabel: data.readinessLabel,
        benchmarkSummary: data.benchmarkSummary,
        breakdown: data.breakdown,
        topStrengths: data.topStrengths,
        gapsAndRedFlags: data.gapsAndRedFlags,
        deliveryAnalytics: data.deliveryAnalytics,
        questionReviews: data.questionReviews,
        nextRoundRecommendation: data.nextRoundRecommendation,
      };

      setActiveScorecard(fullScorecard);
      setPastReports(saveReport(fullScorecard));
      setPhase('scorecard');
      setSidebarSection('past-reports');
    } catch (err) {
      setScorecardError(
        err instanceof Error ? err.message : 'Unable to evaluate interview session.'
      );
    } finally {
      setIsGeneratingScorecard(false);
    }
  };

  const handleFinishSession = (payload: CompletedSessionPayload) => {
    setActiveStream(null);
    setPhase('scorecard');
    void generateScorecard(payload);
  };

  const handleAbortToSetup = () => {
    if (activeStream) {
      activeStream.getTracks().forEach((t) => t.stop());
      setActiveStream(null);
    }
    setPhase('setup');
    setSidebarSection('new-interview');
  };

  const handleSaveRole = (config: InterviewConfig) => {
    const preset: SavedRolePreset = {
      id: crypto.randomUUID(),
      targetRole: config.targetRole,
      company: config.company,
      jobDescription: config.jobDescription,
      interviewRound: config.interviewRound,
      difficultyLevel: config.difficultyLevel,
      savedAt: new Date().toISOString(),
    };
    setSavedRoles(saveRolePreset(preset));
  };

  const handleLoadSavedRole = (role: SavedRolePreset) => {
    setSetupConfig((prev) => ({
      ...prev,
      id: crypto.randomUUID(),
      targetRole: role.targetRole,
      company: role.company,
      jobDescription: role.jobDescription,
      interviewRound: role.interviewRound,
      difficultyLevel: role.difficultyLevel,
      focusDrill: undefined,
    }));
    setPhase('setup');
    setSidebarSection('new-interview');
  };

  const handlePracticeNextRound = (scorecard: InterviewScorecard) => {
    setSetupConfig({
      ...scorecard.config,
      id: crypto.randomUUID(),
      interviewRound: getNextRound(scorecard.config.interviewRound),
      focusDrill: undefined,
    });
    setPhase('setup');
    setSidebarSection('new-interview');
  };

  const handleDrillWeakAreas = (scorecard: InterviewScorecard) => {
    const weakTopics = scorecard.questionReviews
      .filter((q) => q.isWeakest)
      .map((q) => q.topicLabel)
      .join(', ');
    const gapSummary =
      weakTopics ||
      scorecard.gapsAndRedFlags[0]?.title ||
      'STAR structure and quantified outcomes';

    setSetupConfig({
      ...scorecard.config,
      id: crypto.randomUUID(),
      focusDrill: gapSummary,
    });
    setPhase('setup');
    setSidebarSection('new-interview');
  };

  const handleSelectSidebar = (section: SidebarSection) => {
    setSidebarSection(section);
    if (section === 'new-interview') {
      setActiveScorecard(null);
      setPhase('setup');
    } else if (section === 'past-reports') {
      setActiveScorecard(null);
      setPhase('setup');
    } else if (phase !== 'live') {
      setActiveScorecard(null);
      setPhase('setup');
    }
  };

  // Phase 2: Full-viewport Live Video Studio
  if (phase === 'live' && activeConfig && activeStream) {
    return (
      <LiveInterviewPhase
        config={activeConfig}
        mediaStream={activeStream}
        defaultCaptions={settings.defaultCaptions}
        onFinishSession={handleFinishSession}
        onAbortToSetup={handleAbortToSetup}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeSection={sidebarSection}
        onSelectSection={handleSelectSidebar}
        savedRolesCount={savedRoles.length}
        pastReportsCount={pastReports.length}
        candidateName={settings.candidateName}
      />

      {phase === 'scorecard' && isGeneratingScorecard ? (
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mb-4">
            <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            Generating Your Interview &amp; Video Scorecard
          </h2>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md">
            Analyzing your spoken answers against the job description, reviewing webcam eye contact and pacing, and drafting upgraded sample responses from your CV...
          </p>
        </div>
      ) : phase === 'scorecard' && scorecardError ? (
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="max-w-md bg-white border border-rose-200 rounded-xl p-6 space-y-4">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
            <h2 className="text-base font-semibold text-slate-900">
              Scorecard Evaluation Failed
            </h2>
            <p className="text-xs text-slate-600">{scorecardError}</p>
            <div className="flex items-center justify-center gap-3">
              {lastCompletedPayload && (
                <button
                  type="button"
                  onClick={() => void generateScorecard(lastCompletedPayload)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
                >
                  Retry Evaluation
                </button>
              )}
              <button
                type="button"
                onClick={handleAbortToSetup}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Back to Setup
              </button>
            </div>
          </div>
        </div>
      ) : phase === 'scorecard' && activeScorecard && sidebarSection === 'past-reports' ? (
        <ScorecardPhase
          scorecard={activeScorecard}
          onPracticeNextRound={handlePracticeNextRound}
          onDrillWeakAreas={handleDrillWeakAreas}
          onNewInterview={() => {
            setPhase('setup');
            setSidebarSection('new-interview');
          }}
        />
      ) : sidebarSection === 'saved-roles' ? (
        <SavedRolesView
          roles={savedRoles}
          onLoadRole={handleLoadSavedRole}
          onDeleteRole={(id) => setSavedRoles(deleteRolePreset(id))}
          onNewInterview={() => {
            setPhase('setup');
            setSidebarSection('new-interview');
          }}
        />
      ) : sidebarSection === 'past-reports' ? (
        <PastReportsView
          reports={pastReports}
          onOpenReport={(report) => {
            setActiveScorecard(report);
            setPhase('scorecard');
          }}
          onDeleteReport={(id) => setPastReports(deleteReport(id))}
          onNewInterview={() => {
            setPhase('setup');
            setSidebarSection('new-interview');
          }}
        />
      ) : sidebarSection === 'feedback-bank' ? (
        <FeedbackBankView
          reports={pastReports}
          onNewInterview={() => {
            setPhase('setup');
            setSidebarSection('new-interview');
          }}
        />
      ) : sidebarSection === 'settings' ? (
        <SettingsView
          settings={settings}
          onUpdateSettings={(next) => {
            setSettings(saveSettings(next));
            setSetupConfig((prev) => ({ ...prev, voiceName: next.voiceName }));
          }}
        />
      ) : (
        <SetupPhase
          initialConfig={setupConfig}
          onStartInterview={handleStartInterview}
          onSaveRole={handleSaveRole}
          voiceName={settings.voiceName}
        />
      )}
    </div>
  );
}
