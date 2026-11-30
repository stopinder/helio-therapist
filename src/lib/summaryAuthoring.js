import { MODALITY_SECTION_GROUPS, summaryLensSectionGroups } from './summaryLenses.js';
// Shared by every client-facing summary surface and both server generation routes.
// This module contains no client records, practitioner defaults or network requests.
export const SUMMARY_POLICY_VERSION = 'helios-summary-authoring/1.5.0';
export const SUMMARY_AUDIENCES = Object.freeze(['auto', 'individual', 'shared']);
export const SUMMARY_ADDITIONS = Object.freeze(['none', 'exercise', 'resource', 'exercise_and_resource']);
export const SUMMARY_SECTION_GROUPS = Object.freeze([
  { heading: 'What we worked on', fields: ['opening', 'whatWeWorkedOn'] },
  { heading: 'Making sense of the work', fields: ['patternsOverTime', 'perspectiveReflection'] },
  { heading: 'What you noticed and what helped', fields: ['changesAndExceptions', 'strengthsAndResources'] },
  { heading: 'Looking ahead', fields: ['betweenSession', 'closing'] }
]);
export const ACROSS_SESSION_SECTION_GROUPS = Object.freeze([
  { heading: 'The recurring pattern', fields: ['opening', 'patternsOverTime'] },
  { heading: 'What is changing', fields: ['changesAndExceptions'] },
  { heading: 'What helps, and under what conditions', fields: ['strengthsAndResources'] },
  { heading: 'What remains unresolved', fields: ['whatWeWorkedOn', 'perspectiveReflection'] },
  { heading: 'Where the work might go next', fields: ['betweenSession', 'closing'] }
]);
export const SUMMARY_HEADINGS = new Set([
  ...SUMMARY_SECTION_GROUPS.map(group => group.heading),
  ...ACROSS_SESSION_SECTION_GROUPS.map(group => group.heading),
  ...Object.values(MODALITY_SECTION_GROUPS).flat().map(group => group.heading),
  ...['clinical', 'gentle_cbt', 'internal_family_systems', 'transactional_analysis'].flatMap(lens => summaryLensSectionGroups(lens, 'across_session_review', []).map(group => group.heading)),
  'Optional exercise to consider', 'Somatic check-in', 'Optional resource',
  'Changes and resources', // Recognise headings in previously saved summaries.
  'Where things are now', 'What we have been working on', 'Patterns across our recent work',
  'What has shifted \u2014 and what has been different', 'Strengths and resources',
  'Making sense of what we have noticed', 'A gentle CBT perspective', 'An integrative perspective',
  'An Internal Family Systems perspective', 'Different parts of you in this work',
  'A Transactional Analysis perspective', 'Ideas to carry forward', 'Closing reflection'
]);
function invalid(message) {
  return Object.assign(new Error(message), { code: 'INVALID_SUMMARY_OPTIONS', status: 400 });
}
export function safeResourceUrl(value) {
  if (typeof value !== 'string' || value.length > 1000 || /[\r\n\u0000-\u001f]/.test(value)) throw invalid('Provide a valid public HTTPS resource link.');
  let url;
  try { url = new URL(value.trim()); } catch { throw invalid('Provide a valid public HTTPS resource link.'); }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') ||
      !url.hostname.includes('.') || /(^|\.)(localhost|local|internal|test|invalid)$/.test(url.hostname) ||
      /^[\d.]+$/.test(url.hostname) || url.hostname.includes(':')) throw invalid('Only public HTTPS resource links are supported.');
  url.hash = '';
  return url.href;
}
export function normalizeSummaryOptions(value = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !['audience', 'addition', 'resource'].includes(key))) throw invalid('Choose valid summary preferences.');
  const audience = value.audience ?? 'auto';
  const addition = value.addition ?? 'none';
  if (!SUMMARY_AUDIENCES.includes(audience) || !SUMMARY_ADDITIONS.includes(addition)) throw invalid('Choose a valid audience and optional addition.');
  const wantsResource = ['resource', 'exercise_and_resource'].includes(addition);
  let resource = null;
  if (wantsResource) {
    const item = value.resource;
    if (!item || typeof item !== 'object' || Array.isArray(item) || item.reviewed !== true ||
        typeof item.title !== 'string' || !item.title.trim() || item.title.length > 180 ||
        (item.purpose !== undefined && (typeof item.purpose !== 'string' || item.purpose.length > 500))) {
      throw invalid('Review the resource and its suitability before including it.');
    }
    resource = { url: safeResourceUrl(item.url), title: item.title.trim().replace(/[\r\n]+/g, ' '),
      purpose: (item.purpose || '').trim(), reviewed: true };
  } else if (value.resource != null) {
    throw invalid('A resource cannot be included when no resource addition was selected.');
  }
  return { audience, addition, resource };
}
export function summaryTherapistDirections(guidance = '', refinement = '') {
  return { guidance: guidance.trim(), revision: refinement.trim() };
}

