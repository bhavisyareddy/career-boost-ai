import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL = 'gemini-helium';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'item';
}

function extractJson<T>(rawText: string | undefined): T {
  const text = (rawText ?? '').trim();
  if (!text) {
    throw new Error('Empty response received from AI service.');
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    // Strip markdown code fences if present
    const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      return JSON.parse(fenceMatch[1].trim()) as T;
    }
    const firstBrace = text.indexOf('{');
    const lastBrace = text.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(text.slice(firstBrace, lastBrace + 1)) as T;
    }
    const firstBracket = text.indexOf('[');
    const lastBracket = text.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      return JSON.parse(text.slice(firstBracket, lastBracket + 1)) as T;
    }
    throw new Error('Could not parse structured data from AI response.');
  }
}

function extractSources(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): Array<{ title: string; url: string }> {
  const seen = new Set<string>();
  const sources: Array<{ title: string; url: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({
                url: ann.url,
                title: ann.title?.trim() || ann.url,
              });
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 10);
}

function formatApiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 500,
      message: 'The AI service key is missing or invalid. Please check Settings > Secrets and retry.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'AI usage limit reached temporarily. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: msg || 'Something went wrong while contacting the AI tutor. Please try again.',
  };
}

async function callWithRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (retries <= 0) throw err;
    await new Promise((r) => setTimeout(r, 800));
    return callWithRetry(fn, retries - 1);
  }
}

const app = express();
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// 1. Suggest 4 suitable careers (mix of Government, Entrance, and Private)
app.post('/api/ai/suggest-careers', async (req, res) => {
  try {
    const {
      educationLevel = '',
      interests = '',
      favoriteSubjects = '',
      strengths = '',
      customGoal = '',
    } = req.body ?? {};

    const hasCustomGoal = typeof customGoal === 'string' && customGoal.trim().length > 0;
    const prompt = hasCustomGoal
      ? `A student already has a target career goal: "${customGoal.trim()}".
Education level: "${educationLevel || 'Not specified'}".
Interests: "${interests || 'Not specified'}".
Favorite subjects: "${favoriteSubjects || 'Not specified'}".
Strengths: "${strengths || 'Not specified'}".

Suggest exactly 4 career options:
1. First option MUST be the student's exact target goal (refined clearly with its main exam or entry route).
2. The other 3 options MUST be smart closely-related alternatives covering: at least one Indian/relevant government exam career (e.g., UPSC CSE / IAS / IPS, SSC CGL, Banking IBPS/SBI, Railways RRB, Defence NDA/CDS, State PSC), at least one entrance-exam pathway (e.g., GATE, JEE, NEET, CAT, CLAT, CUET), and at least one private-sector career.

Do NOT invent fake exam names. Use real well-known exam names only.`
      : `Suggest exactly 4 well-matched career options for this student:
Education level: "${educationLevel || 'Class 12 / Undergraduate'}"
Interests: "${interests || 'Exploring options'}"
Favorite subjects: "${favoriteSubjects || 'General'}"
Strengths: "${strengths || 'Willing to learn'}"

Requirements:
- Across the 4 suggestions, you MUST include a balanced mix of:
  (a) Government careers & exams (e.g., UPSC CSE - IAS/IPS/IFS, SSC CGL, Banking IBPS/SBI PO, Railways RRB NTPC, Defence NDA/CDS/AFCAT, or State PSC),
  (b) Major entrance exam pathways (e.g., GATE, JEE, NEET, CAT, CLAT, CUET),
  (c) Strong private-sector careers (e.g., Software Engineer, Data Analyst, Product Designer, Financial Analyst, etc.).
- Give a crisp, encouraging 2-sentence reason tailored to the student's answers.
- List only REAL, established exam names (never invent exam names).`;

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction:
          'You are PathFinder AI, an honest and student-friendly career counselor specializing in both Indian government/competitive exams and private-sector careers. Keep language clear, encouraging, and practical. Never invent exam names.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              suggestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string', description: 'Concise career title' },
                    category: {
                      type: 'string',
                      enum: ['Government', 'Entrance', 'Private', 'Hybrid'],
                    },
                    reason: { type: 'string', description: '2 concise sentences explaining why this fits' },
                    primaryExams: {
                      type: 'array',
                      items: { type: 'string' },
                      description: 'Real exams required (or empty list if skill/portfolio-based)',
                    },
                    typicalTimeline: { type: 'string', description: 'e.g. 3–5 years after Class 12' },
                  },
                  required: ['title', 'category', 'reason', 'primaryExams', 'typicalTimeline'],
                },
              },
            },
            required: ['suggestions'],
          },
        },
      })
    );

    const parsed = extractJson<{ suggestions: unknown[] }>(interaction.output_text);
    res.json({ suggestions: (parsed.suggestions ?? []).slice(0, 4) });
  } catch (err) {
    const info = formatApiError(err);
    res.status(info.status).json({ error: info.message });
  }
});

