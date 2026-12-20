import {
  sampleStructuredTranscript,
  canonicalSampleTranscript,
} from '../../api/_lib/sample-practice.js'

// Entirely fictional. The final encounter is the original onboarding example.
const history = [
  [
    'The invitation',
    'Daniel described leaving a team lunch before anyone sat down. He wanted to understand the feeling of being in the way. We agreed to notice the moment he starts looking for an exit.',
    [
      'I took my sandwich back to my desk. There were chairs, but I felt in the way.',
      'Could you try sitting down for five minutes next time?',
      'I suppose. I was hoping to understand why even walking over feels so awful.',
      'What happens just before you turn away?',
      'My face gets hot and I look for a reason to leave.',
      'Would it help to notice that moment together before deciding what to do?',
      'Yes. That feels possible.',
    ],
  ],
  [
    'Getting it right',
    'An invitation to a leaving drink brought up a fear of being tolerated. Daniel noticed he was also trying to get therapy right. We agreed to revisit the pressure he feels here.',
    [
      'I said I had a train to catch. No one asked me to stay.',
      'What did their silence mean to you?',
      'That they were relieved. I know I should have stayed longer.',
      'Shall we make a list of easier situations to start with?',
      'I am already trying to give you the right answer. It is like being back at work.',
      'I moved on to a list. What was that like for you just then?',
      'Like I had failed the first task. I would like to talk about that next week.',
    ],
  ],
  [
    'Slowing down',
    'Daniel revisited feeling assessed. The therapist acknowledged moving ahead. They stayed with the silence and Daniel distinguished wanting company from feeling obliged to perform.',
    [
      'I nearly cancelled. I thought you would ask how many times I stayed.',
      'Last week I went straight to a list. I wonder if I got ahead of you.',
      'Yes. Even now I am waiting for the next question.',
      'We can take our time.',
      'I was about to fill that silence. I do that at lunch too.',
      'What do you notice as you let the silence be here?',
      'I actually want to be with people. I just do not want to have to entertain them.',
    ],
  ],
  [
    'Making room for choice',
    'Daniel stayed briefly in the kitchen with a colleague and identified having a choice as important. He declined a target and asked to consider a small experiment next time.',
    [
      'I stayed in the kitchen while the kettle boiled. We hardly spoke.',
      'What made it possible to stay this time?',
      'I could leave whenever I liked. I was not timing myself.',
      'What was it like to be quiet with someone there?',
      'Easier than I thought. I do not want every lunch to become a test though.',
      'How would you like us to use this next week?',
      'Maybe think of one small thing I could try. I want to choose it myself.',
    ],
  ],
  [
    'Choosing an experiment',
    'Daniel linked predictions of rejection to leaving early. The therapist asked what would be manageable. Daniel proposed coffee with a colleague for twenty minutes. Review the experience together.',
    [
      'I usually decide they are not interested before anything has really happened.',
      'What do you tend to do once that prediction shows up?',
      'I make an excuse and leave, or I do not go in the first place.',
      'So the prediction never gets much of a test.',
      'No. I suppose I only collect evidence that I escaped it.',
      'What would be small enough to test without making this an ordeal?',
      'A coffee with someone from work. Twenty minutes, maybe.',
    ],
  ],
]
export const daniel = history.map(([title, notes, lines], i) => {
  const structured = sampleStructuredTranscript({
    client: 'Daniel Reed — Sample',
    turns: lines.map((text, j) => ({
      speaker: j % 2 ? 'therapist' : 'client',
      text,
    })),
  })
  return {
    number: i + 1,
    title,
    notes: 'Fictional session. ' + notes,
    structured,
    text: canonicalSampleTranscript(structured),
  }
})
