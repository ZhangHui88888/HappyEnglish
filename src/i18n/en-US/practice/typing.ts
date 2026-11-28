export default {
  title: 'Typing practice',
  view: {
    subtitle:
      'Type words and passages from your own study material to build speed without losing accuracy.',
    sourceTitle: 'What to type',
    modeTitle: 'Mode',
    historyTitle: 'Recent runs',
    historyEmpty: 'No typing runs yet. Finished runs appear here.',
    historyBest: 'Best speed: {count} WPM',
    customLabel: 'Your words',
    customPlaceholder:
      'One word or phrase per line. A meaning after a tab or in Chinese is left out.',
    customCount: '{count} entry | {count} entries',
    customKept: 'Kept in this browser tab until you close it.',
  },
  sources: {
    errors: 'Mistake words',
    chapter: 'Word book chapter',
    custom: 'Custom words',
    material: 'Listening material',
  },
  sourceHints: {
    errors: 'Up to {count} random words from your mistake book.',
    chapter: 'The words of one chapter, in book order.',
    custom: 'Words, phrases or a short passage you enter yourself.',
    material: 'The sentences of one of your listening materials.',
  },
  modes: {
    normal: 'Normal',
    game: 'Word rain',
  },
  modeHints: {
    normal: 'Type the whole text with live speed, accuracy and an on-screen keyboard.',
    game: 'An arcade game: clear the falling words before they reach the ground.',
  },
  stats: {
    wpm: 'WPM',
    errors: 'Errors',
    characters: 'Characters',
    score: 'Score',
    level: 'Level',
    lives: 'Lives',
    combo: 'Combo',
  },
  session: {
    ieltsGoal: 'IELTS computer-delivered writing: aim for {count} WPM or more',
    startHint: 'Start typing whenever you are ready. The clock starts with your first key.',
    imeHint:
      'An input method is composing text. Switch to English input to keep typing; the clock is paused.',
    focusHint: 'Click or tap here to keep typing.',
    paused: 'Paused',
    pausedHint: 'Press Esc or choose Resume to continue.',
    resume: 'Resume',
    finish: 'Finish',
    shortened: 'This text is long, so this run uses its first {count} characters.',
    invalidLink: 'This typing link is incomplete. Go back and choose what to type.',
    emptyErrors:
      'Your mistake book has no words yet. Words you get wrong in word practice are collected there.',
    emptyCustom: 'There are no custom words to type. Go back and enter some first.',
    emptyText: 'This source has nothing that can be typed on an English keyboard.',
    textLabel: 'Text to type',
    inputLabel: 'Typing input',
  },
  game: {
    rules:
      'Type the letters of a falling word to clear it. Each word that reaches the ground costs one of your {lives} lives. Every {words} cleared words the rain gets faster, and clearing words without mistakes raises your score multiplier.',
    field: 'Falling words',
    levelValue: 'Level {level}',
    multiplier: '×{count}',
    livesValue: '{count} life left | {count} lives left',
  },
  result: {
    titleNormal: 'Run complete',
    titleGame: 'Game over',
    titleStopped: 'Game ended early',
    goalReached: 'You reached the IELTS goal of {count} WPM.',
    goalMissing: '{missing} WPM to go to the IELTS goal of {count} WPM.',
    saving: 'Saving the result…',
    saved: 'Result saved to your history.',
    notSaved: 'Nothing was typed, so this run was not saved.',
    again: 'Again',
  },
  history: {
    wpm: '{count} WPM',
    score: '{count} point | {count} points',
    noValue: '—',
  },
};