// 2. Generate Visual Career Route Map (Plan A + Plan B + Plan C)
app.post('/api/ai/generate-roadmap', async (req, res) => {
  try {
    const { careerTitle = '', category = 'Hybrid', educationLevel = '', reason = '' } = req.body ?? {};
    if (!careerTitle.trim()) {
      res.status(400).json({ error: 'Career title is required.' });
      return;
    }

    const prompt = `Create a clear, practical step-by-step career route map for a student aiming to become: "${careerTitle.trim()}" (${category}).
Current education level: "${educationLevel || 'Student'}".
Context: "${reason}".

Provide:
1. "steps": 5 to 6 sequential Plan A steps from current level to landing the role (e.g., Foundation/Class 12 -> Entrance Exam -> Degree -> Training/Internship -> Target Exam -> Career Role). Each step must have:
   - id (short slug like "step-1")
   - order (integer starting at 1)
   - title (short clear milestone title)
   - duration (e.g. "1 year", "3–4 years", "6 months")
   - examNeeded (exact real exam name if needed, or "" if no exam required)
   - milestoneType ("education" | "exam" | "skill" | "internship" | "job")
   - description (1–2 simple sentences telling the student what to do)
2. "primaryExams": array of 2–4 real exam names relevant to this path and its backup routes. Only real, established exam names.
3. "planB": a realistic backup path if the student misses the main exam cutoff or needs an alternative government/private route. Include title, triggerCondition, description, and 3–4 short steps (title, duration, examNeeded, description).
4. "planC": a second safety-net career path using transferable skills (e.g., private sector, state PSC, allied exam, or skill-based career). Include title, triggerCondition, description, and 3–4 short steps (title, duration, examNeeded, description).

Never invent exam names.`;

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction:
          'You are PathFinder AI, an expert academic and career planner. Produce accurate, reassuring roadmaps with practical Plan B and Plan C backup options so students never feel stuck.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              primaryExams: { type: 'array', items: { type: 'string' } },
              steps: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    order: { type: 'integer' },
                    title: { type: 'string' },
                    duration: { type: 'string' },
                    examNeeded: { type: 'string' },
                    milestoneType: {
                      type: 'string',
                      enum: ['education', 'exam', 'skill', 'internship', 'job'],
                    },
                    description: { type: 'string' },
                  },
                  required: ['id', 'order', 'title', 'duration', 'examNeeded', 'milestoneType', 'description'],
                },
              },
              planB: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  triggerCondition: { type: 'string' },
                  description: { type: 'string' },
                  steps: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        title: { type: 'string' },
                        duration: { type: 'string' },
                        examNeeded: { type: 'string' },
                        description: { type: 'string' },
                      },
                      required: ['title', 'duration', 'examNeeded', 'description'],
                    },
                  },
                },
                required: ['title', 'triggerCondition', 'description', 'steps'],
              },
              planC: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  triggerCondition: { type: 'string' },
                  description: { type: 'string' },
                  steps: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        title: { type: 'string' },
                        duration: { type: 'string' },
                        examNeeded: { type: 'string' },
                        description: { type: 'string' },
                      },
                      required: ['title', 'duration', 'examNeeded', 'description'],
                    },
                  },
                },
                required: ['title', 'triggerCondition', 'description', 'steps'],
              },
            },
            required: ['primaryExams', 'steps', 'planB', 'planC'],
          },
        },
      })
    );

    const parsed = extractJson<Record<string, unknown>>(interaction.output_text);
    res.json(parsed);
  } catch (err) {
    const info = formatApiError(err);
    res.status(info.status).json({ error: info.message });
  }
});

