export default {
  title: 'Tipptraining',
  view: {
    subtitle:
      'Tippe Wörter und Texte aus deinem eigenen Lernmaterial und werde schneller, ohne an Genauigkeit zu verlieren.',
    sourceTitle: 'Was du tippst',
    modeTitle: 'Modus',
    historyTitle: 'Letzte Durchgänge',
    historyEmpty: 'Noch keine Tippdurchgänge. Abgeschlossene Durchgänge erscheinen hier.',
    historyBest: 'Bestes Tempo: {count} WpM',
    customLabel: 'Deine Wörter',
    customPlaceholder:
      'Ein Wort oder eine Wendung pro Zeile. Eine Bedeutung nach einem Tab oder auf Chinesisch wird ignoriert.',
    customCount: 'Einträge: {count}',
    customKept: 'Bleibt in diesem Browser-Tab gespeichert, bis du ihn schließt.',
  },
  sources: {
    errors: 'Wörter aus dem Fehlerheft',
    chapter: 'Kapitel eines Vokabelbuchs',
    custom: 'Eigene Wörter',
    material: 'Hörmaterial',
  },
  sourceHints: {
    errors: 'Bis zu {count} zufällige Wörter aus deinem Fehlerheft.',
    chapter: 'Die Wörter eines Kapitels in der Reihenfolge des Buchs.',
    custom: 'Wörter, Wendungen oder ein kurzer Text, den du selbst eingibst.',
    material: 'Die Sätze eines deiner Hörmaterialien.',
  },
  modes: {
    normal: 'Normal',
    game: 'Wortregen',
  },
  modeHints: {
    normal:
      'Tippe den ganzen Text – mit Tempo und Trefferquote in Echtzeit und einer Bildschirmtastatur.',
    game: 'Ein Arcade-Spiel: Räume die fallenden Wörter ab, bevor sie den Boden erreichen.',
  },
  stats: {
    wpm: 'WpM',
    errors: 'Fehler',
    characters: 'Zeichen',
    score: 'Punkte',
    level: 'Stufe',
    lives: 'Leben',
    combo: 'Combo',
  },
  session: {
    ieltsGoal: 'IELTS am Computer, Schreibteil: Ziel sind mindestens {count} WpM',
    startHint: 'Fang an zu tippen, sobald du bereit bist. Die Zeit läuft ab der ersten Taste.',
    imeHint:
      'Eine Eingabemethode setzt gerade Zeichen zusammen. Wechsle zur englischen Eingabe, um weiterzutippen; die Zeit ist angehalten.',
    focusHint: 'Klicke oder tippe hier, um weiterzuschreiben.',
    paused: 'Pausiert',
    pausedHint: 'Drücke Esc oder wähle „Fortsetzen“, um weiterzumachen.',
    resume: 'Fortsetzen',
    finish: 'Beenden',
    shortened: 'Der Text ist lang, daher nutzt dieser Durchgang nur die ersten {count} Zeichen.',
    invalidLink:
      'Dieser Link zum Tipptraining ist unvollständig. Geh zurück und wähle, was du tippen möchtest.',
    emptyErrors:
      'Dein Fehlerheft enthält noch keine Wörter. Wörter, die du beim Vokabeltraining falsch beantwortest, landen dort.',
    emptyCustom: 'Es gibt keine eigenen Wörter zum Tippen. Geh zurück und gib zuerst welche ein.',
    emptyText: 'Diese Quelle enthält nichts, was sich mit einer englischen Tastatur tippen lässt.',
    textLabel: 'Zu tippender Text',
    inputLabel: 'Tippeingabe',
  },
  game: {
    rules:
      'Tippe die Buchstaben eines fallenden Worts, um es abzuräumen. Jedes Wort, das den Boden erreicht, kostet eines deiner {lives} Leben. Alle {words} abgeräumten Wörter wird der Regen schneller, und fehlerfreie Serien erhöhen deinen Punktemultiplikator.',
    field: 'Fallende Wörter',
    levelValue: 'Stufe {level}',
    multiplier: '×{count}',
    livesValue: 'Noch {count} Leben',
  },
  result: {
    titleNormal: 'Durchgang beendet',
    titleGame: 'Spiel vorbei',
    titleStopped: 'Spiel vorzeitig beendet',
    goalReached: 'Du hast das IELTS-Ziel von {count} WpM erreicht.',
    goalMissing: 'Noch {missing} WpM bis zum IELTS-Ziel von {count} WpM.',
    saving: 'Ergebnis wird gespeichert…',
    saved: 'Ergebnis im Verlauf gespeichert.',
    notSaved: 'Es wurde nichts getippt, deshalb wurde dieser Durchgang nicht gespeichert.',
    again: 'Noch einmal',
  },
  history: {
    wpm: '{count} WpM',
    score: 'Punkte: {count}',
    noValue: '—',
  },
};
