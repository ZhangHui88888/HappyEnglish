export default {
  title: 'Lesewortschatz',
  card: {
    loading: 'Lokales Wörterbuch wird gelesen…',
    notFound: 'Dieses Wort steht nicht im lokalen Wörterbuch, daher wird keine Bedeutung geraten.',
    ielts: 'IELTS',
    uk: 'UK',
    us: 'US',
    playUk: 'Britische Aussprache von {word} abspielen',
    playUs: 'Amerikanische Aussprache von {word} abspielen',
    sourceText: 'Entsprechender Originaltext',
    audioMissing: 'Die Aussprache wurde noch nicht erzeugt',
    audioPreparing: 'Einige Aussprachen werden noch vorbereitet',
    audioFailed: 'Einige Aussprachen konnten nicht erzeugt werden',
    markKnownHint: 'Die Markierung „bekannt“ gilt für dieses Wort in allen Vokabelbüchern',
    knownHint: 'In allen Vokabelbüchern übernommen und beim Lesen nicht mehr hervorgehoben',
    pendingHint:
      'Noch nicht mit dem lokalen Server synchronisiert; bis dahin gilt die Änderung nur in diesem Browser.',
    storageError:
      'Der Browserspeicher ist nicht verfügbar, daher konnte diese Änderung nicht in diesem Browser gespeichert werden.',
  },
  page: {
    heading: 'Mein Wortschatz',
    intro: 'Mach aus jedem Wort, das dir beim Lesen begegnet, ein Wort, das bleibt.',
    totalLabel: 'Wörter in der Liste',
    overview: {
      label: 'Lernfortschritt',
      learning: 'Zu lernen',
      mastered: 'Bekannt',
      progress: 'Bisher bekannt',
      progressLabel: 'Anteil der bekannten Wörter',
      progressHint: 'Jedes Wort, das du kennst, macht das Lesen ein bisschen leichter.',
    },
    lists: {
      title: 'Hervorgehobene Wortlisten',
      hint: 'Wähle, welche Wortlisten beim Lesen hervorgehoben werden; bekannte Wörter werden übersprungen.',
      toggle: '{list} beim Lesen hervorheben',
    },
    groups: {
      label: 'Lernstand',
      learning: 'Zu lernen ({count})',
      mastered: 'Bekannt ({count})',
    },
    search: {
      label: 'Wortliste durchsuchen',
      placeholder: 'Wörter oder chinesische Bedeutungen suchen',
    },
    empty: {
      learning: 'In dieser Liste gibt es keine Wörter mehr zu lernen.',
      mastered: 'Noch keine bekannten Wörter. Markiere Wörter unter „Zu lernen“ als bekannt.',
    },
    clearSearch: 'Suche löschen',
    relearn: 'Neu lernen',
    entryAction: '{action}: {word}',
    pagination: {
      label: 'Seiten der Wortliste',
      previous: 'Vorherige Seite',
      next: 'Nächste Seite',
      status: '{page} / {pages} · {words}',
    },
    footnote:
      'Der Lernstand gilt für alle Wortlisten und Bücher und wird auf deinem lokalen Server gespeichert.',
  },
};