// 3. Exam details, deadlines, age/attempt limits, official links & complete syllabus (Google Search grounded!)
app.post('/api/ai/exam-details', async (req, res) => {
  try {
    const { examName = '' } = req.body ?? {};
    if (!examName.trim()) {
      res.status(400).json({ error: 'Exam name is required.' });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const prompt = `Search for official, current information about the exam "${examName.trim()}" as of today (${today}).

Return ONLY a valid JSON object (no markdown commentary outside JSON) with this exact structure:
{
  "examName": "${examName.trim()}",
  "category": "Government" | "Entrance" | "Banking" | "Defence" | "Railways" | "State PSC" | "Private Certification" | "Other",
  "overview": {
    "eligibility": "Clear summary of educational qualification required",
    "pattern": "Stages, papers, duration, mode (CBT/offline), question types",
    "markingScheme": "Marks per question, negative marking if any, total marks",
    "ageLimit": "Exact age limits + relaxation note if government exam, or 'No upper age limit' / 'Not specified — verify officially'",
    "attemptLimit": "Attempt limits if applicable (e.g. UPSC General 6 attempts), or 'No strict limit' / 'Verify officially'",
    "officialWebsite": "Exact official government/conducting body URL (https://...)",
    "officialPapersUrl": "Exact official URL for previous year papers / question archive if available, else same official website",
    "dateConfidenceNote": "Honest note about which dates are officially announced vs tentative/not yet released. Always advise verifying on the official website."
  },
  "deadlines": [
    {
      "label": "Application Start",
      "dateText": "Official date if confirmed, or 'Expected: <Month Year> (not yet announced)' / 'Not confirmed — verify officially'",
      "isoDate": "YYYY-MM-DD ONLY if an exact official date is confirmed, otherwise empty string ''",
      "statusNote": "Confirmed" | "Tentative" | "Verify Officially" | "Closed"
    },
    {
      "label": "Application End",
      "dateText": "...",
      "isoDate": "...",
      "statusNote": "..."
    },
    {
      "label": "Exam Date",
      "dateText": "...",
      "isoDate": "...",
      "statusNote": "..."
    },
    {
      "label": "Result Date",
      "dateText": "...",
      "isoDate": "...",
      "statusNote": "..."
    }
  ],
  "syllabus": [
    {
      "subjectName": "Subject / Paper Name",
      "topics": ["Topic 1", "Topic 2", "Topic 3", "Topic 4"]
    }
  ]
}

CRITICAL HONESTY RULES:
- NEVER invent exam dates or fake URLs. If an exact date is not confirmed in search results, set isoDate to "" and statusNote to "Verify Officially" or "Tentative".
- Include 4 to 6 core subjects in "syllabus", each with 4 to 7 clear, exam-authentic topics.
- Always use real official websites (like upsc.gov.in, ssc.gov.in, ibps.in, gate2026.iitg.ac.in, jeemain.nta.nic.in, etc.).`;

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL,
        input: prompt,
        tools: [{ type: 'google_search' }],
        system_instruction:
          'You are an accurate exam research assistant. Use Google Search to find real official exam details, syllabus, dates, and URLs. Never fabricate dates or fake links. Return strict valid JSON only.',
        store: false,
      })
    );

    const parsed = extractJson<{
      examName?: string;
      category?: string;
      overview?: Record<string, string>;
      deadlines?: Array<{ label: string; dateText: string; isoDate: string; statusNote: string }>;
      syllabus?: Array<{ subjectName: string; topics: string[] }>;
    }>(interaction.output_text);

    const groundedSources = extractSources(interaction as Parameters<typeof extractSources>[0]);
    const officialUrl = parsed.overview?.officialWebsite || '';
    if (officialUrl && !groundedSources.some((s) => s.url === officialUrl)) {
      groundedSources.unshift({ title: `${examName.trim()} Official Website`, url: officialUrl });
    }

    res.json({
      examSlug: slugify(examName),
      examName: parsed.examName || examName.trim(),
      category: parsed.category || 'Exam',
      overview: {
        eligibility: parsed.overview?.eligibility || 'Please verify eligibility on the official notification.',
        pattern: parsed.overview?.pattern || 'Please verify exam pattern on the official website.',
        markingScheme: parsed.overview?.markingScheme || 'Please verify marking scheme officially.',
        ageLimit: parsed.overview?.ageLimit || 'Verify on official notification.',
        attemptLimit: parsed.overview?.attemptLimit || 'Verify on official notification.',
        officialWebsite: parsed.overview?.officialWebsite || '',
        officialPapersUrl: parsed.overview?.officialPapersUrl || parsed.overview?.officialWebsite || '',
        dateConfidenceNote:
          parsed.overview?.dateConfidenceNote ||
          'Verify all exam details, dates, and syllabus directly on the official website before applying.',
      },
      deadlines: (parsed.deadlines ?? []).slice(0, 6),
      syllabus: (parsed.syllabus ?? []).slice(0, 8),
      sources: groundedSources.slice(0, 8),
    });
  } catch (err) {
    const info = formatApiError(err);
    res.status(info.status).json({ error: info.message });
  }
});

