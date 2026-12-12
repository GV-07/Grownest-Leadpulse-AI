import { EnquiryCategory, LeadRecord } from '../types/leads';

const FIRST_NAMES = [
  'Elena', 'Marcus', 'Priya', 'Daniel', 'Sofia', 'Kenji', 'Hannah', 'Arjun',
  'Claire', 'Liam', 'Nadia', 'Victor', 'Rachel', 'Tariq', 'Mei', 'Lucas',
  'Amara', 'Owen', 'Nora', 'Siddharth', 'Beatrice', 'Julian', 'Leila', 'Ethan',
  'Camille', 'Rohan', 'Tessa', 'Mateo', 'Ananya', 'Gavin', 'Yuki', 'Isabel',
];

const LAST_NAMES = [
  'Vance', 'Chen', 'Patel', 'Kowalski', 'Alvarez', 'Nakamura', 'Lindqvist', 'Mehta',
  'Beaumont', 'OConnor', 'Haddad', 'Morozov', 'Kim', 'Mansoor', 'Tanaka', 'Weber',
  'Okafor', 'Thorne', 'Reyes', 'Kulkarni', 'Laurent', 'Mercer', 'Farah', 'Brooks',
  'Moreau', 'Desai', 'Sorensen', 'Silva', 'Nair', 'Gallagher', 'Sato', 'Dominguez',
];

const ROLES = [
  'VP of Revenue Operations',
  'Chief Technology Officer',
  'Head of Cloud Infrastructure',
  'Director of Engineering',
  'VP of Procurement & IT',
  'Enterprise Architecture Lead',
  'Head of Digital Transformation',
  'Director of Product Operations',
];

const COMPANY_PREFIXES = [
  'Northstar', 'Vanguard', 'Aether', 'Meridian', 'Stratos', 'Helios', 'Kinetix', 'Apex',
  'Cobalt', 'Solstice', 'Vertex', 'Pinnacle', 'Caliber', 'Nexus', 'Beacon', 'Harbor',
  'Summit', 'Cortex', 'Silverline', 'Atlas', 'Orion', 'Keystone', 'Bridgeway', 'Vector',
];

const COMPANY_SUFFIXES = [
  'Systems', 'Logistics', 'Financial', 'Health', 'Technologies', 'Dynamics',
  'Networks', 'Manufacturing', 'Commerce', 'Analytics', 'Cloud', 'Industries',
];

const CATEGORIES: EnquiryCategory[] = [
  'Enterprise SaaS',
  'Consulting',
  'Cloud Migration',
  'Custom Dev',
  'Support',
];

