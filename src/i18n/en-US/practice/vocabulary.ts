export default {
  title: 'Reading word list',
  card: {
    loading: 'Reading the local dictionary…',
    notFound: 'This word is not in the local dictionary, so no definition is guessed.',
    ielts: 'IELTS',
    uk: 'UK',
    us: 'US',
    playUk: 'Play the British pronunciation of {word}',
    playUs: 'Play the American pronunciation of {word}',
    sourceText: 'Matching source text',
    audioMissing: 'Pronunciation audio has not been generated yet',
    audioPreparing: 'Some pronunciation audio is still being prepared',
    audioFailed: 'Some pronunciation audio could not be generated',
    markKnownHint: 'Marking as known applies to this word in every word book',
    knownHint: 'Applied to every word book; no longer highlighted while reading',
    pendingHint:
      'Not synced with the local server yet; until then the change only applies in this browser.',
    storageError:
      'Browser storage is unavailable, so this change could not be saved in this browser.',
  },
  page: {
    heading: 'My vocabulary',
    intro: 'Turn every word you meet while reading into vocabulary you keep.',
    totalLabel: 'Words in the list',
    overview: {
      label: 'Learning progress',
      learning: 'To learn',
      mastered: 'Known',
      progress: 'Known so far',
      progressLabel: 'Share of known words',
      progressHint: 'Every word you know makes reading a little easier.',
    },
    lists: {
      title: 'Word lists to highlight',
      hint: 'Choose the word lists highlighted while you read; words you know are skipped.',
      toggle: 'Highlight {list} while reading',
    },
    groups: {
      label: 'Learning status',
      learning: 'To learn ({count})',
      mastered: 'Known ({count})',
    },
    search: {
      label: 'Search the word list',
      placeholder: 'Search words or Chinese meanings',
    },
    empty: {
      learning: 'No words left to learn in this list.',
      mastered: 'No known words yet. Mark words as known in “To learn”.',
    },
    clearSearch: 'Clear search',
    relearn: 'Learn again',
    entryAction: '{action}: {word}',
    pagination: {
      label: 'Pages of the word list',
      previous: 'Previous page',
      next: 'Next page',
      status: '{page} / {pages} · {words}',
    },
    footnote: 'Mastery applies to every word list and book and is saved on your local server.',
  },
};