// 4. Full Study Notes for a Syllabus Topic
app.post('/api/ai/study-notes', async (req, res) => {
  try {
    const { examName = '', subject = '', topic = '' } = req.body ?? {};
    if (!examName.trim() || !topic.trim()) {
      res.status(400).json({ error: 'Exam name and topic are required.' });
      return;
    }

    const prompt = `Write comprehensive, easy-to-understand study notes for a student preparing for "${examName.trim()}".
Subject: "${subject.trim() || 'General'}"
Topic: "${topic.trim()}"

Format "content" in clean Markdown with these exact sections:
## 1. Simple Overview
Explain the topic from scratch in clear everyday language so even a beginner grasps why it matters in ${examName.trim()}.

## 2. Core Concepts & Rules
Break down definitions, key formulas/articles/facts, frameworks, or steps using bullet points and clean tables where helpful.

## 3. Worked Examples
Give 2 to 3 realistic exam-style examples with step-by-step solutions or case applications.

## 4. Common Mistakes to Avoid
List 4 to 5 frequent errors students make in exams on this topic and how to avoid them.

## 5. Quick Revision Summary
A crisp cheat-sheet for last-minute review.

Also provide "keyPoints": an array of 5 concise one-line takeaways.`;

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction:
          'You are an exceptional exam tutor who writes crystal-clear, structured, accurate study notes with practical examples and common mistakes. Remind students where relevant to cross-check latest official syllabus updates.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              content: { type: 'string', description: 'Complete markdown study notes' },
              keyPoints: {
                type: 'array',
                items: { type: 'string' },
                description: '5 concise takeaway lines',
              },
            },
            required: ['content', 'keyPoints'],
          },
        },
      })
    );

    const parsed = extractJson<{ content: string; keyPoints: string[] }>(interaction.output_text);
    res.json({
      content: parsed.content || '',
      keyPoints: (parsed.keyPoints ?? []).slice(0, 8),
    });
  } catch (err) {
    const info = formatApiError(err);
    res.status(info.status).json({ error: info.message });
  }
});

