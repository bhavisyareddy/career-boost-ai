import { useEffect, useRef, useState } from 'react';
import {
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  Paperclip,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { ChatMessageItem } from '../types';
import { apiAskDoubtAssistant } from '../lib/api';
import { clearChatMessages, saveChatMessage } from '../lib/firebase';
import { MarkdownView } from './MarkdownView';

interface DoubtAssistantDrawerProps {
  uid: string;
  careerContext: string;
  examContext: string;
  messages: ChatMessageItem[];
  onMessagesChange: (messages: ChatMessageItem[]) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, 'code block omitted')
    .replace(/[#*_`>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function DoubtAssistantDrawer({
  uid,
  careerContext,
  examContext,
  messages,
  onMessagesChange,
}: DoubtAssistantDrawerProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<{
    mimeType: string;
    base64Data: string;
    fileName: string;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length, sending]);

  useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel();
        recognitionRef.current?.stop();
      } catch {
        // ignore cleanup errors
      }
    };
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setError('Please upload a file smaller than 6 MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setAttachment({
        mimeType: file.type || 'application/octet-stream',
        base64Data: base64,
        fileName: file.name,
      });
      setError('');
    };
    reader.onerror = () => {
      setError('Could not read the selected file.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Voice typing is not supported in this browser. Please type your doubt instead.');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setListening(false);
        setError('Could not capture voice input. Check microphone permissions and try again.');
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      setError('');
      rec.start();
    } catch {
      setListening(false);
      setError('Could not start microphone.');
    }
  };

  const toggleSpeak = (msg: ChatMessageItem) => {
    if (!('speechSynthesis' in window)) {
      setError('Text-to-speech is not supported in this browser.');
      return;
    }
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(stripMarkdownForSpeech(msg.text));
    utterance.rate = 0.98;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text && !attachment) return;
    setError('');
    setSending(true);

    const userDisplayText = text || `Please explain the attached file: ${attachment?.fileName}`;
    const tempUserMsg: ChatMessageItem = {
      id: `tmp_${Date.now()}`,
      role: 'user',
      text: userDisplayText,
      attachmentName: attachment?.fileName || '',
      careerContext,
      examContext,
      createdAtMs: Date.now(),
    };

    const nextMessages = [...messages, tempUserMsg];
    onMessagesChange(nextMessages);
    setInput('');
    const currentAttachment = attachment;
    setAttachment(null);

    try {
      const savedUser = await saveChatMessage(uid, {
        role: 'user',
        text: userDisplayText,
        attachmentName: currentAttachment?.fileName || '',
        careerContext,
        examContext,
      });

      const reply = await apiAskDoubtAssistant({
        question: text,
        attachment: currentAttachment,
        history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        careerContext,
        examContext,
      });

      const savedAssistant = await saveChatMessage(uid, {
        role: 'assistant',
        text: reply,
        attachmentName: '',
        careerContext,
        examContext,
      });

      onMessagesChange([...messages, savedUser, savedAssistant]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get an answer. Please retry.');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    if (!messages.length || clearing) return;
    setClearing(true);
    try {
      window.speechSynthesis?.cancel();
      setSpeakingId(null);
      await clearChatMessages(
        uid,
        messages.map((m) => m.id).filter((id) => !id.startsWith('tmp_'))
      );
      onMessagesChange([]);
    } finally {
      setClearing(false);
    }
  };

  return (
    <>
      {/* Floating trigger button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 transition-transform active:scale-95 cursor-pointer"
          aria-label="Open Doubt Assistant"
        >
          <MessageCircle className="h-4 w-4" />
          <span className="hidden sm:inline">Doubt Assistant</span>
        </button>
      )}

      {/* Slide-over drawer */}
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/30 backdrop-blur-[1px]">
          <button
            type="button"
            aria-label="Close overlay"
            className="flex-1 cursor-default"
            onClick={() => setOpen(false)}
          />
          <aside className="w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col h-full shadow-2xl">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Doubt Assistant
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                  {careerContext || examContext
                    ? [careerContext, examContext].filter(Boolean).join(' · ')
                    : 'Ask anything — text, photo, PDF, or voice'}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    disabled={clearing}
                    onClick={() => void handleClear()}
                    title="Clear conversation"
                    aria-label="Clear conversation"
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close Doubt Assistant"
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 scrollbar-thin">
              {messages.length === 0 && (
                <div className="py-10 text-center space-y-3">
                  <MessageCircle className="mx-auto h-9 w-9 text-blue-600/70 dark:text-blue-400/70" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Stuck on a question or concept?
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
                    Type your doubt, attach a photo/PDF of a textbook page, or tap the mic to ask by voice. Answers are explained step by step in simple language.
                  </p>
                </div>
              )}

              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-xl px-4 py-3 text-sm ${
                        isUser
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {msg.attachmentName && (
                        <p
                          className={`text-xs mb-1.5 font-medium ${
                            isUser ? 'text-blue-100' : 'text-slate-500'
                          }`}
                        >
                          Attachment: {msg.attachmentName}
                        </p>
                      )}
                      {isUser ? (
                        <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                      ) : (
                        <MarkdownView content={msg.text} className="text-sm" />
                      )}
                    </div>

                    {!isUser && (
                      <button
                        type="button"
                        onClick={() => toggleSpeak(msg)}
                        className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                      >
                        {speakingId === msg.id ? (
                          <>
                            <Square className="h-3 w-3 fill-current" />
                            Stop audio
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5" />
                            Listen
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })}

              {sending && (
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                  <span>Thinking step by step...</span>
                </div>
              )}

              <div ref={endRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => void handleSend(e)}
              className="border-t border-slate-200 dark:border-slate-800 p-4 space-y-2.5 bg-white dark:bg-slate-900"
            >
              {error && (
                <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
                  {error}
                </p>
              )}

              {attachment && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs">
                  <span className="truncate text-slate-700 dark:text-slate-200">
                    {attachment.fileName}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    aria-label="Remove attachment"
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf,text/plain"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach photo or PDF"
                  aria-label="Attach photo or PDF"
                  className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Paperclip className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  title={listening ? 'Stop voice input' : 'Ask by voice'}
                  aria-label={listening ? 'Stop voice input' : 'Ask by voice'}
                  className={`h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                    listening
                      ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>

                <textarea
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={listening ? 'Listening...' : 'Type your doubt...'}
                  className="flex-1 max-h-28 resize-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />

                <button
                  type="submit"
                  disabled={sending || (!input.trim() && !attachment)}
                  aria-label="Send doubt"
                  className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}
