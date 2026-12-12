import {
  GhostingStrategyResponse,
  ModelOutput,
  OutreachTone,
  ReactivationCampaign,
  ScoredLead,
} from '../types/leads';

export interface LeadExplanationResponse {
  summary: string;
  key_risk: string;
  recommended_next_step: string;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      'Network error while connecting to the AI service. Check your connection and try again.'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 429) {
      throw new Error(
        data.error ||
          'API quota or rate limit reached. Wait a moment to retry, or check your key in Settings > Secrets.'
      );
    }
    if (res.status === 404) {
      throw new Error(
        data.error ||
          'The requested AI model endpoint was not found (404). Please verify model configuration.'
      );
    }
    throw new Error(
      data.error || `AI request failed (${res.status}). Please retry shortly.`
    );
  }
  return data as T;
}

export function fetchLeadExplanation(
  lead: ScoredLead,
  modelName: string,
  output: ModelOutput
): Promise<LeadExplanationResponse> {
  return postJson<LeadExplanationResponse>('/api/gemini/explain-lead', {
    lead,
    modelName,
    output,
  });
}

export function fetchGhostingStrategy(params: {
  lead: ScoredLead;
  baselineProbability: number;
  simulatedProbability: number;
  baselineStatus: string;
  simulatedStatus: string;
  addedUnanswered: number;
  addedInactiveDays: number;
  simulatedVelocity: number;
}): Promise<GhostingStrategyResponse> {
  return postJson<GhostingStrategyResponse>('/api/gemini/ghosting-strategy', params);
}

export function fetchReactivationCampaign(params: {
  lead: ScoredLead;
  probability: number;
  tone: OutreachTone;
}): Promise<ReactivationCampaign> {
  return postJson<ReactivationCampaign>('/api/gemini/reactivation-campaign', params);
}