// 5. Previous Year Papers (Year-wise practice questions based on past patterns)
app.post('/api/ai/previous-papers', async (req, res) => {
  try {
    const { examName = '', year = '2025', officialSourceUrl = '' } = req.body ?? {};
    if (!examName.trim()) {
      res.status(400).json({ error: 'Exam name is required.' });
      return;
    }

    const prompt = `Generate 8 realistic multiple-choice practice questions modeled closely after the "${examName.trim()}" (${year}) examination pattern, difficulty level, and syllabus style.

Important: These are AI-generated "practice questions based on past patterns", NOT verbatim copied leaked papers.
Vary the subjects/topics so the student gets a representative mini past-paper set.
Each question must have:
- id (e.g. "pyq-1")
- subject
- topic
- question
- options (array of exactly 4 realistic choices)
- correctIndex (0, 1, 2, or 3)
- explanation (clear step-by-step reasoning explaining why the answer is right and others are wrong)
- difficulty ("Easy" | "Moderate" | "Hard")`;

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction:
          'You are an expert competitive exam question setter. Create accurate, unambiguous past-pattern practice questions with verified answers and thorough step-by-step explanations.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    subject: { type: 'string' },
                    topic: { type: 'string' },
                    question: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctIndex: { type: 'integer' },
                    explanation: { type: 'string' },
                    difficulty: { type: 'string', enum: ['Easy', 'Moderate', 'Hard'] },
                  },
                  required: ['id', 'subject', 'topic', 'question', 'options', 'correctIndex', 'explanation', 'difficulty'],
                },
              },
            },
            required: ['questions'],
          },
        },
      })
    );

    const parsed = extractJson<{ questions: unknown[] }>(interaction.output_text);
    res.json({
      examName: examName.trim(),
      year: String(year),
      officialSourceUrl: officialSourceUrl || '',
      questions: (parsed.questions ?? []).slice(0, 12),
    });
  } catch (err) {
    const info = formatApiError(err);
    res.status(info.status).json({ error: info.message });
  }
});

// 6. Fresh Topic-wise / Full-length / Weak-topics Mock Test Generator
app.post('/api/ai/mock-test', async (req, res) => {
  try {
    const {
      examName = '',
      subject = '',
      topic = '',
      mode = 'topic',
      difficulty = 'Moderate',
      questionCount = 10,
      weakTopics = [],
      syllabusTopics = [],
    } = req.body ?? {};

    if (!examName.trim()) {
      res.status(400).json({ error: 'Exam name is required.' });
      return;
    }

    const safeCount = [10, 20, 30].includes(Number(questionCount)) ? Number(questionCount) : 10;
    const uniqueSeed = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    let scopeInstruction = '';
    if (mode === 'full') {
      const topicList = Array.isArray(syllabusTopics) && syllabusTopics.length > 0
        ? syllabusTopics.slice(0, 20).join(', ')
        : 'all major subjects and topics of the official syllabus';
      scopeInstruction = `This is a FULL-LENGTH mixed mock test covering across: ${topicList}. Distribute questions evenly across subjects and label each question with its exact subject and topic.`;
    } else if (mode === 'weak_retry') {
      const wt = Array.isArray(weakTopics) && weakTopics.length > 0
        ? weakTopics.join(', ')
        : topic || 'previously missed topics';
      scopeInstruction = `This is a TARGETED WEAK-TOPICS RETRY mock test focusing specifically on: ${wt}. Give fresh questions testing the core misunderstandings in those weak areas.`;
    } else {
      scopeInstruction = `Focus strictly on Exam: "${examName.trim()}", Subject: "${subject.trim()}", Topic: "${topic.trim()}".`;
    }

    const prompt = `Generate EXACTLY ${safeCount} brand-new, unique multiple-choice mock test questions for "${examName.trim()}".
Difficulty level: ${difficulty}.
Unique attempt seed (ensure fresh non-repetitive questions): ${uniqueSeed}
${scopeInstruction}

Rules:
- Generate exactly ${safeCount} distinct questions.
- Each question must have exactly 4 plausible options, 1 unambiguous correctIndex (0–3).
- Verify calculations and facts carefully before picking correctIndex.
- Include a clear, student-friendly explanation (2–4 sentences) and a short studyTip for what to revise if wrong.
- Avoid trivial or ambiguous wording.`;

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL,
        input: prompt,
        system_instruction:
          'You are a rigorous competitive exam mock-test author. Output strictly verified MCQs with accurate answers and helpful step-by-step explanations.',
        store: false,
        generation_config: {
          thinking_level: safeCount >= 20 ? 'low' : 'medium',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    subject: { type: 'string' },
                    topic: { type: 'string' },
                    question: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctIndex: { type: 'integer' },
                    explanation: { type: 'string' },
                    studyTip: { type: 'string' },
                  },
                  required: ['id', 'subject', 'topic', 'question', 'options', 'correctIndex', 'explanation', 'studyTip'],
                },
              },
            },
            required: ['questions'],
          },
        },
      })
    );

    const parsed = extractJson<{
      questions: Array<{
        id: string;
        subject: string;
        topic: string;
        question: string;
        options: string[];
        correctIndex: number;
        explanation: string;
        studyTip: string;
      }>;
    }>(interaction.output_text);

    const cleaned = (parsed.questions ?? []).slice(0, safeCount).map((q, idx) => ({
      ...q,
      id: q.id || `q-${idx + 1}`,
      subject: q.subject || subject || 'General',
      topic: q.topic || topic || 'Mixed',
      options: Array.isArray(q.options) && q.options.length === 4 ? q.options : ['Option A', 'Option B', 'Option C', 'Option D'],
      correctIndex: Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex <= 3 ? q.correctIndex : 0,
    }));

    res.json({ questions: cleaned });
  } catch (err) {
    const info = formatApiError(err);
    res.status(info.status).json({ error: info.message });
  }
});

