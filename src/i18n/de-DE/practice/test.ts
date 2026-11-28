export default {
  title: 'Wortschatztest',
  kinds: {
    listening: 'Hörwortschatz',
    reading: 'Lesewortschatz',
  },
  kindHints: {
    listening: 'Du hörst jedes Wort und wählst seine Bedeutung.',
    reading: 'Du siehst jedes Wort und wählst seine Bedeutung.',
  },
  overview: {
    latest: 'Letzte Schätzung',
    testedOn: 'Getestet am {date}',
    notTested: 'Noch nicht getestet',
    start: 'Test starten',
    resume: 'Fortsetzen',
    unfinished: 'Nicht abgeschlossener Test vom {date}',
    answered: '{count} von {total} beantwortet',
    restartHeader: 'Test von vorn beginnen?',
    restartMessage:
      '{count} von {total} Fragen sind beantwortet. Beim Neustart werden diese Antworten gelöscht, und der Test beginnt mit denselben Wörtern wieder bei Frage 1.',
  },
  explainer: {
    title: 'So wird geschätzt',
    sample:
      'Der Test umfasst die {words} häufigsten englischen Wörter, aufgeteilt in {bands} Bereiche zu je {size} Wörtern. Aus jedem Bereich werden {perBand} Wörter zufällig ausgewählt, insgesamt {questions} Fragen.',
    score:
      'In jedem Bereich wird der Anteil der Wörter, die du kennst, mit {size} multipliziert. Die Summe, auf Hunderter gerundet, ist dein geschätzter Wortschatz.',
    kinds:
      'Der Hörtest misst die Wörter, die du beim Hören erkennst, der Lesetest die Wörter, die du beim Lesen erkennst.',
    honest: 'Wähle „Weiß ich nicht“, statt zu raten: Zufallstreffer machen die Schätzung zu hoch.',
  },
  history: {
    title: 'Abgeschlossene Tests',
    empty: 'Noch keine abgeschlossenen Tests. Deine Ergebnisse erscheinen hier.',
    score: '{correct} / {total} richtig',
  },
  session: {
    question: 'Frage {n} von {total}',
    readPrompt: 'Was bedeutet dieses Wort?',
    listenPrompt: 'Hör dir das Wort an. Was bedeutet es?',
    dontKnow: 'Weiß ich nicht',
    ttsHint: 'Du kannst stattdessen den Lesewortschatz testen, dafür brauchst du keinen Ton.',
    allAnswered: 'Alle Fragen sind beantwortet. Gib den Test ab, um dein Ergebnis zu sehen.',
    submit: 'Test abgeben',
    newTest: 'Neuen Test starten',
  },
  result: {
    estimate: 'Geschätzter Wortschatz',
    score: '{correct} von {total} Wörtern bekannt',
    chartTitle: 'Bekannte Wörter je Häufigkeitsbereich',
    band: 'Wörter {from}–{to}: {correct} von {asked} bekannt',
    axis: 'Häufigkeitsrang: Links stehen die häufigsten Wörter.',
    missedTitle: 'Wörter, die du nicht kanntest',
    noMissed: 'Du kanntest alle Wörter dieses Tests.',
    missedLater:
      'Die Liste der unbekannten Wörter bleibt auf dem Gerät, auf dem du den Test gemacht hast, bis du sie zur Merkliste hinzufügst oder verwirfst.',
    saveAll: 'Alle zur Merkliste hinzufügen',
    saving: 'Wird gespeichert… {done} / {total}',
    allSaved: 'Alle Wörter ({count}) stehen auf deiner Merkliste.',
    partlySaved: '{saved} von {total} Wörtern gespeichert.',
    back: 'Zurück zum Wortschatztest',
    dismiss: 'Liste verwerfen',
    playWord: '„{word}“ abspielen',
  },
};
