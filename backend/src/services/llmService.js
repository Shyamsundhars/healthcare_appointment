const Anthropic = require('@anthropic-ai/sdk');
const env = require('../config/env');
const logger = require('../utils/logger');

const client = env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }) : null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Calls the Anthropic Messages API with a timeout and a small number of
 * retries (exponential backoff). Never throws — callers get either
 * { ok: true, text } or { ok: false, error } so a downed LLM can never break
 * the booking / visit-note flow ("LLM failures must be handled gracefully").
 */
async function callLLM(prompt, { maxTokens = 700 } = {}) {
  if (!client) {
    return { ok: false, error: 'ANTHROPIC_API_KEY not configured' };
  }

  const maxAttempts = env.LLM_MAX_RETRIES + 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.LLM_TIMEOUT_MS);
    try {
      const response = await client.messages.create(
        {
          model: env.ANTHROPIC_MODEL,
          max_tokens: maxTokens,
          messages: [{ role: 'user', content: prompt }],
        },
        { signal: controller.signal }
      );
      clearTimeout(timer);

      const text = response?.content?.find((b) => b.type === 'text')?.text;
      if (!text) return { ok: false, error: 'Empty LLM response' };
      return { ok: true, text };
    } catch (err) {
      clearTimeout(timer);
      logger.warn(`[llmService] attempt ${attempt}/${maxAttempts} failed:`, err.message || err);
      if (attempt < maxAttempts) {
        await sleep(500 * 2 ** (attempt - 1)); // 500ms, 1000ms, ...
      } else {
        return { ok: false, error: err.message || 'LLM call failed' };
      }
    }
  }
  return { ok: false, error: 'Unknown LLM failure' };
}

/** Extracts the first {...} JSON object found in a string, tolerating markdown fences. */
function extractJson(text) {
  const cleaned = text.replace(/```json|```/gi, '').trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('No JSON object found in LLM response');
  return JSON.parse(match[0]);
}

const VALID_URGENCY = new Set(['LOW', 'MEDIUM', 'HIGH']);

function fallbackPreVisitSummary(symptomsText) {
  return {
    urgencyLevel: 'MEDIUM',
    chiefComplaint: symptomsText.slice(0, 160),
    suggestedQuestions: [
      'When did these symptoms start, and have they been getting worse?',
      'Are you currently taking any medications, including over-the-counter ones?',
      'Do you have any relevant medical history or allergies I should know about?',
    ],
  };
}

/**
 * Pre-visit summary: urgency level + chief complaint + suggested questions
 * for the doctor, generated from the patient's free-text symptoms.
 */
async function generatePreVisitSummary(symptomsText) {
  const prompt =
    `Analyse these symptoms and return: urgency level (Low / Medium / High), chief complaint, ` +
    `and three suggested questions for the doctor. Symptoms: ${symptomsText}\n\n` +
    `Respond ONLY with a single minified JSON object, no prose, no markdown fences, in exactly this shape:\n` +
    `{"urgencyLevel":"LOW|MEDIUM|HIGH","chiefComplaint":"<one short sentence>","suggestedQuestions":["<q1>","<q2>","<q3>"]}`;

  const result = await callLLM(prompt, { maxTokens: 400 });

  if (!result.ok) {
    return { ...fallbackPreVisitSummary(symptomsText), llmStatus: 'FALLBACK', rawLlmResponse: null };
  }

  try {
    const parsed = extractJson(result.text);
    const urgencyLevel = String(parsed.urgencyLevel || '').toUpperCase();
    if (!VALID_URGENCY.has(urgencyLevel)) throw new Error(`Invalid urgencyLevel: ${parsed.urgencyLevel}`);
    if (!Array.isArray(parsed.suggestedQuestions) || parsed.suggestedQuestions.length === 0) {
      throw new Error('suggestedQuestions missing or empty');
    }
    return {
      urgencyLevel,
      chiefComplaint: String(parsed.chiefComplaint || '').slice(0, 300) || symptomsText.slice(0, 160),
      suggestedQuestions: parsed.suggestedQuestions.slice(0, 3).map(String),
      llmStatus: 'SUCCESS',
      rawLlmResponse: result.text,
    };
  } catch (err) {
    logger.warn('[llmService] Failed to parse pre-visit summary, using fallback:', err.message);
    return { ...fallbackPreVisitSummary(symptomsText), llmStatus: 'FALLBACK', rawLlmResponse: result.text };
  }
}

function fallbackPostVisitSummary(doctorNotes, prescription) {
  const medLines = prescription
    .map((p) => `- ${p.medicine}: ${p.dosage}, ${p.frequency}, for ${p.durationDays} day(s)`)
    .join('\n');
  return {
    patientSummary:
      `Here is a summary of your visit.\n\n${doctorNotes}\n\n` +
      (prescription.length
        ? `Your prescribed medication(s):\n${medLines}`
        : 'No medication was prescribed at this visit.'),
    followUpSteps: 'Please follow your doctor\'s instructions above. Contact the clinic if symptoms worsen or do not improve.',
  };
}

/**
 * Post-visit summary: converts clinical notes + structured prescription into
 * a patient-friendly explanation with a medication schedule and follow-up steps.
 */
async function generatePostVisitSummary(doctorNotes, prescription) {
  const prescriptionText = prescription.length
    ? prescription.map((p) => `${p.medicine} — ${p.dosage}, ${p.frequency}, for ${p.durationDays} days`).join('; ')
    : 'None prescribed';

  const prompt =
    `Convert these clinical notes into a patient-friendly summary with medication schedule and follow-up steps.\n` +
    `Clinical notes: ${doctorNotes}\n` +
    `Prescription: ${prescriptionText}\n\n` +
    `Write in plain, warm, reassuring language a non-medical patient can understand. Avoid unexplained jargon.\n` +
    `Respond ONLY with a single minified JSON object, no prose, no markdown fences, in exactly this shape:\n` +
    `{"patientSummary":"<2-4 short paragraphs as one string, using \\n between paragraphs>","followUpSteps":"<1-2 sentences on what to do next / when to come back>"}`;

  const result = await callLLM(prompt, { maxTokens: 800 });

  if (!result.ok) {
    return { ...fallbackPostVisitSummary(doctorNotes, prescription), llmStatus: 'FALLBACK', rawLlmResponse: null };
  }

  try {
    const parsed = extractJson(result.text);
    if (!parsed.patientSummary) throw new Error('patientSummary missing');
    return {
      patientSummary: String(parsed.patientSummary),
      followUpSteps: String(parsed.followUpSteps || ''),
      llmStatus: 'SUCCESS',
      rawLlmResponse: result.text,
    };
  } catch (err) {
    logger.warn('[llmService] Failed to parse post-visit summary, using fallback:', err.message);
    return { ...fallbackPostVisitSummary(doctorNotes, prescription), llmStatus: 'FALLBACK', rawLlmResponse: result.text };
  }
}

module.exports = { generatePreVisitSummary, generatePostVisitSummary };
