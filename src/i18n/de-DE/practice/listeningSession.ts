export default {
  title: 'Hörübung',
  modes: {
    marking: 'Markieren',
    dictation: 'Satzdiktat',
    playback: 'Audiowiedergabe',
  },
  scopes: {
    review: 'Wiederholung',
    errors: 'Fehlerhafte Sätze',
  },
  progress: '{current} / {total}',
  sentenceNumber: 'Satz {n}',
  fromMaterial: 'Aus „{title}“',
  backToListening: 'Zurück zum intensiven Hören',
  empty: {
    review:
      'Nichts zu wiederholen: Kein Satz ist als unsicher oder nicht verstanden markiert, und jedes Diktat ist fehlerfrei.',
    errors: 'Es gibt keine fehlerhaften Sätze. Schreib zuerst ein paar Satzdiktate.',
  },
  toolbar: {
    options: 'Höroptionen',
    report: 'Bericht',
  },
  options: {
    slowSpeed: 'Langsames Tempo',
    autoPlay: 'Jeden Satz automatisch abspielen',
  },
  audio: {
    slow: 'Langsam',
    stop: 'Stopp',
  },
  source: {
    show: 'Originaltext zeigen',
    hide: 'Originaltext ausblenden',
  },
  marking: {
    prompt: 'Hör zu und markiere dann, wie viel du verstanden hast.',
    ratingGroup: 'Wie viel hast du verstanden?',
    hints: {
      understood: '80\u00a0% oder mehr',
      fuzzy: 'Nur Teile davon',
      lost: 'Wenig oder nichts',
    },
    lastRating: 'Zuletzt: {rating}',
  },
  dictation: {
    prompt: 'Schreib den Satz, den du hörst.',
    placeholder: 'Schreib, was du hörst…',
    keyHint: 'Eingabetaste gibt ab · Umschalt+Eingabetaste beginnt eine neue Zeile',
    imeHint:
      'Deine Eingabemethode setzt gerade Zeichen zusammen. Eingabetaste und Tastenkürzel warten, bis du fertig bist.',
    names: 'Namen in diesem Satz (werden nicht gewertet):',
    score: 'Richtige Wörter: {matched} von {total}',
    accept: 'Als richtig werten',
    accepted: 'Als richtig gewertet',
    tryAgain: 'Noch einmal',
    expected: 'richtig wäre: {word}',
    status: {
      match: 'Richtig',
      wrong: 'Falsches Wort',
      missing: 'Fehlt',
      extra: 'Zu viel',
      given: 'Vorgegeben, nicht gewertet',
    },
  },
  playback: {
    list: 'Sätze',
    jump: 'Ab Satz {n} abspielen',
    loopOne: 'Satz wiederholen',
    showEnglish: 'Englisch zeigen',
    hideEnglish: 'Englisch ausblenden',
  },
  report: {
    title: 'Bericht',
    finished: 'Du bist am Ende dieser Übung angekommen.',
    unrated: 'Nicht bewertet',
    averageAccuracy: 'Durchschnittliche Trefferquote im Diktat',
    noDictation: 'Noch kein Diktat',
    reviewTitle: 'Unsichere, nicht verstandene und fehlerhafte Sätze',
    reviewEmpty: 'Nichts mehr zu wiederholen. Gut gemacht!',
    dictationScore: 'Diktat {percent}\u00a0%',
    practiceAgain: 'Diese Sätze noch einmal üben',
    saveFailed: 'Deine Lernzeit konnte nicht gespeichert werden.',
  },
};
