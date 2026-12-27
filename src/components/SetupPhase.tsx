import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Search,
  Sparkles,
  UploadCloud,
  VideoOff,
  X,
} from 'lucide-react';
import type {
  DifficultyLevel,
  InterviewConfig,
  InterviewRound,
} from '../types/interview';
import { computeRmsLevel } from '../utils/audioPcm';

interface SetupPhaseProps {
  initialConfig: InterviewConfig;
  onStartInterview: (config: InterviewConfig, stream: MediaStream) => void;
  onSaveRole: (config: InterviewConfig) => void;
  voiceName: string;
}

const SAMPLE_ROLE = 'Senior Product Manager';
const SAMPLE_COMPANY = 'Stripe';
const SAMPLE_JD = `About the Role:
We are seeking an experienced Senior Product Manager to lead our Checkout & Conversion Growth team. You will partner closely with engineering, design, data science, and enterprise sales to drive measurable improvements in global payment conversion and developer adoption.

Requirements:
- 5+ years of product management experience owning high-scale B2B or fintech/SaaS products.
- Proven track record leading cross-functional teams through ambiguous 0-to-1 and optimization launches.
- Strong analytical fluency (SQL, experimentation frameworks, funnel diagnostics, cohort retention).
- Experience communicating executive roadmaps and navigating competing stakeholder priorities.
- Familiarity with API-first developer platforms, latency optimization, and compliance trade-offs.`;

const SAMPLE_CV = `Alex Chen — Senior Product Manager
Experience:
1. Lead Product Manager, Growth & Checkout — TechCorp (2023–Present)
- Owned the end-to-end checkout redesign across 18 markets, reducing drop-off by 28% and lifting annual GMV conversion by $42M.
- Led a 14-person cross-functional squad (6 engineers, 2 designers, 2 data scientists) to ship one-click wallet onboarding in 10 weeks.
- Partnered with infrastructure engineering to cut p95 checkout API latency by 42% (from 680ms to 395ms) ahead of peak holiday traffic.

2. Product Manager, Platform APIs — FinFlow Systems (2020–2023)
- Launched self-serve webhook observability dashboard used by 3,400+ merchant engineering teams, cutting integration support tickets by 35%.
- Authored PRDs, ran 25+ A/B pricing and onboarding experiments, and built Looker/SQL dashboards for weekly executive reviews.

Skills: Product Strategy, A/B Experimentation, SQL, Funnel Analytics, API Platforms, Cross-Functional Leadership, Agile Delivery.`;