// 7. Multimodal Doubt Assistant (Text + Image/PDF/File + Voice transcription text)
app.post('/api/ai/doubt-assistant', async (req, res) => {
  try {
    const {
      question = '',
      attachment = null,
      history = [],
      careerContext = '',
      examContext = '',
    } = req.body ?? {};

    if (!question.trim() && !attachment?.base64Data) {
      res.status(400).json({ error: 'Please type a question or attach a file/photo.' });
      return;
    }

    const recentContext = Array.isArray(history)
      ? history
          .slice(-6)
          .map((m: { role?: string; text?: string }) =>
            `${m.role === 'assistant' ? 'Tutor' : 'Student'}: ${(m.text ?? '').slice(0, 600)}`
          )
          .join('\n')
      : '';

    const systemInstruction = `You are PathFinder AI's friendly Doubt Assistant for students.
Student's current career goal: ${careerContext || 'Exploring career options'}
Student's active exam: ${examContext || 'General studies'}

How to answer:
- Explain in simple, calm, encouraging language — step by step.
- Tailor examples and exam tips to ${examContext || 'their goal'} when relevant.
- If a photo or PDF of a question or book page is attached, read it carefully, restate the question briefly, solve it step by step, and highlight the key concept or trap.
- Keep responses well-formatted with clean Markdown (short paragraphs, bullet steps, bold key answers).
- Never invent official exam dates; remind them to check the official website if they ask about deadlines.`;

    const contentBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'document'; mime_type: string; data: string }
    > = [];

    if (attachment?.base64Data && attachment?.mimeType) {
      const mime = String(attachment.mimeType);
      const data = String(attachment.base64Data);
      if (mime.startsWith('image/')) {
        contentBlocks.push({ type: 'image', mime_type: mime, data });
      } else if (mime === 'application/pdf') {
        contentBlocks.push({ type: 'document', mime_type: mime, data });
      } else if (mime.startsWith('text/')) {
        try {
          const decoded = Buffer.from(data, 'base64').toString('utf-8').slice(0, 12000);
          contentBlocks.push({
            type: 'text',
            text: `Attached file (${attachment.fileName || 'notes.txt'}):\n${decoded}`,
          });
        } catch {
          contentBlocks.push({ type: 'text', text: `[Attached file: ${attachment.fileName || 'file'}]` });
        }
      }
    }

    const promptText = [
      recentContext ? `Recent conversation:\n${recentContext}\n` : '',
      question.trim()
        ? `Student question: ${question.trim()}`
        : 'Please read the attached image/file carefully and explain or solve it step by step in simple language.',
    ]
      .filter(Boolean)
      .join('\n');

    contentBlocks.push({ type: 'text', text: promptText });

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL,
        input:
          contentBlocks.length === 1 && contentBlocks[0].type === 'text'
            ? contentBlocks[0].text
            : contentBlocks,
        system_instruction: systemInstruction,
        store: false,
      })
    );

    res.json({ reply: interaction.output_text || 'I could not generate a response. Please try asking again.' });
  } catch (err) {
    const info = formatApiError(err);
    res.status(info.status).json({ error: info.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');
  const resolvedDist = fs.existsSync(distPath) ? distPath : __dirname;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(resolvedDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(resolvedDist, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PathFinder AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
