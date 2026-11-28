export default {
  title: 'Vocabulary size test',
  kinds: {
    listening: 'Listening vocabulary',
    reading: 'Reading vocabulary',
  },
  kindHints: {
    listening: 'You hear each word and choose its meaning.',
    reading: 'You see each word and choose its meaning.',
  },
  overview: {
    latest: 'Latest estimate',
    testedOn: 'Tested on {date}',
    notTested: 'Not tested yet',
    start: 'Start test',
    resume: 'Resume',
    unfinished: 'Unfinished test from {date}',
    answered: '{count} of {total} answered',
    restartHeader: 'Start the test over?',
    restartMessage:
      '{count} of {total} questions are answered. Starting over clears these answers and begins again at question 1 with the same words.',
  },
  explainer: {
    title: 'How the estimate works',
    sample:
      'The test covers the {words} most frequent English words in {bands} bands of {size} words each. From every band, {perBand} words are picked at random: {questions} questions in all.',
    score:
      'In each band, the share of words you know is multiplied by {size}. The sum, rounded to the nearest hundred, is your estimated vocabulary size.',
    kinds:
      'The listening test measures the words you recognize by ear, the reading test the words you recognize in writing.',
    honest: 'Choose “I don’t know” instead of guessing: lucky guesses make the estimate too high.',
  },
  history: {
    title: 'Finished tests',
    empty: 'No finished tests yet. Your results will appear here.',
    score: '{correct} / {total} correct',
  },
  session: {
    question: 'Question {n} of {total}',
    readPrompt: 'What does this word mean?',
    listenPrompt: 'Listen to the word. What does it mean?',
    dontKnow: 'I don’t know',
    ttsHint: 'You can take the reading vocabulary test instead: it needs no audio.',
    allAnswered: 'All questions are answered. Submit the test to see your result.',
    submit: 'Submit test',
    newTest: 'Start a new test',
  },
  result: {
    estimate: 'Estimated vocabulary size',
    score: '{correct} of {total} words known',
    chartTitle: 'Known words per frequency band',
    band: 'Words {from}–{to}: {correct} of {asked} known',
    axis: 'Frequency rank: the most common words are on the left.',
    missedTitle: 'Words you did not know',
    noMissed: 'You knew every word in this test.',
    missedLater:
      'The list of words you did not know stays on the device where you took the test until you save or discard it.',
    saveAll: 'Save all to Saved words',
    saving: 'Saving… {done} / {total}',
    allSaved: 'All {count} words are in your saved words.',
    partlySaved: '{saved} of {total} words saved.',
    back: 'Back to vocabulary tests',
    dismiss: 'Discard list',
    playWord: 'Play “{word}”',
  },
};
