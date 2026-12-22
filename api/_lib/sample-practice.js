export const SAMPLE_TRANSCRIPT_SOURCE = 'sample_zoom_my_notes';

export function isSampleClientReference(reference) {
  return typeof reference === 'string' && /^SAMPLE-\d{3}$/.test(reference);
}

export function isSampleTranscriptRow(transcript) {
  return Boolean(
    transcript &&
    transcript.source === SAMPLE_TRANSCRIPT_SOURCE &&
    typeof transcript.zoom_note_id === 'string' &&
    transcript.zoom_note_id.startsWith('SAMPLE-NOTE-')
  );
}

export function sampleCaptureDraftForTranscript(transcript, { sampleVerified = false } = {}) {
  const noteId = String(transcript?.zoom_note_id || '');
  if (!sampleVerified || !isSampleTranscriptRow(transcript)) return null;

  if (noteId.startsWith('SAMPLE-NOTE-DANIEL')) {
    return {
      presentingConcerns: 'Daniel described anxiety and self-consciousness before social situations, with a tendency to predict rejection and leave interactions early when discomfort rises.',
      sessionThemes: 'The conversation focused on noticing predictions before social contact, distinguishing anxiety from evidence, and choosing a manageable next step rather than avoiding the situation entirely.',
      interventionsUsed: 'The therapist used collaborative questioning, normalisation and a graded behavioural-experiment frame to help Daniel identify one achievable social step.',
      clientResponse: 'Daniel recognised that leaving early reduces anxiety in the moment but prevents him learning whether the feared outcome would actually occur. He identified a brief coffee with a colleague as a realistic next experiment.',
      riskSafeguarding: '',
      progressGoals: 'Continue building confidence through small, observable social experiments and compare predictions with what actually happens.',
      planNextSession: 'Review the coffee experiment, what Daniel predicted beforehand, what happened, and what he noticed about the urge to leave.'
    };
  }

  if (noteId.includes('ALEX')) {
    return {
      presentingConcerns: 'Alex described work-related anxiety spilling into evenings, with rumination, repeated message checking and disrupted sleep.',
      sessionThemes: 'The session explored the link between perfectionistic standards, checking behaviour and difficulty disengaging from work.',
      interventionsUsed: 'The therapist used collaborative formulation, behavioural observation and a small experiment around stopping work-message checking at an agreed time.',
      clientResponse: 'Alex reported that evenings were calmer when the stopping time was maintained and was willing to test a more flexible standard on a low-stakes task.',
      riskSafeguarding: '',
      progressGoals: 'Reduce evening checking, protect sleep and practise tolerating good-enough completion on lower-stakes work.',
      planNextSession: 'Review what happened on evenings without checking and whether flexible standards changed anxiety or task completion.'
    };
  }

  return {
    presentingConcerns: 'This is synthetic sample material created to demonstrate Helios Session Capture.',
    sessionThemes: 'The sample conversation demonstrates how transcript-grounded material can be organised for therapist review.',
    interventionsUsed: 'Collaborative exploration and clarification are represented in this synthetic example.',
    clientResponse: 'The fictional client engaged with the discussion and identified a next step.',
    riskSafeguarding: '',
    progressGoals: 'Continue the agreed sample next step and review what changes.',
    planNextSession: 'Review the agreed sample action and any new observations.'
  };
}

function alexSections(lens, count) {
  const longitudinal = count > 1;
  const perspective = {
    clinical: 'The documented presentation is work-related worry with repeated checking and difficulty disengaging. The sample supports a provisional maintaining-factor formulation; wider developmental, diagnostic and risk assessment information is not established by this material.',
    general: 'Across the available sessions, the useful thread is the relationship between work pressure, checking and Alex’s ability to disengage in the evening.',
    integrative: 'An integrative reading keeps both the practical checking cycle and the emotional meaning of high standards in view, without reducing the work to one model.',
    gentle_cbt: 'From a CBT perspective, the evidence supports a maintenance loop in which work-related worry prompts checking, checking briefly reduces uncertainty, and repeated checking makes it harder to disengage.',
    internal_family_systems: 'Different parts of Alex appear to be pulling in different directions around responsibility and stopping work: one stays alert to what still needs doing, while another recognises the need to disengage. The useful question is not which part is wrong, but what each is trying to make possible and whether Alex can notice both with a little more space and choice. This does not establish fixed parts, origins or a hidden cause.',
    transactional_analysis: 'From a Transactional Analysis perspective, the material suggests moments where demanding internal standards compete with a more flexible Adult assessment of what is actually required.'
  }[lens] || '';
  return {
    opening: 'Recent work has centred on work-related anxiety, evening rumination and protecting sleep while maintaining realistic standards.',
    whatWeWorkedOn: 'Alex reviewed late-night message checking, the pressure to complete work perfectly, and practical ways of creating a clearer stopping point at the end of the working day.',
    patternsOverTime: longitudinal ? 'Across more than one session, work pressure has repeatedly been followed by checking and difficulty switching off in the evening. The material also shows that the pattern is less pronounced when Alex uses a deliberate wind-down routine and a clear stopping time.' : '',
    changesAndExceptions: longitudinal ? 'Alex has reported fewer late-night checks and somewhat easier sleep on evenings when the wind-down routine is used. A more flexible standard on lower-stakes work has also been introduced as an experiment rather than assumed to be a permanent change.' : 'The current session records a willingness to test a clearer stopping point and a more flexible standard on one lower-stakes task.',
    strengthsAndResources: 'Alex is able to observe the checking cycle, test small behavioural changes and compare what happens rather than relying only on anxious predictions.',
    perspectiveReflection: perspective,
    betweenSession: 'Continue the evening stopping-time experiment, use the wind-down routine, and notice what happens when one lower-stakes task is completed to a good-enough standard.',
    closing: 'The next useful question is whether reduced checking and more flexible standards continue to make disengaging from work easier.'
  };
}

