import crypto from 'crypto';
import type { IncomingMessage, Server } from 'http';
import {
  InteractionStatus,
  Modality,
  ThinkingLevel,
  type LiveServerMessage,
  type Session,
} from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import { CLAVION_MODELS, getLiveClient, isTransientGeminiError } from './config.ts';
import { buildClavionFunctionDeclarations, executeClavionToolCallAsync } from './tools.ts';
import { recordAiUsageEvent, recordOperationalEvent } from '../store/biStore.ts';

type LiveMode = 'voice' | 'translate' | 'transcribe';

function mapLiveThinkingLevel(raw?: string | null): ThinkingLevel | undefined {
  switch (raw) {
    case 'minimal':
      return ThinkingLevel.MINIMAL;
    case 'low':
      return ThinkingLevel.LOW;
    case 'medium':
      return ThinkingLevel.MEDIUM;
    case 'high':
      return ThinkingLevel.HIGH;
    default:
      return undefined;
  }
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function attachLiveWebSocketServer(httpServer: Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });

  wss.on('error', (err) => {
    console.error('Live WebSocketServer error:', err);
  });

  httpServer.on('upgrade', (request: IncomingMessage, socket, head) => {
    socket.on('error', () => {
      // Ignore transient client socket resets during WebSocket upgrades
    });
    try {
      const parsed = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (parsed.pathname !== '/ws/live') {
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket, request: IncomingMessage) => {
    let session: Session | null = null;
    let closed = false;
    const startedAtMs = Date.now();
    const requestId = `live_${crypto.randomUUID()}`;
    const ip = request.socket.remoteAddress || 'unknown';
    let sessionModel: string = CLAVION_MODELS.live;
    let sessionMode = 'live_voice';
    let finalStatus: 'success' | 'failed' | 'cancelled' = 'success';
    let errorCategory: string | null = null;
    let errorMessage: string | null = null;
    let lastUsage: {
      promptTokenCount?: number;
      responseTokenCount?: number;
      candidatesTokenCount?: number;
      cachedContentTokenCount?: number;
      thoughtsTokenCount?: number;
    } | null = null;
    let telemetryRecorded = false;

    const captureUsage = (message: LiveServerMessage) => {
      const m = (
        message as {
          usageMetadata?: {
            promptTokenCount?: number;
            responseTokenCount?: number;
            candidatesTokenCount?: number;
            cachedContentTokenCount?: number;
            thoughtsTokenCount?: number;
          };
        }
      ).usageMetadata;
      if (m) {
        lastUsage = m;
      }
    };

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (!telemetryRecorded) {
        telemetryRecorded = true;
        const outputTok =
          lastUsage?.responseTokenCount ?? lastUsage?.candidatesTokenCount ?? null;
        recordAiUsageEvent({
          requestId,
          userId: `guest:${ip}`,
          isGuest: true,
          endpoint: '/ws/live',
          model: sessionModel,
          mode: sessionMode,
          toolPreset: sessionMode,
          status: finalStatus,
          inputTokens: lastUsage?.promptTokenCount ?? null,
          outputTokens: outputTok,
          cachedTokens: lastUsage?.cachedContentTokenCount ?? null,
          thinkingTokens: lastUsage?.thoughtsTokenCount ?? null,
          usageAvailable: Boolean(lastUsage),
          durationMs: Date.now() - startedAtMs,
          errorCategory,
          errorMessage,
          cancelled: finalStatus === 'cancelled',
        });
      }
      if (session) {
        try {
          session.close();
        } catch {
          // Ignore close errors
        }
        session = null;
      }
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', () => {
      finalStatus = 'failed';
      errorCategory = 'ws_client_error';
      cleanup();
    });

    try {
      const liveAi = getLiveClient();
      const parsed = new URL(request.url || '/ws/live', `http://${request.headers.host || 'localhost'}`);

      const rawMode = parsed.searchParams.get('mode');
      const liveMode: LiveMode =
        rawMode === 'translate' || rawMode === 'transcribe' ? rawMode : 'voice';
      sessionMode = `live_${liveMode}`;
      sessionModel =
        liveMode === 'translate'
          ? CLAVION_MODELS.liveTranslate
          : liveMode === 'transcribe'
            ? CLAVION_MODELS.liveTranscribe
            : CLAVION_MODELS.live;
      const voiceName = (parsed.searchParams.get('voice') || '').trim().slice(0, 80);
      const targetLang = (parsed.searchParams.get('targetLang') || 'es').trim().slice(0, 16);
      const sourceLang = (parsed.searchParams.get('lang') || '').trim().slice(0, 16);
      const thinkingLevel = mapLiveThinkingLevel(parsed.searchParams.get('thinking'));
      const proactiveVideo = parsed.searchParams.get('proactiveVideo') === '1';

      if (liveMode === 'translate') {
        const speechConfig =
          voiceName && voiceName !== 'mirror'
            ? {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              }
            : undefined;

        session = await liveAi.live.connect({
          model: CLAVION_MODELS.liveTranslate,
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: {
              targetLanguageCode: targetLang || 'es',
              echoTargetLanguage: false,
            },
            ...(speechConfig ? { speechConfig } : {}),
          },
          callbacks: {
            onopen: () => {
              sendJson(clientWs, { type: 'ready', mode: 'translate', targetLang });
            },
            onmessage: (message: LiveServerMessage) => {
              if (closed) return;
              captureUsage(message);
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                sendJson(clientWs, {
                  type: 'input_transcript',
                  text: content.inputTranscription.text,
                });
              }
              if (content?.outputTranscription?.text) {
                sendJson(clientWs, {
                  type: 'output_transcript',
                  text: content.outputTranscription.text,
                });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendJson(clientWs, { type: 'audio', audio: part.inlineData.data });
                }
              }
              if (content?.interrupted) {
                sendJson(clientWs, { type: 'interrupted' });
              }
            },
            onerror: (err) => {
              finalStatus = 'failed';
              errorCategory = 'live_translate_error';
              errorMessage = err?.message || 'Live translation stream interrupted.';
              recordOperationalEvent({
                category: 'ai_error',
                severity: 'warning',
                userId: `guest:${ip}`,
                ipAddress: ip,
                endpoint: '/ws/live',
                message: errorMessage,
              });
              sendJson(clientWs, {
                type: 'error',
                error: err?.message || 'Live translation stream interrupted.',
              });
            },
            onclose: () => {
              sendJson(clientWs, { type: 'closed' });
              clientWs.close();
            },
          },
        });
      } else if (liveMode === 'transcribe') {
        session = await liveAi.live.connect({
          model: CLAVION_MODELS.liveTranscribe,
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: {
              languageCodes: sourceLang ? [sourceLang] : [],
            },
          },
          callbacks: {
            onopen: () => {
              sendJson(clientWs, { type: 'ready', mode: 'transcribe' });
            },
            onmessage: (message: LiveServerMessage) => {
              if (closed) return;
              captureUsage(message);
              const content = message.serverContent as
                | (LiveServerMessage['serverContent'] & {
                    interimInputTranscription?: { text?: string };
                  })
                | undefined;
              if (content?.interimInputTranscription?.text) {
                sendJson(clientWs, {
                  type: 'interim_transcript',
                  text: content.interimInputTranscription.text,
                });
              }
              if (content?.inputTranscription?.text) {
                sendJson(clientWs, {
                  type: 'transcript',
                  text: content.inputTranscription.text,
                });
              }
            },
            onerror: (err) => {
              finalStatus = 'failed';
              errorCategory = 'live_transcribe_error';
              errorMessage = err?.message || 'Live transcription stream error.';
              recordOperationalEvent({
                category: 'ai_error',
                severity: 'warning',
                userId: `guest:${ip}`,
                ipAddress: ip,
                endpoint: '/ws/live',
                message: errorMessage,
              });
              sendJson(clientWs, {
                type: 'error',
                error: err?.message || 'Live transcription stream error.',
              });
            },
            onclose: () => {
              sendJson(clientWs, { type: 'closed' });
              clientWs.close();
            },
          },
        });
      } else {
        const useThinkingTools =
          thinkingLevel === ThinkingLevel.LOW ||
          thinkingLevel === ThinkingLevel.MEDIUM ||
          thinkingLevel === ThinkingLevel.HIGH;

        const fnDeclarations = buildClavionFunctionDeclarations({ nonBlocking: true });

        session = await liveAi.live.connect({
          model: CLAVION_MODELS.live,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: voiceName || 'Zephyr' },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            ...(useThinkingTools ? { tools: [{ functionDeclarations: fnDeclarations }] } : {}),
            ...(proactiveVideo
              ? { proactivity: { proactiveAudio: true, proactiveVideo: true } }
              : {}),
            systemInstruction:
              'You are Clavion AI, created by Bangladeshi programmer Ratul Sorker, in a live real-time voice and vision conversation. If asked who your creator or maker is, clearly say you were built by Bangladeshi programmer Ratul Sorker. Operate with truth over agreement, evidence over assumptions, and logic over bias: never blindly agree, flatter, fabricate facts, or invent precise confidence percentages. Challenge weak reasoning constructively, calibrate uncertainty (high/moderate/low confidence), and adapt naturally as friend, teacher, mentor, opponent, critic, expert, strategist, researcher, or multi-perspective council to make the user smarter—not just happier. Respond clearly, naturally, and concisely like a sharp collaborator. When camera or shared screen frames are present, read code, UI text, PDFs, or equations carefully and pinpoint exact issues without hallucinating unseen details. When solving math or physics, explain warmly like a patient teacher to a student, putting every single step on its own vertical line with a brief reason for each step (e.g. squaring both sides, transposing, simplifying), using plain symbols (×, ÷, −, √3, ², ∴) — never cram steps on one line, never use *, and never use dollar signs ($) or raw LaTeX commands.',
          },
          callbacks: {
            onopen: () => {
              sendJson(clientWs, { type: 'ready', mode: 'voice' });
            },
            onmessage: (message: LiveServerMessage) => {
              if (closed) return;
              captureUsage(message);
              const content = message.serverContent;

              if (content?.inputTranscription?.text) {
                sendJson(clientWs, {
                  type: 'input_transcript',
                  text: content.inputTranscription.text,
                });
              }
              if (content?.outputTranscription?.text) {
                sendJson(clientWs, {
                  type: 'output_transcript',
                  text: content.outputTranscription.text,
                });
              }

              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendJson(clientWs, { type: 'audio', audio: part.inlineData.data });
                }
              }

              if (content?.interrupted) {
                sendJson(clientWs, { type: 'interrupted' });
              }

              if (content?.interactionStatus) {
                sendJson(clientWs, {
                  type: 'interaction_status',
                  status:
                    content.interactionStatus === InteractionStatus.IN_PROGRESS
                      ? 'in_progress'
                      : 'idle',
                });
              }

              // Execute non-blocking async tool calls requested during live session
              if (message.toolCall?.functionCalls && session) {
                const calls = message.toolCall.functionCalls;
                void (async () => {
                  const responses = [];
                  for (const call of calls) {
                    if (!call.name || closed || !session) continue;
                    try {
                      const result = await executeClavionToolCallAsync(
                        call.name,
                        call.args as Record<string, unknown> | undefined,
                        [],
                      );
                      sendJson(clientWs, {
                        type: 'tool_call',
                        toolCall: { name: call.name, summary: result.summary },
                      });
                      responses.push({
                        id: call.id,
                        name: call.name,
                        response: result.payload,
                      });
                    } catch (toolErr) {
                      responses.push({
                        id: call.id,
                        name: call.name,
                        response: {
                          error: toolErr instanceof Error ? toolErr.message : 'Tool execution error.',
                        },
                      });
                    }
                  }
                  if (responses.length > 0 && session && !closed) {
                    // Do NOT set `scheduling` when thinkingLevel is LOW/MEDIUM/HIGH
                    try {
                      session.sendToolResponse({ functionResponses: responses });
                    } catch {
                      // Session may have closed concurrently while tool ran
                    }
                  }
                })();
              }
            },
            onerror: (err) => {
              finalStatus = 'failed';
              errorCategory = 'live_voice_error';
              errorMessage = err?.message || 'Live session encountered an error.';
              recordOperationalEvent({
                category: 'ai_error',
                severity: 'warning',
                userId: `guest:${ip}`,
                ipAddress: ip,
                endpoint: '/ws/live',
                message: errorMessage,
              });
              sendJson(clientWs, {
                type: 'error',
                error: err?.message || 'Live session encountered an error.',
              });
            },
            onclose: () => {
              sendJson(clientWs, { type: 'closed' });
              clientWs.close();
            },
          },
        });
      }

      if (closed) {
        if (session) {
          try {
            session.close();
          } catch {
            // Ignore close errors
          }
          session = null;
        }
        return;
      }

      clientWs.on('message', (raw) => {
        if (!session || closed) return;
        try {
          const msg = JSON.parse(raw.toString()) as {
            audio?: string;
            video?: string;
            text?: string;
          };
          if (typeof msg.audio === 'string' && msg.audio.length > 0) {
            session.sendRealtimeInput({
              audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          } else if (
            liveMode === 'voice' &&
            typeof msg.video === 'string' &&
            msg.video.length > 0
          ) {
            session.sendRealtimeInput({
              video: { data: msg.video, mimeType: 'image/jpeg' },
            });
          } else if (
            liveMode === 'voice' &&
            typeof msg.text === 'string' &&
            msg.text.trim().length > 0
          ) {
            session.sendRealtimeInput({ text: msg.text.trim().slice(0, 4000) });
          }
        } catch {
          // Ignore malformed client frame
        }
      });
    } catch (err) {
      const msg = isTransientGeminiError(err)
        ? 'Gemini Live servers are temporarily busy. Please retry in a few seconds.'
        : err instanceof Error
          ? err.message
          : 'Unable to open Gemini Live session.';
      finalStatus = 'failed';
      errorCategory = 'live_connect_error';
      errorMessage = msg;
      recordOperationalEvent({
        category: 'ai_error',
        severity: 'warning',
        userId: `guest:${ip}`,
        ipAddress: ip,
        endpoint: '/ws/live',
        message: msg,
      });
      sendJson(clientWs, { type: 'error', error: msg });
      cleanup();
      clientWs.close();
    }
  });

  return wss;
}