// Exercise requests describe deliverables, not interventions already performed.
// Detection is deliberately limited to explicit imperatives / requests, not incidental
// source mentions of sensing, homework or a completed exercise.
export function summaryInstructionRequirements(guidance = '', refinement = '', options = {}) {
  const request = [guidance, refinement].filter(Boolean).join('\n');
  const actionable = /(?:provide|include|write|draft|create|prepare|give|add|describe|outline|explain|suggest|request|instructions?\s+(?:for|on)|step[- ]by[- ]step|how\s+to|guide\s+(?:to|for|on)).{0,150}(?:exercis(?:e|es)|practice|sensing|somatic|body\s*scan|check[- ]?in)|(?:exercis(?:e|es)|practice|sensing|somatic\s+check[- ]?in).{0,100}(?:instructions?|steps?|guide|description|how\s+to)/i.test(request);
  const exercise = wantsSummaryExercise(options) || actionable;
  const eightPoint = exercise && (/(?:eight|8)[- ]point(?:ed)?\s+(?:sensing\s+)?(?:exercise|practice|sequence)?/i.test(request) || /(?:points?\s+)?(?:one|1)\s+(?:through|to|[-–])\s+(?:eight|8)\b/i.test(request));
  const somaticCheckIn = exercise && /(?:somatic|bodily|body)[- ]?\s*check[- ]?in/i.test(request);
  const sixPoint = exercise && /(?:six|6)[- ]point(?:ed)?\s+(?:exercise|practice|sequence)?/i.test(request);
  return { exercise, eightPoint, sixPoint, somaticCheckIn };
}
export function effectiveSummaryOptions(options = {}, guidance = '', refinement = '') {
  const normalized = normalizeSummaryOptions(options);
  if (!summaryInstructionRequirements(guidance, refinement, normalized).exercise || wantsSummaryExercise(normalized)) return normalized;
  return { ...normalized, addition: normalized.addition === 'resource' ? 'exercise_and_resource' : 'exercise' };
}

export function wantsSummaryExercise(options) {
  return ['exercise', 'exercise_and_resource'].includes(options?.addition);
}
export function renderSummarySections(sections = {}, documentKind = 'session_summary', lens = 'integrative') {
  const groups = summaryLensSectionGroups(lens, documentKind, documentKind === 'across_session_review' ? ACROSS_SESSION_SECTION_GROUPS : SUMMARY_SECTION_GROUPS);
  return groups.map(group => {
    const paragraphs = group.fields.map(key => typeof sections[key] === 'string' ? sections[key].trim() : '').filter(Boolean);
    return paragraphs.length ? `${group.heading}\n\n${paragraphs.join('\n\n')}` : '';
  }).filter(Boolean).join('\n\n');
}
export function resourceAppendix(resource, verification) {
  if (!resource) return '';
  const url = safeResourceUrl(resource.url);
  if (!verification || verification.url !== url || verification.status !== 'reachable') throw invalid('The selected resource link has not been checked.');
  const title = resource.title.replace(/[\[\]<>\r\n]/g, '').trim();
  const link = url.replace(/[()]/g, char => char === '(' ? '%28' : '%29');
  const purpose = resource.purpose ? `\n\n${resource.purpose}` : '';
  return `\n\nOptional resource\n\n[${title}](${link})\n\nAn optional reference to consider, rather than an agreed between-session task.${purpose}`;
}
// Explicit headings only. Short sentences, names and raw URLs are NOT headings.
export function parseSummaryBlocks(body = '') {
  const blocks = [];
  for (const raw of String(body).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const heading = line.replace(/^#{1,3}\s+/, '').replace(/:$/, '');
    if (SUMMARY_HEADINGS.has(heading) || (/^#{1,3}\s+/.test(line) && !/https?:\/\//i.test(heading))) {
      blocks.push({ type: 'heading', content: heading });
      continue;
    }
    const pieces = [];
    const pattern = /\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g;
    let start = 0;
    for (const match of line.matchAll(pattern)) {
      if (match.index > start) pieces.push({ text: line.slice(start, match.index) });
      try { pieces.push({ text: match[1], href: safeResourceUrl(match[2]) }); }
      catch { pieces.push({ text: match[0] }); }
      start = match.index + match[0].length;
    }
    if (start < line.length) pieces.push({ text: line.slice(start) });
    blocks.push({ type: 'paragraph', content: line, pieces });
  }
  return blocks;
}
export function summaryBodyToRichContent(body) {
  const content = parseSummaryBlocks(body).map(block => block.type === 'heading'
    ? { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: block.content }] }
    : { type: 'paragraph', content: block.pieces.map(piece => ({ type: 'text', text: piece.text,
        ...(piece.href ? { marks: [{ type: 'link', attrs: { href: piece.href, target: '_blank', rel: 'noopener noreferrer' } }] } : {}) })) });
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
}
export function summaryContextKey(value) { return JSON.stringify(value); }
export function candidateMatches(candidate, body, contextKey) {
  return Boolean(candidate && candidate.baseBody === body && candidate.contextKey === contextKey);
}
