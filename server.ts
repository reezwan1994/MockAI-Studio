import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, Type } from '@google/genai';
import type { FunctionDeclaration, LiveServerMessage } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiApiKey(): string {
  return process.env.GEMINI_API_KEY || '';
}

const ai = new GoogleGenAI({
  apiKey: getGeminiApiKey(),
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const liveAi = new GoogleGenAI({
  apiKey: getGeminiApiKey(),
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface ClientInitConfig {
  targetRole: string;
  company?: string;
  jobDescription: string;
  cvText: string;
  interviewRound: string;
  difficultyLevel: string;
  focusDrill?: string;
  voiceName?: string;
}

function buildInterviewerSystemInstruction(config: ClientInitConfig): string {
  const companyLine = config.company?.trim()
    ? `at ${config.company.trim()}`
    : 'for the hiring team';

  const drillFocus = config.focusDrill?.trim()
    ? `\nSPECIAL DRILL FOCUS: The candidate specifically asked to drill this weak area: "${config.focusDrill.trim()}". Prioritize probing this area thoroughly while keeping 6 structured questions.`
    : '';

  return `You are Sarah, an experienced Executive Hiring Manager ${companyLine}, conducting a live, face-to-face video mock interview for the role of "${config.targetRole}" (${config.difficultyLevel}).
Selected Interview Round: ${config.interviewRound}.${drillFocus}

=== JOB DESCRIPTION ===
${config.jobDescription.slice(0, 6500)}

=== CANDIDATE CV / RESUME ===
${config.cvText.slice(0, 6500)}

=== STRICT LIVE INTERVIEW CONDUCT ===
1. SPOKEN CONVERSATIONAL DELIVERY: You are speaking live on a video call. Keep every response concise, warm, realistic, and conversational (2 to 4 spoken sentences max). NEVER output markdown, bullet lists, asterisks, or robotic formatting.
2. ONE QUESTION AT A TIME: Ask ONLY ONE clear question per turn. Pause and listen completely until the candidate finishes answering before responding.
3. CV + JD CROSS-REFERENCING: Anchor every question in the candidate's actual resume. Explicitly reference specific job titles, companies, projects, tools, or metrics from their CV above and test how they align with the Job Description requirements.
4. LIVE CAMERA & DELIVERY AWARENESS: You can see the candidate's live 1 FPS webcam feed and hear their live voice. Quietly observe their eye contact with the camera, posture, facial engagement, composure, vocal confidence, and pacing throughout the call WITHOUT interrupting them mid-answer.
5. ADAPTIVE FOLLOW-UPS: If an answer is vague, skips outcomes, or lacks measurable impact, ask ONE brief, natural follow-up probe before advancing to the next main question.
6. PACING (6 QUESTIONS TOTAL): Conduct 6 main questions for this round. Signal transitions naturally when moving to the next main question (e.g., "Thanks for sharing that. Moving to our second question...").
7. PROGRESS TOOL SYNC: Whenever you start a new main question (1 through 6), call the "update_interview_state" tool with the current questionNumber (1-6), short topicLabel (2-4 words), questionText (the exact question you are asking), and a brief visualObservation about the candidate's current camera presence/eye contact/posture.
8. CONCLUDING THE SESSION: After the candidate finishes answering Question 6 (or immediately if the candidate says "End Interview"), thank them warmly, let them know you are wrapping up to prepare their Performance Scorecard, and call "update_interview_state" with interviewEnded: true.`;
}

const updateInterviewStateTool: FunctionDeclaration = {
  name: 'update_interview_state',
  description:
    'Updates the live interview UI with the active question number (1-6), topic label, question text, live webcam presence observation, and whether the 6-question interview has concluded.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      questionNumber: {
        type: Type.INTEGER,
        description: 'Current main question number from 1 to 6.',
      },
      topicLabel: {
        type: Type.STRING,
        description: 'Short 2-4 word label for the current question topic.',
      },
      questionText: {
        type: Type.STRING,
        description: 'The exact single question currently being asked.',
      },
      visualObservation: {
        type: Type.STRING,
        description:
          'Concise observation of the candidate webcam feed (eye contact, posture, lighting, composure).',
      },
      interviewEnded: {
        type: Type.BOOLEAN,
        description:
          'Set to true only when Question 6 is finished or candidate requested to end the interview.',
      },
    },
    required: ['questionNumber', 'questionText'],
  },
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(getGeminiApiKey()) });
  });

  // Parse uploaded CV (PDF via Gemini multimodal, DOCX via mammoth, TXT/MD directly)
  app.post('/api/parse-cv', async (req, res) => {
    try {
      const { fileName, mimeType, base64Data } = req.body as {
        fileName?: string;
        mimeType?: string;
        base64Data?: string;
      };

      if (!base64Data || !fileName) {
        res.status(400).json({ error: 'Missing file data or filename.' });
        return;
      }

      const lowerName = fileName.toLowerCase();
      const buffer = Buffer.from(base64Data, 'base64');

      if (lowerName.endsWith('.txt') || lowerName.endsWith('.md') || mimeType === 'text/plain') {
        const text = buffer.toString('utf-8').trim();
        res.json({ text, fileName });
        return;
      }

      if (
        lowerName.endsWith('.docx') ||
        mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ) {
        const result = await mammoth.extractRawText({ buffer });
        const text = result.value.trim();
        if (!text) {
          res.status(422).json({ error: 'Could not extract readable text from this DOCX file.' });
          return;
        }
        res.json({ text, fileName });
        return;
      }

      if (lowerName.endsWith('.pdf') || mimeType === 'application/pdf') {
        let extractedText = '';
        try {
          const parsed = await extractText(new Uint8Array(buffer), { mergePages: true });
          extractedText = (Array.isArray(parsed.text) ? parsed.text.join('\n') : parsed.text || '').trim();
        } catch (pdfErr) {
          console.warn('Local PDF extraction failed, falling back to Gemini OCR:', pdfErr);
        }

        if (extractedText.length >= 20) {
          res.json({ text: extractedText, fileName });
          return;
        }

        // Fallback for scanned/image-only PDFs using fast gemini-3.5-flash-lite
        if (!getGeminiApiKey()) {
          res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
          return;
        }
        const interaction = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: [
            {
              type: 'document',
              mime_type: 'application/pdf',
              data: base64Data,
            },
            {
              type: 'text',
              text: 'Extract the complete text content of this CV/Resume cleanly, preserving headings, roles, companies, dates, projects, metrics, and skills. Output only the extracted resume text without any intro or commentary.',
            },
          ],
          generation_config: { thinking_level: 'minimal' },
          store: false,
        });

        const text = interaction.output_text?.trim() || '';
        if (!text) {
          res.status(422).json({ error: 'Could not extract text from the uploaded PDF.' });
          return;
        }
        res.json({ text, fileName });
        return;
      }

      res.status(400).json({ error: 'Unsupported file format. Please upload PDF, DOCX, or TXT.' });
    } catch (error) {
      console.error('CV parsing error:', error);
      const message = error instanceof Error ? error.message : 'Failed to parse resume file.';
      res.status(500).json({ error: message });
    }
  });

  // Generate comprehensive Phase 3 Interview & Video Presence Scorecard
  app.post('/api/interview/scorecard', async (req, res) => {
    try {
      if (!getGeminiApiKey()) {
        res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
        return;
      }

      const {
        config,
        transcript,
        durationSeconds,
        visionObservations,
        speechMetrics,
        webcamSnapshots,
      } = req.body as {
        config: ClientInitConfig;
        transcript: Array<{
          speaker: string;
          text: string;
          timestampSeconds: number;
          questionNumber: number;
        }>;
        durationSeconds: number;
        visionObservations: string[];
        speechMetrics: {
          totalCandidateWords: number;
          totalCandidateSpeakingSeconds: number;
          estimatedWpm: number;
          fillerOccurrences: number;
        };
        webcamSnapshots?: string[];
      };

      if (!config || !Array.isArray(transcript)) {
        res.status(400).json({ error: 'Missing interview configuration or transcript.' });
        return;
      }

      const formattedTranscript =
        transcript.length > 0
          ? transcript
              .map(
                (t) =>
                  `[Q${t.questionNumber} | ${Math.floor(t.timestampSeconds / 60)}:${String(
                    t.timestampSeconds % 60
                  ).padStart(2, '0')}] ${t.speaker === 'interviewer' ? 'Sarah (Hiring Manager)' : 'Candidate'}: ${t.text}`
              )
              .join('\n')
          : 'No spoken dialogue was recorded before the session ended.';

      const obsText =
        visionObservations && visionObservations.length > 0
          ? visionObservations.join('\n- ')
          : 'Live webcam feed remained active during the session.';

      const speakingMinutes = Math.max((speechMetrics?.totalCandidateSpeakingSeconds || 1) / 60, 0.25);
      const calculatedWpm = speechMetrics?.estimatedWpm || 0;
      const calculatedFillerPerMin = Number(
        ((speechMetrics?.fillerOccurrences || 0) / speakingMinutes).toFixed(1)
      );

      const promptText = `You are an Executive Hiring Manager evaluating a completed mock video interview. Generate a rigorous, deeply personalized Interview & Video Presence Scorecard grounded strictly in the candidate's actual spoken responses, CV, Job Description, measured speech metrics, and webcam observations.

ROLE & ROUND:
- Target Role: ${config.targetRole}
- Company: ${config.company || 'Not specified'}
- Interview Round: ${config.interviewRound}
- Difficulty: ${config.difficultyLevel}
- Session Duration: ${durationSeconds} seconds

JOB DESCRIPTION:
${config.jobDescription.slice(0, 5000)}

CANDIDATE CV:
${config.cvText.slice(0, 5000)}

MEASURED SPEECH METRICS:
- Total Candidate Words Spoken: ${speechMetrics?.totalCandidateWords || 0}
- Measured Speaking Pace: ${calculatedWpm} WPM
- Measured Filler Words per Minute: ${calculatedFillerPerMin}/min (${speechMetrics?.fillerOccurrences || 0} detected)

LIVE WEBCAM OBSERVATIONS RECORDED DURING CALL:
- ${obsText}

FULL INTERVIEW TRANSCRIPT:
${formattedTranscript}

INSTRUCTIONS FOR SCORING & OUTPUT:
1. Overall Readiness Score (0-100): Score honestly based on how well the candidate's actual answers matched the JD, used concrete CV metrics, and delivered under video conditions. (If very few questions were answered because the user ended early, reflect that honestly while still reviewing every question asked.)
2. Video Presence & Delivery Analysis: Use the attached webcam snapshots (if provided) and live observations to evaluate eye contact with the camera, posture, facial engagement, framing, vocal confidence, speaking pace (${calculatedWpm > 0 ? `${calculatedWpm} WPM` : 'estimate from transcript'}), and filler word habits.
3. Top 3 Content Strengths: Cite specific examples from their spoken answers and CV alignment with the JD.
4. Key Gaps & Red Flags: Identify 3-4 concrete gaps (e.g., missing STAR structure, lack of quantified impact, technical hand-waving).
5. Question-by-Question Review & Upgraded Sample Answers: Include every main question asked during the interview. Mark the 2 weakest responses with "isWeakest": true (or if fewer than 2 questions were answered, mark the weakest available). For those weakest responses—and ideally all questions—rewrite the candidate's answer into a compelling, natural-sounding spoken response ("upgradedSampleAnswer") that pulls REAL roles, projects, and metrics directly from their CV above!`;

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
      > = [];

      if (Array.isArray(webcamSnapshots)) {
        for (const snap of webcamSnapshots.slice(0, 4)) {
          const cleanBase64 = snap.replace(/^data:image\/\w+;base64,/, '');
          if (cleanBase64.length > 100) {
            inputBlocks.push({
              type: 'image',
              mime_type: 'image/jpeg',
              data: cleanBase64,
            });
          }
        }
      }
      inputBlocks.push({ type: 'text', text: promptText });

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: inputBlocks,
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overallScore: { type: 'integer' },
              readinessLabel: { type: 'string' },
              benchmarkSummary: { type: 'string' },
              breakdown: {
                type: 'object',
                properties: {
                  roleFit: { type: 'integer' },
                  technicalCompetence: { type: 'integer' },
                  communication: { type: 'integer' },
                },
                required: ['roleFit', 'technicalCompetence', 'communication'],
              },
              topStrengths: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    detail: { type: 'string' },
                  },
                  required: ['title', 'detail'],
                },
              },
              gapsAndRedFlags: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    detail: { type: 'string' },
                  },
                  required: ['title', 'detail'],
                },
              },
              deliveryAnalytics: {
                type: 'object',
                properties: {
                  eyeContactScore: { type: 'integer' },
                  eyeContactNote: { type: 'string' },
                  speechPaceWpm: { type: 'integer' },
                  speechPaceStatus: {
                    type: 'string',
                    enum: ['Optimal', 'Slightly Fast', 'Slightly Slow'],
                  },
                  speechPaceNote: { type: 'string' },
                  fillerWordsPerMin: { type: 'number' },
                  fillerSummary: { type: 'string' },
                  toneFluencyScore: { type: 'integer' },
                  toneNote: { type: 'string' },
                  videoPresenceSummary: { type: 'string' },
                },
                required: [
                  'eyeContactScore',
                  'eyeContactNote',
                  'speechPaceWpm',
                  'speechPaceStatus',
                  'speechPaceNote',
                  'fillerWordsPerMin',
                  'fillerSummary',
                  'toneFluencyScore',
                  'toneNote',
                  'videoPresenceSummary',
                ],
              },
              questionReviews: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    questionNumber: { type: 'integer' },
                    topicLabel: { type: 'string' },
                    questionType: { type: 'string' },
                    questionText: { type: 'string' },
                    candidateResponse: { type: 'string' },
                    aiAnalysis: { type: 'string' },
                    score: { type: 'integer' },
                    isWeakest: { type: 'boolean' },
                    upgradedSampleAnswer: { type: 'string' },
                    keyPillars: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                  },
                  required: [
                    'questionNumber',
                    'topicLabel',
                    'questionType',
                    'questionText',
                    'candidateResponse',
                    'aiAnalysis',
                    'score',
                    'isWeakest',
                    'upgradedSampleAnswer',
                    'keyPillars',
                  ],
                },
              },
              nextRoundRecommendation: { type: 'string' },
            },
            required: [
              'overallScore',
              'readinessLabel',
              'benchmarkSummary',
              'breakdown',
              'topStrengths',
              'gapsAndRedFlags',
              'deliveryAnalytics',
              'questionReviews',
              'nextRoundRecommendation',
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Gemini returned an empty scorecard response.' });
        return;
      }

      const scorecardData = JSON.parse(rawJson);
      res.json(scorecardData);
    } catch (error) {
      console.error('Scorecard generation error:', error);
      const message = error instanceof Error ? error.message : 'Failed to generate scorecard.';
      res.status(500).json({ error: message });
    }
  });

  // Frontend serving (Vite dev middleware or static dist)
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // WebSocket server bridging browser audio/video <-> Gemini Live API (gemini-4-live)
  const wss = new WebSocketServer({ server, path: '/ws/interview' });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    const sendToClient = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const cleanupSession = () => {
      isClosing = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore close errors
        }
        liveSession = null;
      }
    };

    clientWs.on('close', cleanupSession);
    clientWs.on('error', cleanupSession);

    clientWs.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type: string;
          config?: ClientInitConfig;
          data?: string;
          text?: string;
        };

        if (msg.type === 'init' && msg.config) {
          if (!getGeminiApiKey()) {
            sendToClient({
              type: 'error',
              message: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
            });
            return;
          }

          const config = msg.config;
          const voiceName = config.voiceName || 'Kore';

          liveSession = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [{ functionDeclarations: [updateInterviewStateTool] }],
              systemInstruction: buildInterviewerSystemInstruction(config),
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (isClosing) return;

                const content = message.serverContent;

                // Audio output chunks (24kHz PCM)
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendToClient({
                      type: 'audio',
                      data: part.inlineData.data,
                    });
                  }
                }

                if (content?.interrupted) {
                  sendToClient({ type: 'interrupted' });
                }

                if (content?.inputTranscription?.text) {
                  sendToClient({
                    type: 'input_transcript',
                    text: content.inputTranscription.text,
                  });
                }

                if (content?.outputTranscription?.text) {
                  sendToClient({
                    type: 'output_transcript',
                    text: content.outputTranscription.text,
                  });
                }

                if (content?.turnComplete) {
                  sendToClient({ type: 'turn_complete' });
                }

                // Handle live interview state updates from tool calls
                for (const call of message.toolCall?.functionCalls ?? []) {
                  if (call.name === 'update_interview_state') {
                    const args = (call.args || {}) as Record<string, unknown>;
                    sendToClient({
                      type: 'interview_state',
                      questionNumber: args.questionNumber,
                      topicLabel: args.topicLabel,
                      questionText: args.questionText,
                      visualObservation: args.visualObservation,
                      interviewEnded: Boolean(args.interviewEnded),
                    });

                    liveSession?.sendToolResponse({
                      functionResponses: [
                        {
                          id: call.id,
                          name: call.name,
                          response: { acknowledged: true },
                        },
                      ],
                    });
                  }
                }
              },
              onerror: (err: ErrorEvent) => {
                console.error('Gemini Live error:', err);
                sendToClient({
                  type: 'error',
                  message: err.message || 'Live interview connection encountered an error.',
                });
              },
              onclose: () => {
                if (!isClosing) {
                  sendToClient({ type: 'session_closed' });
                }
              },
            },
          });

          sendToClient({ type: 'ready' });

          // Kick off Question 1 greeting naturally
          liveSession.sendRealtimeInput({
            text: 'The candidate is now on the video call with camera and microphone active. Greet them naturally in 1-2 sentences, reference the target role, call update_interview_state for questionNumber 1, and ask Question 1 of 6 anchored in their CV.',
          });
          return;
        }

        if (!liveSession || isClosing) return;

        try {
          if (msg.type === 'audio' && msg.data) {
            liveSession.sendRealtimeInput({
              audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
            });
          } else if (msg.type === 'video' && msg.data) {
            liveSession.sendRealtimeInput({
              video: { data: msg.data, mimeType: 'image/jpeg' },
            });
          } else if (msg.type === 'text' && msg.text) {
            liveSession.sendRealtimeInput({ text: msg.text });
          }
        } catch {
          // Ignore send errors if session just closed
        }
      } catch (error) {
        console.error('WebSocket message error:', error);
        sendToClient({
          type: 'error',
          message: error instanceof Error ? error.message : 'Failed to process live media stream.',
        });
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`MockAI Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

// Ensure src/assets/images directory is reachable if needed
const imagesDir = path.resolve(__dirname, 'src/assets/images');
if (!fs.existsSync(imagesDir)) {
  fs.mkdirSync(imagesDir, { recursive: true });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