function createPrng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function computeActivityVelocity(
  avgCallDurationMins: number,
  messageEngagementRate: number,
  daysSinceLastActivity: number,
  unansweredFollowups: number,
  avgResponseTimeHrs: number
): number {
  const callComponent = Math.min(100, (avgCallDurationMins / 36) * 100);
  const speedComponent = Math.max(0, 100 - (avgResponseTimeHrs / 96) * 85);
  const baseSignal =
    0.46 * messageEngagementRate +
    0.34 * callComponent +
    0.20 * speedComponent;

  const recencyDecay = Math.exp(-0.045 * daysSinceLastActivity);
  const ghostingPenalty = Math.exp(-0.24 * unansweredFollowups);
  return Math.round(clamp(baseSignal * recencyDecay * ghostingPenalty, 0, 100) * 10) / 10;
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

export function generateSyntheticLeads(count = 5000, seed = 20261211): LeadRecord[] {
  const rand = createPrng(seed);
  const records: LeadRecord[] = [];

  for (let i = 0; i < count; i++) {
    const first = FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)];
    const last = LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)];
    const role = ROLES[Math.floor(rand() * ROLES.length)];
    const comp = `${COMPANY_PREFIXES[Math.floor(rand() * COMPANY_PREFIXES.length)]} ${
      COMPANY_SUFFIXES[Math.floor(rand() * COMPANY_SUFFIXES.length)]
    }`;

    const catRoll = rand();
    let enquiry_category: EnquiryCategory;
    if (catRoll < 0.30) enquiry_category = 'Enterprise SaaS';
    else if (catRoll < 0.52) enquiry_category = 'Cloud Migration';
    else if (catRoll < 0.72) enquiry_category = 'Consulting';
    else if (catRoll < 0.87) enquiry_category = 'Custom Dev';
    else enquiry_category = 'Support';

    // Archetype mixture for realistic B2B pipeline distribution
    const arch = rand();
    let avg_call_duration_mins: number;
    let avg_response_time_hrs: number;
    let message_engagement_rate: number;
    let followup_count: number;
    let unanswered_followups: number;
    let days_since_first_touch: number;
    let days_since_last_activity: number;
    let data_completeness_score: number;

    if (arch < 0.15) {
      // Active high-intent leads
      avg_call_duration_mins = 18 + rand() * 27;
      avg_response_time_hrs = 0.5 + rand() * 7.5;
      message_engagement_rate = 62 + rand() * 38;
      followup_count = 2 + Math.floor(rand() * 6);
      unanswered_followups = rand() < 0.82 ? 0 : 1;
      days_since_last_activity = Math.floor(rand() * 7);
      days_since_first_touch = days_since_last_activity + 4 + Math.floor(rand() * 35);
      data_completeness_score = 76 + Math.floor(rand() * 25);
    } else if (arch < 0.32) {
      // Dormant high-fit prospects (inactive >21 days, good historical call engagement)
      avg_call_duration_mins = 13 + rand() * 25;
      avg_response_time_hrs = 4 + rand() * 28;
      message_engagement_rate = 34 + rand() * 44;
      followup_count = 4 + Math.floor(rand() * 8);
      unanswered_followups = 2 + Math.floor(rand() * 4);
      days_since_last_activity = 22 + Math.floor(rand() * 48);
      days_since_first_touch = days_since_last_activity + 12 + Math.floor(rand() * 45);
      data_completeness_score = 68 + Math.floor(rand() * 30);
    } else if (arch < 0.46) {
      // Incomplete / thin historical leads (new inbound or partial CRM capture)
      avg_call_duration_mins = rand() < 0.45 ? 0 : 4 + rand() * 18;
      avg_response_time_hrs = 2 + rand() * 36;
      message_engagement_rate = 25 + rand() * 55;
      followup_count = 1 + Math.floor(rand() * 3);
      unanswered_followups = Math.floor(rand() * 2);
      days_since_last_activity = Math.floor(rand() * 14);
      days_since_first_touch = days_since_last_activity + 1 + Math.floor(rand() * 10);
      data_completeness_score = 18 + Math.floor(rand() * 30); // < 48% triggers uncertainty warning
    } else if (arch < 0.74) {
      // Steady warm pipeline
      avg_call_duration_mins = 8 + rand() * 19;
      avg_response_time_hrs = 6 + rand() * 42;
      message_engagement_rate = 35 + rand() * 45;
      followup_count = 2 + Math.floor(rand() * 7);
      unanswered_followups = Math.floor(rand() * 3);
      days_since_last_activity = 3 + Math.floor(rand() * 18);
      days_since_first_touch = days_since_last_activity + 7 + Math.floor(rand() * 45);
      data_completeness_score = 55 + Math.floor(rand() * 42);
    } else {
      // Cold / low-intent leads
      avg_call_duration_mins = rand() * 9;
      avg_response_time_hrs = 32 + rand() * 88;
      message_engagement_rate = rand() * 28;
      followup_count = 3 + Math.floor(rand() * 12);
      unanswered_followups = Math.min(8, 2 + Math.floor(rand() * 7));
      days_since_last_activity = 14 + Math.floor(rand() * 65);
      days_since_first_touch = days_since_last_activity + 10 + Math.floor(rand() * 45);
      data_completeness_score = 45 + Math.floor(rand() * 50);
    }

    avg_call_duration_mins = Math.round(clamp(avg_call_duration_mins, 0, 45) * 10) / 10;
    avg_response_time_hrs = Math.round(clamp(avg_response_time_hrs, 0.5, 120) * 10) / 10;
    message_engagement_rate = Math.round(clamp(message_engagement_rate, 0, 100) * 10) / 10;
    followup_count = clamp(followup_count, 1, 15);
    unanswered_followups = clamp(unanswered_followups, 0, Math.min(8, followup_count));
    data_completeness_score = Math.round(clamp(data_completeness_score, 12, 100));

    const activity_velocity_score = computeActivityVelocity(
      avg_call_duration_mins,
      message_engagement_rate,
      days_since_last_activity,
      unanswered_followups,
      avg_response_time_hrs
    );

    // Non-linear latent conversion probability (calibrated to ~18% positive class)
    const callFastInteraction =
      avg_call_duration_mins >= 18 && avg_response_time_hrs <= 8 ? 1.15 : 0;
    const engagementRecencyInteraction =
      message_engagement_rate >= 60 && days_since_last_activity <= 7 ? 0.85 : 0;
    const ghostingCliff = unanswered_followups >= 3 ? -1.25 : 0;
    const categoryBoost =
      enquiry_category === 'Enterprise SaaS'
        ? 0.35
        : enquiry_category === 'Cloud Migration'
          ? 0.25
          : enquiry_category === 'Support'
            ? -0.35
            : 0;

    const latentLogit =
      -2.45 +
      0.068 * avg_call_duration_mins -
      0.022 * avg_response_time_hrs +
      0.026 * message_engagement_rate +
      0.022 * activity_velocity_score -
      0.42 * unanswered_followups -
      0.032 * days_since_last_activity +
      callFastInteraction +
      engagementRecencyInteraction +
      ghostingCliff +
      categoryBoost +
      (rand() - 0.5) * 0.9;

    const trueProb = sigmoid(latentLogit);
    const actual_converted: 0 | 1 = rand() < trueProb ? 1 : 0;

    records.push({
      lead_id: `GLP-${10001 + i}`,
      name: `${first} ${last}`,
      role,
      company: comp,
      enquiry_category,
      days_since_first_touch,
      days_since_last_activity,
      avg_call_duration_mins,
      avg_response_time_hrs,
      message_engagement_rate,
      followup_count,
      unanswered_followups,
      activity_velocity_score,
      data_completeness_score,
      actual_converted,
      point_in_time_cutoff_verified: true,
    });
  }

  return records;
}

