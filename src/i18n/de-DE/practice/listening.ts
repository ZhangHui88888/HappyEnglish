export default {
  title: 'Intensives Hören',
  library: {
    title: 'Hörmaterialien',
    subtitle:
      'Hör Satz für Satz: Markiere, wie viel du verstanden hast, schreib die Sätze mit oder spiel den ganzen Text ab.',
  },
  actions: {
    fromChapter: 'Aus einem Romankapitel',
    customText: 'Eigener Text',
    rename: '„{title}“ umbenennen',
    delete: '„{title}“ löschen',
    reviewWeak: 'Unsichere und nicht verstandene üben ({count})',
    dismiss: 'Hinweis schließen',
  },
  modes: {
    marking: 'Markieren',
    dictation: 'Satzdiktat',
    playback: 'Audiowiedergabe',
  },
  sources: {
    chapter: 'Romankapitel',
    custom: 'Eigener Text',
    story: 'KI-Geschichte',
  },
  card: {
    lastStudied: 'Zuletzt geübt am {date}',
    notStudied: 'Noch nicht geübt',
    unrated: 'Nicht bewertet',
    dictation: 'Diktat: {dictated} von {total} · durchschnittliche Trefferquote {accuracy}',
    noDictation: 'Noch kein Satzdiktat',
    openMode: '{mode}: {title}',
  },
  empty: {
    title: 'Noch keine Hörmaterialien',
    text: 'Du kannst dein erstes Material auf zwei Arten hinzufügen.',
    chapter:
      'Importiere ein Kapitel eines deiner Romane, das einen englischen Text hat. Der Originaltext bleibt neben jedem Satz verfügbar.',
    custom:
      'Füge einen beliebigen englischen Text ein, etwa einen Nachrichtenartikel oder ein Drehbuch, und übe ihn Satz für Satz.',
  },
  chapterDialog: {
    title: 'Romankapitel importieren',
    hint: 'Es werden nur Kapitel mit englischem Text angezeigt. Übersetze ein Kapitel im Reader, damit es hier erscheint.',
    chapterCount: '{count} Kapitel mit englischem Text',
    noBooks:
      'Keiner deiner Romane hat bisher ein Kapitel mit englischem Text. Übersetze zuerst ein Kapitel im Reader.',
    allBooks: 'Alle Romane',
    paragraphCount: 'Absätze mit englischem Text: {count}',
    imported: 'Importiert',
    import: 'Importieren',
    importAgain: 'Erneut importieren',
    importLabel: 'Importieren: {title}',
    importAgainLabel: 'Erneut importieren: {title}',
    noChapters: 'Dieser Roman hat kein Kapitel mit englischem Text.',
  },
  customDialog: {
    title: 'Eigenen Text hinzufügen',
    titlePlaceholder: 'Zum Beispiel: Nachrichten vom 28. November',
    textLabel: 'Englischer Text',
    textPlaceholder: 'Füge hier englischen Text ein. Eine Leerzeile beginnt einen neuen Absatz.',
    counter: '{count} / {max}',
    create: 'Material hinzufügen',
    textRequired: 'Füge einen englischen Text ein.',
    textTooLong:
      'Der Text hat mehr als {max} Zeichen. Kürze ihn oder teile ihn auf zwei Materialien auf.',
    textNotEnglish: 'Der Text enthält keine englischen Buchstaben. Füge einen englischen Text ein.',
  },
  renameDialog: {
    title: 'Material umbenennen',
  },
  titleField: {
    required: 'Gib einen Titel ein.',
    tooLong: 'Der Titel darf höchstens {max} Zeichen haben.',
  },
  deleteDialog: {
    header: 'Material löschen',
    message:
      '„{title}“ löschen? Seine Sätze, Bewertungen und Diktatergebnisse werden ebenfalls gelöscht. Das lässt sich nicht rückgängig machen.',
  },
  import: {
    importing: '„{title}“ wird importiert…',
    importingFromReader: 'Das Kapitel, das du gerade gelesen hast, wird importiert…',
    confirming:
      'Der Kapiteltext hat sich seit dem Import geändert. Entscheide im Dialog, ob du ihn erneut importieren willst.',
    created: '„{title}“ ist bereit. Sätze: {count}.',
    reused: '„{title}“ wurde schon früher importiert. Dein Fortschritt bleibt erhalten.',
    replaced:
      '„{title}“ verwendet jetzt den aktuellen Kapiteltext. Der Hörfortschritt beginnt von vorn.',
    declined:
      'Das Kapitel wurde nicht erneut importiert. Das Material behält den alten Text und deinen Fortschritt.',
    notTranslated:
      'Intensives Hören braucht den englischen Text eines Kapitels. Übersetze dieses Kapitel im Reader und öffne das intensive Hören dann erneut über die Reader-Werkzeugleiste.',
    changedHeader: 'Der Kapiteltext hat sich geändert',
    changedMessage:
      'Dieses Kapitel wurde nach dem Import geändert. Ein erneuter Import ersetzt die Sätze und setzt den Hörfortschritt dieses Materials zurück.',
    replace: 'Erneut importieren und zurücksetzen',
  },
  reader: {
    button: 'Intensives Hören: dieses Kapitel üben',
  },
  mistakes: {
    title: 'Fehlerhafte Sätze',
    subtitle:
      'Sätze, deren letztes Diktat Fehler hatte. Ein fehlerfreies Diktat entfernt einen Satz aus dieser Liste.',
    practiceAll: 'Diese Sätze üben',
    removeSelected: 'Auswahl entfernen ({count})',
    selectAll: 'Alle auf dieser Seite auswählen',
    selectSentence: 'Satz {ordinal} aus „{material}“ auswählen',
    lastInput: 'Deine Eingabe: {input}',
    emptyInput: 'Nichts eingegeben',
    lastAccuracy: 'Trefferquote {value}',
    empty: 'Keine fehlerhaften Sätze. Sätze, deren Diktat Fehler hatte, erscheinen hier.',
    removeHeader: 'Aus dem Fehlerheft entfernen',
    removeMessage:
      'Die ausgewählten Sätze ({count}) aus dem Fehlerheft entfernen? Ein Satz kommt zurück, wenn sein Diktat wieder Fehler hat.',
    removed: 'Aus dem Fehlerheft entfernte Sätze: {count}.',
  },
  picker: {
    label: 'Hörmaterial',
    placeholder: 'Hörmaterial auswählen',
    filter: 'Materialien filtern',
    empty: 'Noch keine Hörmaterialien. Füge eines unter „Intensives Hören“ hinzu.',
  },
};
