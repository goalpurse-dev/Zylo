export const narratorVoice = 'Uh6UEmMIUnnL0GOOUghh';

// Each line has one audio slot and timed caption chunks, in seconds from line start.
export const speech = [
  { start: 0.06, length: 1.77, chunks: [[0, 'You saw him'], [0.75, 'kill someone.']] },
  { start: 2.24, length: 3.2, chunks: [[0, 'Under the'], [0.55, 'courtyard light.'], [1.50, 'Then he'], [2.05, 'looked up.']] },
  { start: 6.33, length: 3.78, chunks: [[0, 'Leave the light on.'], [1.12, 'He saw you.'], [2.05, 'Don’t show him'], [2.98, 'which flat.']] },
  { start: 11.12, length: 3.65, chunks: [[0, 'He crossed'], [0.75, 'the courtyard.'], [1.84, 'Straight to'], [2.56, 'your building.']] },
  { start: 16.20, length: 4.22, chunks: [[0, 'The lobby door'], [0.99, 'was still closing.'], [2.42, 'He slipped inside.']] },
  { start: 21.08, length: 3.35, chunks: [[0, 'You check'], [0.58, 'your front door.'], [1.59, 'The deadbolt'], [2.46, 'is locked.']] },
  { start: 24.86, length: 1.85, chunks: [[0, 'You call'], [0.61, 'the night guard.']] },
  { start: 26.83, length: 2.74, speaker: 'GUARD', audio: 'guard-phone', chunks: [[0, 'I’m outside.'], [1.35, 'Thirty seconds.']] },
  { start: 30.15, length: 3.95, chunks: [[0, 'You pull up'], [0.82, 'the stair camera.'], [1.92, 'He’s coming up.']] },
  { start: 34.90, length: 2.70, chunks: [[0, 'He stops'], [0.75, 'on your floor.']] },
  { start: 38.12, length: 4.31, chunks: [[0, 'You check'], [0.79, 'the peephole.'], [1.88, 'He’s already'], [2.79, 'looking into it.']] },
  { start: 45.26, length: 1.58, speaker: 'AT YOUR DOOR', audio: 'killer-open-up', chunks: [[0, 'Open up.']] },
  { start: 46.98, length: 1.07, chunks: [[0, 'Don’t answer.']] },
  { start: 48.06, length: 4.58, chunks: [[0, 'Your phone lights up.'], [1.65, 'The guard is'], [2.56, 'still outside.']] },
  { start: 53.10, length: 2.65, chunks: [[0, 'The hallway light'], [1.15, 'goes out.']] },
  { start: 57.48, length: 2.13, speaker: 'AT YOUR DOOR', audio: 'killer-i-saw-you', chunks: [[0, 'I saw you.']] },
];

export function speechText({ chunks }) {
  return chunks.map(([, text]) => text).join(' ').replaceAll('’', "'");
}
