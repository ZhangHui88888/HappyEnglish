export default {
  title: 'Intensive listening',
  library: {
    title: 'Listening materials',
    subtitle:
      'Listen sentence by sentence: mark how much you understood, write the sentences down, or play the whole text.',
  },
  actions: {
    fromChapter: 'From a novel chapter',
    customText: 'Custom text',
    rename: 'Rename “{title}”',
    delete: 'Delete “{title}”',
    reviewWeak: 'Practice fuzzy and lost ({count})',
    dismiss: 'Dismiss message',
  },
  modes: {
    marking: 'Marking',
    dictation: 'Sentence dictation',
    playback: 'Audio playback',
  },
  sources: {
    chapter: 'Novel chapter',
    custom: 'Custom text',
    story: 'AI story',
  },
  card: {
    lastStudied: 'Last studied {date}',
    notStudied: 'Not studied yet',
    unrated: 'Not rated',
    dictation: 'Dictated {dictated} of {total} · average accuracy {accuracy}',
    noDictation: 'No sentence dictated yet',
    openMode: '{mode}: {title}',
  },
  empty: {
    title: 'No listening materials yet',
    text: 'Add your first material in one of two ways.',
    chapter:
      'Import a chapter of one of your novels that has English text. The original text stays available beside each sentence.',
    custom:
      'Paste any English text, such as a news article or a script, and practice it sentence by sentence.',
  },
  chapterDialog: {
    title: 'Import a novel chapter',
    hint: 'Only chapters with English text are listed. Translate a chapter in the reader to make it appear here.',
    chapterCount: '{count} chapter with English text | {count} chapters with English text',
    noBooks:
      'None of your novels has a chapter with English text yet. Translate a chapter in the reader first.',
    allBooks: 'All novels',
    paragraphCount: '{count} paragraph with English text | {count} paragraphs with English text',
    imported: 'Imported',
    import: 'Import',
    importAgain: 'Import again',
    importLabel: 'Import: {title}',
    importAgainLabel: 'Import again: {title}',
    noChapters: 'This novel has no chapter with English text.',
  },
  customDialog: {
    title: 'Add custom text',
    titlePlaceholder: 'For example: News of November 28',
    textLabel: 'English text',
    textPlaceholder: 'Paste English text here. A blank line starts a new paragraph.',
    counter: '{count} / {max}',
    create: 'Add material',
    textRequired: 'Paste some English text.',
    textTooLong:
      'The text has more than {max} characters. Shorten it or split it into two materials.',
    textNotEnglish: 'The text contains no English letters. Paste English text.',
  },
  renameDialog: {
    title: 'Rename material',
  },
  titleField: {
    required: 'Enter a title.',
    tooLong: 'The title can have at most {max} characters.',
  },
  deleteDialog: {
    header: 'Delete material',
    message:
      'Delete “{title}”? Its sentences, ratings and dictation results are deleted too. This cannot be undone.',
  },
  import: {
    importing: 'Importing “{title}”…',
    importingFromReader: 'Importing the chapter you were reading…',
    confirming:
      'The chapter text changed after it was imported. Choose in the dialog whether to import it again.',
    created: '“{title}” is ready: {count} sentence. | “{title}” is ready: {count} sentences.',
    reused: '“{title}” was imported before. Your progress is kept.',
    replaced: '“{title}” now uses the current chapter text. Its listening progress starts over.',
    declined:
      'The chapter was not imported again. The material keeps the old text and your progress.',
    notTranslated:
      'Intensive listening needs the English text of a chapter. Translate this chapter in the reader, then open intensive listening from the reader toolbar again.',
    changedHeader: 'The chapter text changed',
    changedMessage:
      'This chapter changed after it was imported. Importing it again replaces the sentences and resets the listening progress of this material.',
    replace: 'Import again and reset',
  },
  reader: {
    button: 'Intensive listening: practice this chapter',
  },
  mistakes: {
    title: 'Sentence mistakes',
    subtitle:
      'Sentences whose last dictation had mistakes. A perfect dictation removes a sentence from this list.',
    practiceAll: 'Practice these',
    removeSelected: 'Remove selected ({count})',
    selectAll: 'Select all on this page',
    selectSentence: 'Select sentence {ordinal} of “{material}”',
    lastInput: 'You typed: {input}',
    emptyInput: 'Nothing was typed',
    lastAccuracy: 'Accuracy {value}',
    empty: 'No sentence mistakes. Sentences you dictate with mistakes appear here.',
    removeHeader: 'Remove from the mistake book',
    removeMessage:
      'Remove {count} sentences from the mistake book? A sentence comes back if you dictate it with mistakes again.',
    removed:
      'Removed {count} sentence from the mistake book. | Removed {count} sentences from the mistake book.',
  },
  picker: {
    label: 'Listening material',
    placeholder: 'Choose a listening material',
    filter: 'Filter materials',
    empty: 'No listening materials yet. Add one under Intensive listening.',
  },
};