function priyaSections(lens, count) {
  return {
    opening: 'The available sample material focuses on bereavement, adjustment and staying connected with supportive relationships.',
    whatWeWorkedOn: 'Priya explored the pressure to appear recovered, the uneven quality of grief, and one manageable reconnection with a trusted friend.',
    patternsOverTime: count > 1 ? 'Across the available material, grief is described as variable rather than linear, with difficult periods becoming more noticeable around reminders and milestones.' : '',
    changesAndExceptions: 'The material identifies supportive connection as something Priya can approach gently rather than as evidence that grief should already have resolved.',
    strengthsAndResources: 'Priya can name changes in emotional intensity and identify trusted people who feel safe enough for gradual reconnection.',
    perspectiveReflection: lens === 'clinical' ? 'The documented context is bereavement with variable distress and supportive relationships. The sample does not establish a diagnosis or a comprehensive risk assessment; these remain assessment limits.' : lens === 'general' ? 'The sample summary keeps grief variability and social support in view without treating either as a diagnosis or a fixed trajectory.' : 'The selected perspective is applied only to the synthetic evidence and does not add a diagnosis or causal explanation.',
    betweenSession: 'Make one gentle reconnection with a trusted friend and notice what feels supportive or too much.',
    closing: 'Continue making room for grief to vary while tracking which forms of connection feel supportive.'
  };
}

function danielSections(lens, count) {
  return {
    opening: 'The sample material focuses on confidence in social situations and the pull to avoid or leave when anxiety rises.',
    whatWeWorkedOn: 'Daniel identified anxious predictions before social contact and planned a small behavioural experiment that would be manageable enough to complete.',
    patternsOverTime: count > 1 ? 'Across the available sample material, anticipatory anxiety and early withdrawal recur together.' : '',
    changesAndExceptions: 'Daniel is beginning to compare feared outcomes with what actually happens rather than treating the prediction as certainty.',
    strengthsAndResources: 'Daniel can identify manageable steps and is willing to test predictions in real situations.',
    perspectiveReflection: lens === 'gentle_cbt' ? 'The CBT frame highlights prediction, avoidance and new learning through graded behavioural experiments.' : 'The selected perspective is kept tentative and grounded in the synthetic sample material.',
    betweenSession: 'Complete the agreed social experiment and record the prediction, what happened and the urge to leave.',
    closing: 'Review what the experiment taught Daniel about anxiety, prediction and staying in the interaction.'
  };
}

export function buildSampleClientSummary({ clientCopy=false, reference, lens = 'general', selectedCaptures = [], sampleVerified = false } = {}) {
  if (!sampleVerified || !isSampleClientReference(reference) || !selectedCaptures.length) return null;
  const count = selectedCaptures.length;
  const sections = clientCopy && reference==='SAMPLE-003' ? {
    opening:'We talked about what happens when you start to feel self-conscious in company.',
    whatWeWorkedOn:'You noticed how quickly “they might reject me” can start to feel like a certainty. Leaving early brings relief, but it can also leave you wondering what would have happened if you had stayed.',
    patternsOverTime:count>1?'Across our conversations, you’ve noticed the urge to leave can begin even before you meet someone.':'',
    changesAndExceptions:'You’re starting to notice the difference between what you expect and what actually happens.',
    strengthsAndResources:'',
    perspectiveReflection:'',
    betweenSession:'If you try the short coffee you planned, you could jot down what you expected beforehand and what you noticed while you were there.',
    closing:'We can come back to whatever stood out for you, including anything that felt difficult.'
  } : reference === 'SAMPLE-001'
    ? alexSections(lens, count)
    : reference === 'SAMPLE-002'
      ? priyaSections(lens, count)
      : danielSections(lens, count);

  const sourceIds = selectedCaptures.map(c => `session:${c.sessionId || c.session_id}`).filter(Boolean);
  const claims = [];
  if (sections.whatWeWorkedOn && sourceIds[0]) {
    claims.push({ section: 'whatWeWorkedOn', text: sections.whatWeWorkedOn, sourceIds: [sourceIds[0]], evidenceStrength: 'current_observation' });
  }
  if (sections.patternsOverTime && sourceIds.length >= 2) {
    claims.push({ section: 'patternsOverTime', text: sections.patternsOverTime, sourceIds: sourceIds.slice(0, Math.min(3, sourceIds.length)), evidenceStrength: 'recurring' });
  }
  if (sections.changesAndExceptions && sourceIds[0]) {
    claims.push({ section: 'changesAndExceptions', text: sections.changesAndExceptions, sourceIds: sourceIds.slice(0, Math.min(2, sourceIds.length)), evidenceStrength: sourceIds.length >= 2 ? 'explicit_change' : 'current_observation' });
  }
  if (sections.strengthsAndResources && sourceIds[0]) {
    claims.push({ section: 'strengthsAndResources', text: sections.strengthsAndResources, sourceIds: [sourceIds[0]], evidenceStrength: 'current_observation' });
  }
  return { sections, claims };
}