export function SetupPhase({
  initialConfig,
  onStartInterview,
  onSaveRole,
  voiceName,
}: SetupPhaseProps) {
  const [targetRole, setTargetRole] = useState(initialConfig.targetRole);
  const [company, setCompany] = useState(initialConfig.company);
  const [jobDescription, setJobDescription] = useState(initialConfig.jobDescription);
  const [cvText, setCvText] = useState(initialConfig.cvText);
  const [cvFileName, setCvFileName] = useState(initialConfig.cvFileName || '');
  const [interviewRound, setInterviewRound] = useState<InterviewRound>(
    initialConfig.interviewRound
  );
  const [difficultyLevel, setDifficultyLevel] = useState<DifficultyLevel>(
    initialConfig.difficultyLevel
  );
  const [focusDrill, setFocusDrill] = useState(initialConfig.focusDrill || '');
  const [cvMode, setCvMode] = useState<'upload' | 'paste'>(
    initialConfig.cvText && !initialConfig.cvFileName ? 'paste' : 'upload'
  );
  const [isParsingCv, setIsParsingCv] = useState(false);
  const [cvError, setCvError] = useState<string | null>(null);
  const [roleSavedToast, setRoleSavedToast] = useState(false);

  // Camera & Mic state
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [mediaStatus, setMediaStatus] = useState<'idle' | 'requesting' | 'ready' | 'error'>('idle');
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const handedOffRef = useRef(false);

  // Sync initialConfig when loaded from Saved Roles or Drill Weak Areas
  useEffect(() => {
    setTargetRole(initialConfig.targetRole);
    setCompany(initialConfig.company);
    setJobDescription(initialConfig.jobDescription);
    setCvText(initialConfig.cvText);
    setCvFileName(initialConfig.cvFileName || '');
    setInterviewRound(initialConfig.interviewRound);
    setDifficultyLevel(initialConfig.difficultyLevel);
    setFocusDrill(initialConfig.focusDrill || '');
  }, [initialConfig]);

  // Attach media stream to preview video and mic meter
  useEffect(() => {
    if (!mediaStream) return;
    if (videoRef.current) {
      videoRef.current.srcObject = mediaStream;
    }

    const AudioCtx = window.AudioContext;
    const ctx = new AudioCtx();
    void ctx.resume();
    audioCtxRef.current = ctx;
    const source = ctx.createMediaStreamSource(mediaStream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const dataArray = new Float32Array(analyser.fftSize);

    const tick = () => {
      analyser.getFloatTimeDomainData(dataArray);
      setMicLevel(computeRmsLevel(dataArray));
      animFrameRef.current = requestAnimationFrame(tick);
    };
    animFrameRef.current = requestAnimationFrame(tick);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, [mediaStream]);

  // Cleanup stream only if unmounted WITHOUT starting interview
  useEffect(() => {
    return () => {
      if (!handedOffRef.current && mediaStream) {
        mediaStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [mediaStream]);

  const requestCameraAndMic = async () => {
    setMediaStatus('requesting');
    setMediaError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      setMediaStream(stream);
      setMediaStatus('ready');
    } catch (err) {
      setMediaStatus('error');
      const msg =
        err instanceof Error
          ? err.message
          : 'Camera or microphone access was denied. Please allow access in your browser bar.';
      setMediaError(msg);
    }
  };

  const handleFileUpload = async (file: File) => {
    setCvError(null);
    if (file.size > 10 * 1024 * 1024) {
      setCvError('File exceeds 10 MB limit.');
      return;
    }

    setIsParsingCv(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 35000);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunkSize, bytes.length)));
      }
      const base64Data = btoa(binary);

      const res = await fetch('/api/parse-cv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          base64Data,
        }),
      });
      const rawText = await res.text();
      let data: { text?: string; error?: string } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(
          res.ok ? 'Invalid response from resume parser.' : `Resume extraction failed (${res.status}).`
        );
      }
      if (!res.ok) {
        throw new Error(data.error || 'Failed to parse resume.');
      }
      setCvText(data.text || '');
      setCvFileName(file.name);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setCvError('Resume extraction timed out. Please try a smaller file or paste your CV text.');
      } else {
        setCvError(err instanceof Error ? err.message : 'Unable to process resume file.');
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsParsingCv(false);
    }
  };

  const handleLoadSample = () => {
    setTargetRole(SAMPLE_ROLE);
    setCompany(SAMPLE_COMPANY);
    setJobDescription(SAMPLE_JD);
    setCvText(SAMPLE_CV);
    setCvFileName('alex_chen_product_manager_cv.txt');
    setCvError(null);
  };

  const handleSaveRoleClick = () => {
    if (!targetRole.trim() || !jobDescription.trim()) return;
    onSaveRole({
      id: initialConfig.id,
      targetRole: targetRole.trim(),
      company: company.trim(),
      jobDescription: jobDescription.trim(),
      cvText: cvText.trim(),
      cvFileName,
      interviewRound,
      difficultyLevel,
      focusDrill: focusDrill.trim() || undefined,
      voiceName,
    });
    setRoleSavedToast(true);
    setTimeout(() => setRoleSavedToast(false), 2200);
  };

  const hasRole = targetRole.trim().length > 1;
  const hasJd = jobDescription.trim().length >= 30;
  const hasCv = cvText.trim().length >= 30;
  const hasMedia = mediaStatus === 'ready' && mediaStream !== null;
  const canStart = hasRole && hasJd && hasCv && hasMedia && !isParsingCv;

  const missingRequirements: string[] = [];
  if (!hasRole) missingRequirements.push('Target Job Role');
  if (!hasJd) missingRequirements.push('Job Description');
  if (!hasCv) missingRequirements.push('CV / Resume');
  if (!hasMedia) missingRequirements.push('Active Camera & Mic');

  const handleStart = () => {
    if (!canStart || !mediaStream) return;
    handedOffRef.current = true;
    onStartInterview(
      {
        id: crypto.randomUUID(),
        targetRole: targetRole.trim(),
        company: company.trim(),
        jobDescription: jobDescription.trim(),
        cvText: cvText.trim(),
        cvFileName: cvFileName || undefined,
        interviewRound,
        difficultyLevel,
        focusDrill: focusDrill.trim() || undefined,
        voiceName,
      },
      mediaStream
    );
  };

  return (
    <div className="flex-1 min-w-0 bg-slate-50 px-8 py-7">
      <div className="max-w-5xl mx-auto">
        {/* Page Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Set Up Your Mock Interview
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Load your target role, job description, resume, and verify your webcam and microphone before entering the live video room.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleLoadSample}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              Fill Sample Role &amp; CV
            </button>
            <button
              type="button"
              onClick={handleSaveRoleClick}
              disabled={!hasRole || !hasJd}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-slate-500" />
              {roleSavedToast ? 'Saved to Roles' : 'Save Role'}
            </button>
          </div>
        </div>

        {/* 3-Step Horizontal Progress Stepper */}
        <div className="grid grid-cols-3 border border-slate-200 rounded-xl bg-white overflow-hidden mb-6">
          <div className="px-4 py-3 text-center text-sm font-semibold text-indigo-700 bg-indigo-50/70 border-r border-slate-200">
            1. Setup &amp; Camera Check
          </div>
          <div className="px-4 py-3 text-center text-sm font-medium text-slate-400 border-r border-slate-200">
            2. Live Video Interview
          </div>
          <div className="px-4 py-3 text-center text-sm font-medium text-slate-400">
            3. Scorecard &amp; Feedback
          </div>
        </div>

        {focusDrill && (
          <div className="mb-6 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center justify-between gap-4">
            <div className="text-sm text-amber-900">
              <span className="font-semibold">Targeted Drill Mode:</span> Focusing on{' '}
              <span className="underline decoration-amber-400">{focusDrill}</span>
            </div>
            <button
              type="button"
              onClick={() => setFocusDrill('')}
              className="text-xs font-medium text-amber-800 hover:text-amber-950 whitespace-nowrap"
            >
              Clear Focus
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Columns: Role, JD, CV, Round */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="target-role"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Target Job Role
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="target-role"
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="e.g. Senior Product Manager"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="company-name"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Company <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  id="company-name"
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="e.g. Stripe"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="job-description"
                  className="block text-sm font-medium text-slate-800"
                >
                  Job Description
                </label>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  {jobDescription.length.toLocaleString()} / 8,000 characters
                </span>
              </div>
              <textarea
                id="job-description"
                rows={5}
                maxLength={8000}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste the full job description, key responsibilities, and required technical or leadership qualifications..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-y"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-slate-800">CV / Resume</span>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setCvMode('upload')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      cvMode === 'upload'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Upload File
                  </button>
                  <button
                    type="button"
                    onClick={() => setCvMode('paste')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      cvMode === 'paste'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Paste / Edit Text
                  </button>
                </div>
              </div>

              {cvMode === 'upload' ? (
                <div>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) void handleFileUpload(file);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl px-4 py-5 text-center cursor-pointer transition-colors ${
                      isDragging
                        ? 'border-indigo-500 bg-indigo-50/50'
                        : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,.txt,.md"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void handleFileUpload(file);
                      }}
                    />
                    {isParsingCv ? (
                      <div className="flex items-center justify-center gap-2 text-sm text-indigo-700 font-medium">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Extracting resume content...
                      </div>
                    ) : (
                      <div className="flex items-center justify-center gap-3">
                        <UploadCloud className="w-5 h-5 text-slate-400 shrink-0" />
                        <div className="text-left">
                          <div className="text-sm font-medium text-slate-700">
                            Drag and drop your resume here, or click to browse
                          </div>
                          <div className="text-xs text-slate-400">
                            Supports PDF, DOCX, TXT (Max 10 MB)
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {cvFileName && hasCv && (
                    <div className="mt-2.5 flex items-center justify-between px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                      <span className="flex items-center gap-2 truncate">
                        <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="font-medium truncate">{cvFileName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-700 font-medium">Ready</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCvText('');
                          setCvFileName('');
                        }}
                        className="text-slate-400 hover:text-slate-700 ml-2"
                        aria-label="Remove resume"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <textarea
                  rows={5}
                  value={cvText}
                  onChange={(e) => setCvText(e.target.value)}
                  placeholder="Paste your CV / resume text including roles, projects, tools, and measurable outcomes..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-y"
                />
              )}

              {cvError && (
                <p className="mt-2 text-xs text-rose-600 font-medium">{cvError}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label
                  htmlFor="interview-round"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Interview Round
                </label>
                <select
                  id="interview-round"
                  value={interviewRound}
                  onChange={(e) => setInterviewRound(e.target.value as InterviewRound)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  <option value="HR & Behavioral">HR &amp; Behavioral</option>
                  <option value="Technical & Role-Specific">Technical &amp; Role-Specific</option>
                  <option value="Situational">Situational</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="difficulty-level"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Difficulty Level
                </label>
                <select
                  id="difficulty-level"
                  value={difficultyLevel}
                  onChange={(e) => setDifficultyLevel(e.target.value as DifficultyLevel)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  <option value="Mid-Level (2-4 years)">Mid-Level (2-4 years)</option>
                  <option value="Senior (5+ years)">Senior (5+ years)</option>
                  <option value="Staff / Executive (8+ years)">Staff / Executive (8+ years)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Right 5 Columns: Camera & Mic Check + Readiness Checklist */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Camera &amp; Microphone Check
                </h2>
                <span className="text-xs text-slate-500">
                  {hasMedia ? 'Feed Active' : 'Required to Begin'}
                </span>
              </div>

              <div className="aspect-video w-full rounded-lg bg-slate-900 overflow-hidden relative flex items-center justify-center border border-slate-200">
                {mediaStream ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover -scale-x-100"
                  />
                ) : (
                  <div className="text-center px-5">
                    <VideoOff className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                    <p className="text-xs text-slate-300 mb-3">
                      Enable your webcam and microphone so Sarah can conduct a live face-to-face interview and evaluate eye contact and delivery.
                    </p>
                    <button
                      type="button"
                      onClick={() => void requestCameraAndMic()}
                      disabled={mediaStatus === 'requesting'}
                      className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors inline-flex items-center gap-1.5"
                    >
                      {mediaStatus === 'requesting' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                      {mediaStatus === 'requesting' ? 'Requesting Access...' : 'Enable Camera & Mic'}
                    </button>
                  </div>
                )}

                {hasMedia && (
                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between bg-slate-950/75 backdrop-blur-sm px-3 py-1.5 rounded-lg text-xs text-white">
                    <span className="flex items-center gap-1.5">
                      <Mic className="w-3.5 h-3.5 text-emerald-400" />
                      Mic Level
                    </span>
                    <div className="w-28 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-75"
                        style={{ width: `${Math.max(6, Math.round(micLevel * 100))}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {mediaError && (
                <div className="mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                  <MicOff className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{mediaError}</span>
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
                <div className="text-xs font-semibold text-slate-700 mb-1">Pre-Flight Checklist</div>
                {[
                  { label: 'Target Job Role specified', done: hasRole },
                  { label: 'Job Description loaded', done: hasJd },
                  { label: 'CV / Resume loaded', done: hasCv },
                  { label: 'Camera & Microphone active', done: hasMedia },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between text-xs py-0.5"
                  >
                    <span className={item.done ? 'text-slate-700' : 'text-slate-400'}>
                      {item.label}
                    </span>
                    <CheckCircle2
                      className={`w-4 h-4 ${item.done ? 'text-emerald-600' : 'text-slate-200'}`}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Session Info & Primary Start CTA */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500 mb-4">
                6 targeted CV-anchored questions · Real-time voice &amp; webcam vision · Post-interview video scorecard
              </div>

              {!canStart && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">
                  Required before starting: {missingRequirements.join(', ')}.
                </p>
              )}

              <button
                type="button"
                onClick={handleStart}
                disabled={!canStart}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                Start Live Interview
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
