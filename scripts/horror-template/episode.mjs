export const narratorVoice = 'Uh6UEmMIUnnL0GOOUghh';

// Each line has one audio slot and timed caption chunks. Positions are seconds from line start.
export const speech = [
  { start: 0.14, length: 2.85, chunks: [[0, 'You saw'], [0.79, 'him drag'], [1.64, 'someone into the dark.']] },
  { start: 3.16, length: 2.33, chunks: [[0, 'Then he looked'], [0.91, 'straight at'], [1.47, 'your window.']] },
  { start: 5.82, length: 1.33, chunks: [[0, 'Now someone’s'], [0.73, 'knocking.']] },
  { start: 8.05, length: 1.63, chunks: [[0, 'He’s still outside.']] },
  { start: 10.08, length: 2.42, chunks: [[0, 'That knock came'], [1.1, 'from your bedroom.']] },
  { start: 12.63, length: 0.99, speaker: 'BEDROOM', chunks: [[0, 'Open up.']] },
  { start: 13.66, length: 0.88, chunks: [[0, 'The handle turns.']] },
  { start: 15.0, length: 1.25, chunks: [[0, 'From the other side.']] },
  { start: 17.36, length: 2.44, chunks: [[0, 'You step back.'], [1.48, 'The door stops.']] },
  { start: 20.25, length: 3.3, chunks: [[0, 'You back into'], [0.82, 'the kitchen.'], [1.74, 'Someone is standing'], [2.67, 'in the gap.']] },
  { start: 24.05, length: 2.44, chunks: [[0, 'You call'], [0.58, 'the building’s'], [1.48, 'night guard.']] },
  { start: 26.65, length: 2.74, speaker: 'GUARD', chunks: [[0, 'I’m in the lift.'], [1.62, 'Thirty seconds.']] },
  { start: 30.15, length: 3.74, chunks: [[0, 'You can see'], [0.71, 'the front door'], [1.66, 'from here.'], [2.37, 'The bolt is'], [3.18, 'still locked.']] },
  { start: 35.1, length: 2.6, chunks: [[0, 'Then the bedroom'], [1.12, 'goes completely quiet.']] },
  { start: 39.05, length: 3.8, chunks: [[0, 'A text from'], [0.72, 'the guard.'], [1.51, 'Third floor.'], [2.53, 'You’re on the sixth.']] },
  { start: 44.15, length: 3.3, chunks: [[0, 'The person in'], [0.94, 'your bedroom'], [1.87, 'hasn’t moved.']] },
  { start: 48.48, length: 1.74, chunks: [[0, 'Then the front'], [0.8, 'door buzzer goes.']] },
  { start: 50.58, length: 2.32, speaker: 'FRONT DOOR', chunks: [[0, 'Open up.'], [1.18, 'It’s security.']] },
  { start: 53.82, length: 2.2, chunks: [[0, 'Your phone lights up.'], [1.15, 'It’s the guard.']] },
  { start: 56.75, length: 2.22, chunks: [[0, 'He’s still'], [0.85, 'in the lift.']] },
];

export function speechText({ chunks }) {
  return chunks.map(([, text]) => text).join(' ').replaceAll('’', "'");
}