export function sampleStructuredTranscript({ therapist = 'Therapist', client = 'Client', turns = [] } = {}) {
  const speakers = [
    { speaker_id: '1', display_name: therapist },
    { speaker_id: '2', display_name: client }
  ];
  const items = turns.map((turn, index) => ({
    speaker_id: turn.speaker === 'therapist' ? '1' : '2',
    start_time: `00:${String(Math.floor(index / 6)).padStart(2, '0')}:${String((index * 10) % 60).padStart(2, '0')}.000`,
    text: turn.text
  }));
  return { speakers, items };
}

export function canonicalSampleTranscript(structured) {
  const names = new Map((structured?.speakers || []).map(s => [String(s.speaker_id), s.display_name]));
  return (structured?.items || []).map(item => `[${item.start_time}] ${names.get(String(item.speaker_id)) || 'Unknown'}: ${item.text}`).join('\n');
}


export function buildSampleAskHeliosClinical({ reference, query = '', lens = 'integrative', context, sampleVerified = false } = {}) {
  if (!sampleVerified || !isSampleClientReference(reference) || !context?.sourceCount) return null;
  const question = String(query || '').trim();
  const questionLower = question.toLowerCase();
  const asksUnresolved = /important|understand|missing|haven't|have not|unresolved|next|explore/.test(questionLower);

  if (reference === 'SAMPLE-001') {
    return {
      directAnswer: 'The strongest unresolved edge is what helps Alex create choice between the urge to check work messages and the act of checking. The selected sessions show the cycle clearly and also contain an exception: Alex noticed the urge, paused, and the anxiety reduced without reopening messages.',
      evidenceBasis: 'Across the selected synthetic sessions, work-related anxiety repeatedly spills into evening checking. Later material records fewer checks with a stopping time, and the most recent session records a ten-minute pause after a difficult team exchange.',
      uncertaintyOrAlternative: 'The material does not establish why the anxiety developed or whether it generalises beyond work. Workload, organisational culture, sleep disruption or temporary responsibility could also contribute.',
      usefulNextStep: lens === 'gentle_cbt'
        ? 'A CBT lens would examine what Alex predicted would happen if he did not check, then compare that prediction with the observed outcome during the successful pause.'
        : 'Explore the successful pause in detail: what Alex noticed, what he feared would happen if he did not check, and what made waiting possible on that occasion.',
      questionsForConsideration: [
        'What did Alex expect would happen if he did not check?',
        'What was different immediately before the successful pause?',
        'What would show that this is increasing choice rather than simply suppressing checking?'
      ]
    };
  }

  if (reference === 'SAMPLE-002') {
    return {
      directAnswer: asksUnresolved
        ? 'The most important unresolved question may be what Daniel believes rejection would mean about him, rather than whether social situations make him anxious. The work already identifies the sequence—prediction of rejection, early withdrawal, immediate relief, and loss of an opportunity for new learning—but it has not yet clarified the personal meaning carried by the prediction.'
        : 'The clearest working pattern is that Daniel predicts rejection before there is enough evidence, then avoids or leaves early. That reduces anxiety in the moment but also prevents the prediction from being tested.',
      evidenceBasis: 'Daniel says he often decides other people are not interested before anything has really happened. He then makes an excuse, leaves, or does not attend. In the session he recognised that this means he mainly collects evidence that he escaped the situation. The agreed twenty-minute coffee is designed to let the prediction encounter actual evidence.',
      uncertaintyOrAlternative: 'The selected material supports the avoidance-and-learning cycle, but it does not establish what Daniel fears rejection signifies. Embarrassment, criticism, inadequacy, being unwanted, or a more situational concern could fit; the record does not yet distinguish between them.',
      usefulNextStep: 'Stay close to the meaning of the feared outcome rather than assuming a deeper formulation. A useful exploration would be: “If you stayed, and the interaction went badly, what would that seem to say about you?”',
      questionsForConsideration: [
        'What does Daniel imagine another person would notice or conclude about him?',
        'What is the feared consequence of staying after he begins to feel self-conscious?',
        'What evidence from the coffee experiment would genuinely surprise Daniel?'
      ]
    };
  }

  // Verified sample clients should never fall back to generic demonstration
  // boilerplate. If a new sample lacks a curated reasoning fixture, return null
  // so the normal evidence-grounded clinical reasoning path handles it.
  return null;
}

