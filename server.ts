import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const GEMINI_MODEL = 'gemini-3.5-flash-lite';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add a valid key in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('fetch failed');
      if (!isTransient || attempt === 1) break;
      await new Promise((r) => setTimeout(r, 650));
    }
  }
  throw lastErr;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  if (rawMessage.includes('GEMINI_API_KEY is not configured')) {
    return { status: 400, message: rawMessage };
  }
  if (rawMessage.includes('NOT_FOUND') || rawMessage.includes('404')) {
    return {
      status: 404,
      message: `Requested Gemini model (${GEMINI_MODEL}) was not found or is unavailable for your project. Please verify model access in Settings > Secrets.`,
    };
  }
  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('400')) {
    return {
      status: 400,
      message: 'Invalid Gemini API key. Please check your key in the Settings > Secrets panel.',
    };
  }
  if (rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('403')) {
    return {
      status: 403,
      message: 'Permission denied for Gemini API. Verify your API key in Settings > Secrets.',
    };
  }
  if (
    rawMessage.includes('RESOURCE_EXHAUSTED') ||
    rawMessage.includes('429') ||
    rawMessage.toLowerCase().includes('quota')
  ) {
    return {
      status: 429,
      message:
        'Gemini API quota or rate limit exceeded. Wait a moment and retry, or upgrade/select a billing-enabled key in Settings > Secrets.',
    };
  }
  if (
    rawMessage.includes('fetch failed') ||
    rawMessage.includes('ECONNREFUSED') ||
    rawMessage.includes('ETIMEDOUT')
  ) {
    return {
      status: 503,
      message:
        'Network connection to Gemini AI service timed out or failed. Please check connectivity and retry.',
    };
  }
  return { status: 500, message: rawMessage || 'Failed to generate AI response.' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, model: GEMINI_MODEL });
  });

  app.post('/api/gemini/explain-lead', async (req: Request, res: Response) => {
    try {
      const { lead, modelName, output } = req.body ?? {};
      if (!lead || !output) {
        res.status(400).json({ error: 'Missing lead or prediction payload.' });
        return;
      }

      const ai = getGeminiClient();
      const driversText = Array.isArray(output.shapDrivers)
        ? output.shapDrivers
            .slice(0, 5)
            .map(
              (d: { label: string; rawValue: string; contribution: number }) =>
                `- ${d.label} (${d.rawValue}): ${d.contribution >= 0 ? '+' : ''}${d.contribution} pts`
            )
            .join('\n')
        : '';

      const prompt = `Analyze this B2B sales lead prediction from Grownest LeadPulse AI and provide an executive, plain-language explanation grounded strictly in the observed metrics.

Lead Profile:
- ID: ${lead.lead_id} | Name: ${lead.name} (${lead.role} at ${lead.company})
- Enquiry Category: ${lead.enquiry_category}
- Days Since First Touch: ${lead.days_since_first_touch} | Days Inactive: ${lead.days_since_last_activity}
- Avg Call Duration: ${lead.avg_call_duration_mins} mins
- Avg Response Time: ${lead.avg_response_time_hrs} hrs
- Message Engagement Rate: ${lead.message_engagement_rate}%
- Follow-ups: ${lead.followup_count} total, ${lead.unanswered_followups} unanswered
- Activity Velocity Score: ${lead.activity_velocity_score}/100
- Historical Data Completeness: ${lead.data_completeness_score}%

Model Prediction (${modelName}):
- Conversion Probability: ${(output.probability * 100).toFixed(1)}%
- 90% Confidence Interval: ${(output.confidenceInterval[0] * 100).toFixed(1)}% to ${(output.confidenceInterval[1] * 100).toFixed(1)}%
- Priority Tier: ${output.priorityTier} | Status: ${output.engagementStatus}
- Uncertainty Flag: ${output.uncertaintyFlag ? 'YES (sparse CRM history)' : 'NO'}

Top SHAP Feature Drivers:
${driversText}

Explain why the model scored this lead at ${(output.probability * 100).toFixed(1)}%, highlight any data-completeness uncertainty if applicable, identify the single biggest conversion risk, and recommend one concrete next action.`;

      const response = await generateWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction:
            'You are an enterprise Revenue Operations data scientist explaining B2B lead conversion predictions. Be concise, analytical, specific to the numbers provided, and free of hype.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: '2-3 sentence narrative explaining the conversion score and key drivers.',
              },
              key_risk: {
                type: Type.STRING,
                description: '1 concise sentence identifying the main risk or data-completeness caveat.',
              },
              recommended_next_step: {
                type: Type.STRING,
                description: '1 concrete, actionable next step for the account executive.',
              },
            },
            required: ['summary', 'key_risk', 'recommended_next_step'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/gemini/ghosting-strategy', async (req: Request, res: Response) => {
    try {
      const {
        lead,
        baselineProbability,
        simulatedProbability,
        baselineStatus,
        simulatedStatus,
        addedUnanswered,
        addedInactiveDays,
        simulatedVelocity,
      } = req.body ?? {};

      if (!lead) {
        res.status(400).json({ error: 'Missing lead payload for ghosting simulation.' });
        return;
      }

      const ai = getGeminiClient();
      const prompt = `A previously high-intent B2B lead has stopped responding. Design a tailored, non-pushy reactivation strategy grounded in their enquiry category and prior engagement.

Lead Context:
- Contact: ${lead.name}, ${lead.role} at ${lead.company}
- Enquiry Category: ${lead.enquiry_category}
- Prior Avg Call Duration: ${lead.avg_call_duration_mins} mins (historically strong discovery interest)
- Prior Message Engagement: ${lead.message_engagement_rate}%
- Baseline Probability: ${(baselineProbability * 100).toFixed(1)}% (${baselineStatus})
- Post-Ghosting Probability: ${(simulatedProbability * 100).toFixed(1)}% (${simulatedStatus})
- Simulated Additional Unanswered Follow-ups: +${addedUnanswered} (total unanswered: ${lead.unanswered_followups + addedUnanswered})
- Simulated Additional Days Inactive: +${addedInactiveDays}d (total days inactive: ${lead.days_since_last_activity + addedInactiveDays}d)
- Decayed Activity Velocity Score: ${simulatedVelocity}/100

Create a non-pushy, high-empathy recovery playbook that avoids "just checking in" clichés and gives the buyer an easy, value-first off-ramp or re-entry point.`;

      const response = await generateWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a senior Enterprise B2B Revenue Strategist specializing in executive deal recovery when buyers go dark. Never write pushy or guilt-tripping copy.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnosis: {
                type: Type.STRING,
                description: 'Brief behavioral diagnosis of why momentum stalled based on the decay metrics.',
              },
              recommended_wait_window: {
                type: Type.STRING,
                description: 'Exact cooldown period before next touch (e.g., "Wait 5 business days before outreach").',
              },
              recovery_channel: {
                type: Type.STRING,
                enum: ['Email', 'LinkedIn', 'Phone Brief', 'WhatsApp'],
                description: 'Best channel to break the silence without friction.',
              },
              non_pushy_message: {
                type: Type.STRING,
                description: 'Ready-to-send 3-5 sentence message referencing their specific enquiry category and previous call depth.',
              },
              value_anchor: {
                type: Type.STRING,
                description: 'Specific no-strings asset (benchmark, architecture brief, ROI model) tailored to their enquiry category.',
              },
              escalation_guardrail: {
                type: Type.STRING,
                description: 'When to pause automated sequences and switch to executive alignment or closed-lost nurture.',
              },
            },
            required: [
              'diagnosis',
              'recommended_wait_window',
              'recovery_channel',
              'non_pushy_message',
              'value_anchor',
              'escalation_guardrail',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/gemini/reactivation-campaign', async (req: Request, res: Response) => {
    try {
      const { lead, probability, tone } = req.body ?? {};
      if (!lead) {
        res.status(400).json({ error: 'Missing lead payload for reactivation campaign.' });
        return;
      }

      const selectedTone = tone || 'Consultative Advisor';
      const ai = getGeminiClient();

      const prompt = `Generate a personalized multi-channel reactivation recommendation for a Dormant / Disengaged high-fit B2B prospect.

Prospect Details:
- Name: ${lead.name} (${lead.role})
- Company: ${lead.company}
- Enquiry Category: ${lead.enquiry_category}
- Historical Avg Call Duration: ${lead.avg_call_duration_mins} mins
- Historical Message Engagement: ${lead.message_engagement_rate}%
- Days Since Last Activity: ${lead.days_since_last_activity} days
- Unanswered Follow-ups: ${lead.unanswered_followups} of ${lead.followup_count}
- Current Conversion Probability: ${(probability * 100).toFixed(1)}%
- Requested Outreach Tone: ${selectedTone}

Requirements:
1. Choose the optimal channel among Email, WhatsApp, or LinkedIn based on their role, engagement history, and inactivity length.
2. Specify optimal day/time timing window.
3. Provide 3 concise, tailored talking points for the sales rep grounded in their ${lead.enquiry_category} enquiry and past ${lead.avg_call_duration_mins}-minute call / ${lead.message_engagement_rate}% message history.
4. Draft personalized outreach copy strictly matching the "${selectedTone}" tone and explicitly referencing their ${lead.enquiry_category} interest.
5. Provide a concrete, category-specific value-add hook (e.g., migration checklist, TCO benchmark, architecture review).`;

      const response = await generateWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a B2B Lifecycle & Account-Based Marketing Director crafting tailored reactivation recommendations for dormant enterprise buyers. Output clean, realistic, ready-to-send outreach copy.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommended_channel: {
                type: Type.STRING,
                enum: ['Email', 'WhatsApp', 'LinkedIn'],
              },
              optimal_timing: {
                type: Type.STRING,
                description: 'Recommended send window and timezone guidance.',
              },
              subject_or_hook_line: {
                type: Type.STRING,
                description: 'Concise subject line or opening hook.',
              },
              talking_points: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 tailored talking points for the sales rep referencing enquiry category and past engagement.',
              },
              outreach_copy: {
                type: Type.STRING,
                description: 'Complete personalized outreach draft ready to send.',
              },
              value_add_hook: {
                type: Type.STRING,
                description: 'Specific high-value offer or asset tied to their enquiry category.',
              },
              tone_applied: {
                type: Type.STRING,
                description: 'Tone profile applied.',
              },
              rationale: {
                type: Type.STRING,
                description: '1-2 sentence explanation of why this channel and hook fit their historical engagement profile.',
              },
            },
            required: [
              'recommended_channel',
              'optimal_timing',
              'subject_or_hook_line',
              'talking_points',
              'outreach_copy',
              'value_add_hook',
              'tone_applied',
              'rationale',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Grownest LeadPulse AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