export function exportLeadsToCsv(
  leads: Array<{
    lead_id: string;
    name: string;
    company: string;
    enquiry_category: string;
    days_since_first_touch: number;
    days_since_last_activity: number;
    avg_call_duration_mins: number;
    avg_response_time_hrs: number;
    message_engagement_rate: number;
    followup_count: number;
    unanswered_followups: number;
    activity_velocity_score: number;
    data_completeness_score: number;
    actual_converted: number;
    activeProbability: number;
    priorityTier: string;
    engagementStatus: string;
  }>
): string {
  const headers = [
    'lead_id',
    'name',
    'company',
    'enquiry_category',
    'days_since_first_touch',
    'days_since_last_activity',
    'avg_call_duration_mins',
    'avg_response_time_hrs',
    'message_engagement_rate',
    'followup_count',
    'unanswered_followups',
    'activity_velocity_score',
    'data_completeness_score',
    'predicted_probability',
    'priority_tier',
    'engagement_status',
    'actual_converted',
  ];

  const escape = (v: string | number) => {
    const s = String(v);
    return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const rows = leads.map((l) =>
    [
      l.lead_id,
      l.name,
      l.company,
      l.enquiry_category,
      l.days_since_first_touch,
      l.days_since_last_activity,
      l.avg_call_duration_mins,
      l.avg_response_time_hrs,
      l.message_engagement_rate,
      l.followup_count,
      l.unanswered_followups,
      l.activity_velocity_score,
      l.data_completeness_score,
      (l.activeProbability * 100).toFixed(1) + '%',
      l.priorityTier,
      l.engagementStatus,
      l.actual_converted,
    ]
      .map(escape)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}
