import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Captions,
  FileText,
  HelpCircle,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import type {
  InterviewConfig,
  SpeechMetrics,
  TranscriptEntry,
} from '../types/interview';
import {
  PcmAudioPlayer,
  computeRmsLevel,
  downsampleTo16kHz,
  float32ToPcm16Base64,
} from '../utils/audioPcm';

export interface CompletedSessionPayload {
  config: InterviewConfig;
  transcript: TranscriptEntry[];
  durationSeconds: number;
  visionObservations: string[];
  speechMetrics: SpeechMetrics;
  webcamSnapshots: string[];
}

interface LiveInterviewPhaseProps {
  config: InterviewConfig;
  mediaStream: MediaStream;
  defaultCaptions: boolean;
  onFinishSession: (payload: CompletedSessionPayload) => void;
  onAbortToSetup: () => void;
}

const FILLER_REGEX = /\b(um|uh|er|ah|like|you know|sort of|kind of|basically|literally)\b/gi;

export function LiveInterviewPhase({
  config,
  mediaStream,
  defaultCaptions,
  onFinishSession,
  onAbortToSetup,
}: LiveInterviewPhaseProps) {
  const [connectionState, setConnectionState] = useState<'connecting' | 'live' | 'error'>('connecting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [questionNumber, setQuestionNumber] = useState(1);
  const [topicLabel, setTopicLabel] = useState('Opening & Background');
  const [activeQuestionText, setActiveQuestionText] = useState(
    'Connecting to Sarah for your first CV-anchored question...'
  );

  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(defaultCaptions);
  const [showNotesDrawer, setShowNotesDrawer] = useState(false);
  const [personalNotes, setPersonalNotes] = useState('');
  const [textReply, setTextReply] = useState('');
  const [isEnding, setIsEnding] = useState(false);

  const [micLevel, setMicLevel] = useState(0);
  const [sarahLevel, setSarahLevel] = useState(0);
  const [captionSpeaker, setCaptionSpeaker] = useState<'Sarah' | 'You'>('Sarah');
  const [captionText, setCaptionText] = useState('Joining video call...');

  const candidateVideoRef = useRef<HTMLVideoElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);

  // Refs to avoid stale closures inside onaudioprocess / intervals / ws handlers
  const isMicMutedRef = useRef(false);
  const isCamOffRef = useRef(false);
  const questionNumberRef = useRef(1);
  const elapsedSecondsRef = useRef(0);
  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const visionObservationsRef = useRef<string[]>([]);
  const webcamSnapshotsRef = useRef<string[]>([]);
  const pendingSpeakerRef = useRef<'interviewer' | 'candidate' | null>(null);
  const pendingTextRef = useRef('');
  const candidateTurnStartMsRef = useRef<number | null>(null);
  const candidateSpeakingMsRef = useRef(0);
  const candidateWordsRef = useRef(0);
  const candidateFillersRef = useRef(0);
  const endedRef = useRef(false);
  const endTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    isMicMutedRef.current = isMicMuted;
    mediaStream.getAudioTracks().forEach((track) => {
      track.enabled = !isMicMuted;
    });
  }, [isMicMuted, mediaStream]);

  useEffect(() => {
    isCamOffRef.current = isCamOff;
    mediaStream.getVideoTracks().forEach((track) => {
      track.enabled = !isCamOff;
    });
  }, [isCamOff, mediaStream]);

  useEffect(() => {
    playerRef.current?.setMuted(isSpeakerMuted);
  }, [isSpeakerMuted]);

  const flushPendingTranscript = () => {
    const speaker = pendingSpeakerRef.current;
    const text = pendingTextRef.current.trim();
    if (!speaker || !text) {
      pendingSpeakerRef.current = null;
      pendingTextRef.current = '';
      return;
    }

    if (speaker === 'candidate') {
      const words = text.split(/\s+/).filter(Boolean).length;
      candidateWordsRef.current += words;
      const matches = text.match(FILLER_REGEX);
      if (matches) {
        candidateFillersRef.current += matches.length;
      }
      if (candidateTurnStartMsRef.current) {
        candidateSpeakingMsRef.current += Math.max(
          1000,
          Date.now() - candidateTurnStartMsRef.current
        );
        candidateTurnStartMsRef.current = null;
      }
    }

    const last = transcriptRef.current[transcriptRef.current.length - 1];
    if (
      last &&
      last.speaker === speaker &&
      last.questionNumber === questionNumberRef.current &&
      elapsedSecondsRef.current - last.timestampSeconds < 4
    ) {
      last.text = `${last.text} ${text}`.trim();
    } else {
      transcriptRef.current.push({
        id: crypto.randomUUID(),
        speaker,
        text,
        timestampSeconds: elapsedSecondsRef.current,
        questionNumber: questionNumberRef.current,
      });
    }

    pendingSpeakerRef.current = null;
    pendingTextRef.current = '';
  };

  const triggerFinish = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    setIsEnding(true);
    flushPendingTranscript();

    if (endTimeoutRef.current) {
      window.clearTimeout(endTimeoutRef.current);
    }
    try {
      wsRef.current?.close();
    } catch {
      // ignore
    }
    playerRef.current?.dispose();
    mediaStream.getTracks().forEach((t) => t.stop());

    const totalWords = candidateWordsRef.current;
    const totalSpeakingSec = Math.max(
      1,
      Math.round(candidateSpeakingMsRef.current / 1000)
    );
    const estimatedWpm =
      totalWords > 5 ? Math.round((totalWords / totalSpeakingSec) * 60) : 0;

    onFinishSession({
      config,
      transcript: transcriptRef.current,
      durationSeconds: elapsedSecondsRef.current,
      visionObservations: visionObservationsRef.current,
      speechMetrics: {
        totalCandidateWords: totalWords,
        totalCandidateSpeakingSeconds: totalSpeakingSec,
        estimatedWpm,
        fillerOccurrences: candidateFillersRef.current,
      },
      webcamSnapshots: webcamSnapshotsRef.current,
    });
  };

  useEffect(() => {
    if (candidateVideoRef.current) {
      candidateVideoRef.current.srcObject = mediaStream;
    }

    const timerId = window.setInterval(() => {
      elapsedSecondsRef.current += 1;
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    const player = new PcmAudioPlayer((lvl) => setSarahLevel(lvl));
    player.setMuted(isSpeakerMuted);
    playerRef.current = player;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/interview`);
    wsRef.current = ws;

    let inputAudioCtx: AudioContext | null = null;
    let processor: ScriptProcessorNode | null = null;
    let videoInterval: number | null = null;
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 270;
    const ctx2d = canvas.getContext('2d');

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'init', config }));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {
          type: string;
          data?: string;
          text?: string;
          message?: string;
          questionNumber?: number;
          topicLabel?: string;
          questionText?: string;
          visualObservation?: string;
          interviewEnded?: boolean;
        };

        if (msg.type === 'ready') {
          setConnectionState('live');

          // Start 16kHz PCM audio streaming (with fallback downsampling if browser AudioContext rejects 16000)
          try {
            inputAudioCtx = new AudioContext({ sampleRate: 16000 });
          } catch {
            inputAudioCtx = new AudioContext();
          }
          void inputAudioCtx.resume();
          const source = inputAudioCtx.createMediaStreamSource(mediaStream);
          processor = inputAudioCtx.createScriptProcessor(4096, 1, 1);
          source.connect(processor);
          processor.connect(inputAudioCtx.destination);

          const ctxSampleRate = inputAudioCtx.sampleRate;
          processor.onaudioprocess = (e) => {
            if (isMicMutedRef.current || ws.readyState !== WebSocket.OPEN) {
              setMicLevel(0);
              return;
            }
            const rawChannelData = e.inputBuffer.getChannelData(0);
            const pcm16kData = downsampleTo16kHz(rawChannelData, ctxSampleRate);
            setMicLevel(computeRmsLevel(pcm16kData));
            const base64Pcm = float32ToPcm16Base64(pcm16kData);
            ws.send(JSON.stringify({ type: 'audio', data: base64Pcm }));
          };

          // Start 1 FPS JPEG webcam streaming to Gemini Live
          let frameTick = 0;
          videoInterval = window.setInterval(() => {
            if (
              isCamOffRef.current ||
              ws.readyState !== WebSocket.OPEN ||
              !candidateVideoRef.current ||
              !ctx2d ||
              candidateVideoRef.current.readyState < 2
            ) {
              return;
            }
            ctx2d.drawImage(candidateVideoRef.current, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
            const base64Jpeg = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
            ws.send(JSON.stringify({ type: 'video', data: base64Jpeg }));

            // Store up to 4 spaced snapshots for multimodal post-interview scorecard
            frameTick += 1;
            if (
              (frameTick === 4 || frameTick === 35 || frameTick === 75 || frameTick === 120) &&
              webcamSnapshotsRef.current.length < 4
            ) {
              webcamSnapshotsRef.current.push(base64Jpeg);
            }
          }, 1000);
          return;
        }

        if (msg.type === 'audio' && msg.data) {
          player.enqueue(msg.data);
          return;
        }

        if (msg.type === 'interrupted') {
          player.stopAll();
          return;
        }

        if (msg.type === 'output_transcript' && msg.text) {
          if (pendingSpeakerRef.current && pendingSpeakerRef.current !== 'interviewer') {
            flushPendingTranscript();
          }
          pendingSpeakerRef.current = 'interviewer';
          pendingTextRef.current = `${pendingTextRef.current}${msg.text}`;
          setCaptionSpeaker('Sarah');
          setCaptionText(pendingTextRef.current.trim());
          return;
        }

        if (msg.type === 'input_transcript' && msg.text) {
          if (pendingSpeakerRef.current && pendingSpeakerRef.current !== 'candidate') {
            flushPendingTranscript();
          }
          if (!candidateTurnStartMsRef.current) {
            candidateTurnStartMsRef.current = Date.now();
          }
          pendingSpeakerRef.current = 'candidate';
          pendingTextRef.current = `${pendingTextRef.current}${msg.text}`;
          setCaptionSpeaker('You');
          setCaptionText(pendingTextRef.current.trim());
          return;
        }

        if (msg.type === 'turn_complete') {
          flushPendingTranscript();
          return;
        }

        if (msg.type === 'interview_state') {
          const parsedQ = Number(msg.questionNumber);
          if (Number.isFinite(parsedQ) && parsedQ >= 1) {
            const clampedQ = Math.min(6, Math.max(1, Math.round(parsedQ)));
            questionNumberRef.current = clampedQ;
            setQuestionNumber(clampedQ);
          }
          if (msg.topicLabel) {
            setTopicLabel(msg.topicLabel);
          }
          if (msg.questionText) {
            setActiveQuestionText(msg.questionText);
          }
          if (msg.visualObservation) {
            visionObservationsRef.current.push(
              `[Q${questionNumberRef.current}] ${msg.visualObservation}`
            );
          }
          if (msg.interviewEnded) {
            // Allow Sarah's closing audio to play out naturally before opening Scorecard
            endTimeoutRef.current = window.setTimeout(() => {
              triggerFinish();
            }, 5000);
          }
          return;
        }

        if (msg.type === 'error') {
          setConnectionState('error');
          setErrorMessage(msg.message || 'Connection to live interviewer failed.');
        }
      } catch (err) {
        console.error('Failed to process live server message:', err);
      }
    };

    ws.onerror = () => {
      setConnectionState('error');
      setErrorMessage('WebSocket connection lost. Check your network and API key.');
    };

    return () => {
      window.clearInterval(timerId);
      if (videoInterval) window.clearInterval(videoInterval);
      if (endTimeoutRef.current) window.clearTimeout(endTimeoutRef.current);
      if (processor) processor.disconnect();
      if (inputAudioCtx) void inputAudioCtx.close();
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
      player.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSendTextReply = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = textReply.trim();
    if (!trimmed || wsRef.current?.readyState !== WebSocket.OPEN) return;

    flushPendingTranscript();
    transcriptRef.current.push({
      id: crypto.randomUUID(),
      speaker: 'candidate',
      text: trimmed,
      timestampSeconds: elapsedSecondsRef.current,
      questionNumber: questionNumberRef.current,
    });
    candidateWordsRef.current += trimmed.split(/\s+/).filter(Boolean).length;
    wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
    setCaptionSpeaker('You');
    setCaptionText(trimmed);
    setTextReply('');
  };

  const formattedTime = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(
    elapsedSeconds % 60
  ).padStart(2, '0')}`;

  const waveformHeights = [0.35, 0.65, 0.95, 0.55, 0.85, 0.45, 0.75, 0.4];
  const activeLevel = captionSpeaker === 'Sarah' ? sarahLevel : micLevel;

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col select-none">
      {/* Studio Top Bar */}
      <header className="h-14 px-5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-6 shrink-0">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center">
              <Video className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="font-display font-bold text-sm tracking-tight whitespace-nowrap">
              MockAI Studio
            </span>
          </div>

          <span className="text-slate-700" aria-hidden="true">
            |
          </span>

          <div className="flex items-center gap-2 text-xs font-medium whitespace-nowrap">
            {connectionState === 'live' ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-emerald-300">Live Session</span>
              </>
            ) : connectionState === 'connecting' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                <span className="text-slate-300">Connecting...</span>
              </>
            ) : (
              <>
                <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                <span className="text-rose-300">Connection Issue</span>
              </>
            )}
          </div>

          <span className="font-mono text-xs text-slate-300 tabular-nums whitespace-nowrap">
            {formattedTime}
          </span>
        </div>

        <div className="hidden md:flex items-center gap-2 bg-indigo-600/20 border border-indigo-400/30 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-100 whitespace-nowrap">
          <span>Question {questionNumber} of 6</span>
          <span className="text-indigo-300/70" aria-hidden="true">
            ·
          </span>
          <span className="text-indigo-200 font-normal">{topicLabel}</span>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-300 shrink-0">
          <span className="hidden sm:flex items-center gap-1.5 whitespace-nowrap">
            <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            Audio &amp; Vision Active
          </span>
          <span className="px-2.5 py-1 rounded-md bg-slate-800 border border-slate-700 text-slate-200 whitespace-nowrap">
            {config.interviewRound}
          </span>
        </div>
      </header>

      {/* Error Banner if connection fails */}
      {connectionState === 'error' && errorMessage && (
        <div className="bg-rose-950/90 border-b border-rose-800 px-6 py-3 flex items-center justify-between gap-4 text-sm text-rose-100">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={onAbortToSetup}
            className="px-3 py-1.5 text-xs font-semibold bg-rose-800 hover:bg-rose-700 rounded-md whitespace-nowrap"
          >
            Back to Setup
          </button>
        </div>
      )}

      {/* Main Video Stage */}
      <main className="flex-1 relative overflow-hidden flex items-center justify-center bg-slate-950 p-4 lg:p-6">
        <div className="relative w-full max-w-6xl aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 shadow-2xl">
          {/* Sarah Hiring Manager Video Feed (cropped cleanly to hide bottom edge) */}
          <img
            src="/src/assets/images/interviewer_sarah_office_1797529303458.jpg"
            alt="Sarah, Executive Hiring Manager"
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover object-top scale-[1.12] origin-top transition-transform duration-300 ${
              sarahLevel > 0.08 ? 'brightness-105' : ''
            }`}
          />

          {/* Subtle gradient scrims for crisp overlay contrast */}
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/35 via-transparent to-slate-950/75 pointer-events-none" />

          {/* Floating Active Question Banner */}
          <div className="absolute top-4 left-1/2 -translate-x-1/2 w-[min(90%,600px)] z-10">
            <div className="bg-white/95 backdrop-blur-md text-slate-900 rounded-xl px-5 py-3.5 shadow-lg border border-white/60">
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 mb-1">
                <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Question {questionNumber} of 6</span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-500 font-medium">{config.targetRole}</span>
              </div>
              <p className="text-sm font-medium text-slate-800 leading-snug">
                {activeQuestionText}
              </p>
            </div>
          </div>

          {/* Top-Right Candidate Webcam PiP */}
          <div className="absolute top-4 right-4 w-44 sm:w-56 aspect-video rounded-xl overflow-hidden bg-slate-900 border-2 border-slate-700/80 shadow-xl z-10">
            <video
              ref={candidateVideoRef}
              autoPlay
              muted
              playsInline
              className={`w-full h-full object-cover -scale-x-100 ${isCamOff ? 'invisible' : ''}`}
            />
            {isCamOff && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900 text-slate-400">
                <VideoOff className="w-5 h-5 mb-1" />
                <span className="text-xs">Camera Paused</span>
              </div>
            )}
            <div className="absolute bottom-1.5 left-2 px-2 py-0.5 rounded bg-slate-950/75 text-[11px] font-medium text-slate-100">
              You (Candidate)
            </div>
          </div>

          {/* Bottom-Left Interviewer Nameplate */}
          <div className="absolute bottom-20 left-4 z-10 flex items-center gap-2.5 bg-slate-950/80 backdrop-blur-md border border-white/10 rounded-lg px-3 py-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                sarahLevel > 0.06 ? 'bg-indigo-400 animate-pulse' : 'bg-slate-400'
              }`}
            />
            <span className="text-xs font-medium text-slate-100">
              Sarah · Hiring Manager
            </span>
          </div>

          {/* Bottom-Center Closed Captions Overlay */}
          {showCaptions && (
            <div className="absolute bottom-20 left-1/2 -translate-x-1/2 w-[min(92%,640px)] z-10">
              <div className="bg-slate-950/85 backdrop-blur-md border border-white/15 rounded-xl px-4 py-3 shadow-lg">
                <div className="flex items-center justify-between gap-4 mb-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{captionSpeaker === 'Sarah' ? 'Sarah (AI)' : 'You (Live)'}</span>
                  </div>
                  <div className="flex items-center gap-0.5 h-3.5" aria-hidden="true">
                    {waveformHeights.map((base, idx) => {
                      const heightPct = Math.round(
                        Math.max(20, Math.min(100, base * 35 + activeLevel * 95 * base))
                      );
                      return (
                        <span
                          key={idx}
                          className="w-0.5 bg-cyan-400 rounded-full transition-all duration-75"
                          style={{ height: `${heightPct}%` }}
                        />
                      );
                    })}
                  </div>
                </div>
                <p className="text-sm text-slate-100 leading-relaxed line-clamp-3">
                  {captionText}
                </p>
              </div>
            </div>
          )}

          {/* Bottom Floating Control Dock */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 max-w-[96%]">
            <div className="bg-white/95 backdrop-blur-md text-slate-800 rounded-xl px-3 py-2 shadow-xl border border-slate-200 flex items-center gap-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => setIsMicMuted((m) => !m)}
                className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  isMicMuted
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                }`}
                title={isMicMuted ? 'Unmute Microphone' : 'Mute Microphone'}
              >
                {isMicMuted ? (
                  <MicOff className="w-4 h-4 text-rose-600" />
                ) : (
                  <Mic className="w-4 h-4 text-emerald-600" />
                )}
                <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
                  {[0.4, 0.7, 1.0].map((bar, i) => (
                    <span
                      key={i}
                      className={`w-0.5 rounded-full transition-all duration-75 ${
                        isMicMuted ? 'bg-slate-300' : 'bg-emerald-600'
                      }`}
                      style={{
                        height: isMicMuted
                          ? '25%'
                          : `${Math.max(25, Math.min(100, Math.round(micLevel * 120 * bar)))}%`,
                      }}
                    />
                  ))}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setIsCamOff((c) => !c)}
                className={`p-2 rounded-lg transition-colors shrink-0 ${
                  isCamOff
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                }`}
                title={isCamOff ? 'Turn Camera On' : 'Turn Camera Off'}
                aria-label={isCamOff ? 'Turn Camera On' : 'Turn Camera Off'}
              >
                {isCamOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setIsSpeakerMuted((s) => !s)}
                className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  isSpeakerMuted
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                }`}
              >
                {isSpeakerMuted ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4 text-indigo-600" />
                )}
                <span>Audio</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCaptions((c) => !c)}
                className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  showCaptions
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                <Captions className="w-4 h-4" />
                <span>Closed Captions</span>
              </button>

              <button
                type="button"
                onClick={() => setShowNotesDrawer((d) => !d)}
                className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  showNotesDrawer
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Notes / CV Quick View</span>
              </button>

              <button
                type="button"
                onClick={triggerFinish}
                disabled={isEnding}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>{isEnding ? 'Wrapping Up...' : 'End Interview'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Slide-over Notes / CV Quick View & Optional Text Reply Drawer */}
        {showNotesDrawer && (
          <aside className="absolute top-4 right-4 bottom-4 w-96 max-w-[calc(100vw-2rem)] bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 z-30 flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Interview Reference &amp; Notes
              </h2>
              <button
                type="button"
                onClick={() => setShowNotesDrawer(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              <div>
                <div className="font-semibold text-slate-800 mb-1.5">Scratchpad Notes</div>
                <textarea
                  rows={4}
                  value={personalNotes}
                  onChange={(e) => setPersonalNotes(e.target.value)}
                  placeholder="Jot down key STAR bullet points or metrics while listening..."
                  className="w-full p-2.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <div className="font-semibold text-slate-800 mb-1.5">Your Loaded CV</div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto">
                  {config.cvText}
                </div>
              </div>

              <div>
                <div className="font-semibold text-slate-800 mb-1.5">Job Description</div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                  {config.jobDescription}
                </div>
              </div>
            </div>

            <form
              onSubmit={handleSendTextReply}
              className="p-3 border-t border-slate-200 bg-slate-50 flex items-center gap-2"
            >
              <input
                type="text"
                value={textReply}
                onChange={(e) => setTextReply(e.target.value)}
                placeholder="Optional: send typed clarification..."
                className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={!textReply.trim() || connectionState !== 'live'}
                className="p-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40"
                aria-label="Send text message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </aside>
        )}
      </main>
    </div>
  );
}
