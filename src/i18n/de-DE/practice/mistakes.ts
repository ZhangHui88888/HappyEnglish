export default {
  title: 'Fehlerheft',
  tabs: {
    words: 'Wörter',
    sentences: 'Sätze',
  },
  list: {
    search: 'Wörter oder Bedeutungen suchen',
    clearSearch: 'Suche löschen',
    selectAll: 'Alle auswählen',
    selectWord: '„{word}“ auswählen',
    idle: 'Wähle Wörter aus, um sie zu üben oder zu entfernen, oder wähle {min} bis {max} davon für eine KI-Geschichte.',
    selected: '{count} ausgewählt',
    practiceSelected: 'Auswahl üben ({count})',
    remove: 'Entfernen ({count})',
    story: 'KI-Geschichte',
    storyRange: 'Eine KI-Geschichte braucht {min} bis {max} Wörter (ausgewählt: {count}).',
    selectionLimit:
      'Höchstens {max} Wörter lassen sich auf einmal üben oder entfernen (ausgewählt: {count}).',
    showing: '{shown} von {total} angezeigt',
    loadMore: 'Mehr laden',
    yesterday: 'Gestern',
  },
  words: {
    practiceAll: 'Alle Treffer üben ({count})',
    practiceCap: 'Eine Übung umfasst höchstens {max} Wörter; deine jüngsten Fehler kommen zuerst.',
    typing: 'Tipptraining',
    empty: 'Noch keine Fehler. Wörter, die du beim Üben falsch beantwortest, landen hier.',
    browseBooks: 'Vokabelbuch auswählen',
    removeHeader: 'Aus dem Fehlerheft entfernen',
    removeMessage:
      'Die ausgewählten Wörter ({count}) aus dem Fehlerheft entfernen? Der Übungsverlauf bleibt erhalten.',
    removed: 'Aus dem Fehlerheft entfernt: {count}.',
    wrongCount: 'Fehler: {count}',
  },
  filters: {
    toggle: 'Filter',
    toggleActive: 'Filter ({count})',
    clear: 'Filter zurücksetzen',
    mode: 'Zuletzt falsch im Modus',
    anyMode: 'Alle Modi',
    minWrong: 'Mindestanzahl Fehler',
    anyCount: 'Kein Minimum',
    minWrongValue: '{count}-mal oder öfter',
    from: 'Von',
    to: 'Bis',
    bookChapter: 'Vokabelbuch und Kapitel',
  },
  favorites: {
    practiceAll: 'Alle gemerkten Wörter üben',
    empty:
      'Deine Merkliste ist noch leer. Merke dir Wörter beim Üben oder über die Wortkarte im Reader.',
    savedOn: 'Gemerkt am {date}',
    removeHeader: 'Von der Merkliste entfernen',
    removeMessage: 'Die ausgewählten Wörter ({count}) von der Merkliste entfernen?',
    removed: 'Von der Merkliste entfernt: {count}.',
  },
  mastery: {
    intro:
      'Langfristig sind Wörter, die du als bekannt markiert oder über lange Wiederholungsabstände behalten hast. Kurzfristig sind Wörter, die du mindestens zweimal hintereinander richtig geschrieben hast.',
    vocabTest: 'Wortschatztest machen',
    emptyMastered:
      'Noch keine langfristig gelernten Wörter. Markiere Wörter als bekannt oder wiederhole sie, bis sie sitzen.',
    emptyFamiliar:
      'Noch keine kurzfristig gelernten Wörter. Schreibe ein Wort zweimal hintereinander richtig, dann erscheint es hier.',
    masteredOn: 'Bekannt seit {date}',
    streak: '{count}-mal in Folge richtig',
    unmark: 'Markierung „bekannt“ aufheben',
    unmarkLabel: 'Markierung „bekannt“ für „{word}“ aufheben',
    unmarkMessage:
      '„{word}“ verlässt die Liste der langfristig gelernten Wörter und kann beim Üben wieder vorkommen.',
    unmarked: '„{word}“ ist nicht mehr als bekannt markiert.',
  },
};
