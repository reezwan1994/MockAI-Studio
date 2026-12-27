export type InterviewRound =
  | 'HR & Behavioral'
  | 'Technical & Role-Specific'
  | 'Situational';

export type DifficultyLevel =
  | 'Mid-Level (2-4 years)'
  | 'Senior (5+ years)'
  | 'Staff / Executive (8+ years)';

export type AppPhase = 'setup' | 'live' | 'scorecard';

export type SidebarSection =
  | 'new-interview'
  | 'saved-roles'
  | 'past-reports'
  | 'feedback-bank'
  | 'settings';

export interface InterviewConfig {
  id: string;
  targetRole: string;
  company: string;
  jobDescription: string;
  cvText: string;
  cvFileName?: string;
  interviewRound: InterviewRound;
  difficultyLevel: DifficultyLevel;
  focusDrill?: string;
  voiceName?: string;
}

export interface TranscriptEntry {
  id: string;
  speaker: 'interviewer' | 'candidate';
  text: string;
  timestampSeconds: number;
  questionNumber: number;
}

export interface SpeechMetrics {
  totalCandidateWords: number;
  totalCandidateSpeakingSeconds: number;
  estimatedWpm: number;
  fillerOccurrences: number;
}

export interface QuestionReview {
  questionNumber: number;
  topicLabel: string;
  questionType: string;
  questionText: string;
  candidateResponse: string;
  aiAnalysis: string;
  score: number;
  isWeakest: boolean;
  upgradedSampleAnswer: string;
  keyPillars: string[];
}

export interface ScorecardStrengthOrGap {
  title: string;
  detail: string;
}

export interface InterviewScorecard {
  id: string;
  createdAt: string;
  config: InterviewConfig;
  durationSeconds: number;
  overallScore: number;
  readinessLabel: string;
  benchmarkSummary: string;
  breakdown: {
    roleFit: number;
    technicalCompetence: number;
    communication: number;
  };
  topStrengths: ScorecardStrengthOrGap[];
  gapsAndRedFlags: ScorecardStrengthOrGap[];
  deliveryAnalytics: {
    eyeContactScore: number;
    eyeContactNote: string;
    speechPaceWpm: number;
    speechPaceStatus: 'Optimal' | 'Slightly Fast' | 'Slightly Slow';
    speechPaceNote: string;
    fillerWordsPerMin: number;
    fillerSummary: string;
    toneFluencyScore: number;
    toneNote: string;
    videoPresenceSummary: string;
  };
  questionReviews: QuestionReview[];
  nextRoundRecommendation: string;
  transcript: TranscriptEntry[];
}

export interface SavedRolePreset {
  id: string;
  targetRole: string;
  company: string;
  jobDescription: string;
  interviewRound: InterviewRound;
  difficultyLevel: DifficultyLevel;
  savedAt: string;
}
