export default {
  title: 'KI-Geschichten',
  listen: 'Intensives Hören',
  dictate: 'Satzdiktat',
  writer: {
    title: 'Geschichte aus deinen Wörtern',
    subtitle:
      'Wähle {min}–{max} Wörter. Die KI schreibt eine kurze Geschichte, in der alle vorkommen; speichere sie, um sie zu hören und als Diktat zu üben.',
    inputLabel: 'Wörter hinzufügen',
    inputPlaceholder: 'Wörter oder Wendungen eingeben, durch Kommas getrennt',
    fromMistakes: 'Aus dem Fehlerheft',
    fromFavorites: 'Aus der Merkliste',
    clear: 'Alle entfernen',
    count: 'Wörter: {count} / {max}',
    needMore: 'Für eine Geschichte brauchst du mindestens {min} Wörter.',
    removeWord: '„{word}“ entfernen',
    rejected:
      'Nur englische Wörter und Wendungen können hinzugefügt werden. Nicht hinzugefügt: {words}',
    overflow: 'Eine Geschichte verwendet höchstens {max} Wörter. Nicht hinzugefügt: {count}.',
    generate: 'Geschichte schreiben',
    regenerate: 'Neue Fassung schreiben',
    generating: 'Deine Geschichte wird geschrieben',
    generateFailed: 'Die Geschichte konnte nicht geschrieben werden.',
    writtenBy: 'Geschrieben von {model}',
    save: 'Als Hörmaterial speichern',
    saveFailed: 'Die Geschichte konnte nicht gespeichert werden.',
    saved: 'In „Meine Geschichten“ gespeichert. Übe jetzt damit:',
  },
  text: {
    showChinese: 'Chinesisch anzeigen',
    hideChinese: 'Chinesisch ausblenden',
  },
  picker: {
    errorsTitle: 'Wörter aus dem Fehlerheft',
    favoritesTitle: 'Wörter aus der Merkliste',
    filter: 'Wörter filtern',
    capacity: 'Wörter, die du noch hinzufügen kannst: {count}',
    partial: 'Angezeigt werden die neuesten {shown} von {total} Wörtern.',
    errorsEmpty: 'Dein Fehlerheft ist leer.',
    favoritesEmpty: 'Deine Merkliste ist noch leer.',
    allTaken: 'Alle diese Wörter stehen schon in deiner Liste.',
    add: 'Hinzufügen ({count})',
  },
  list: {
    title: 'Meine Geschichten',
    subtitle: 'Jede gespeicherte Geschichte ist zugleich Hörmaterial.',
    empty: 'Noch keine gespeicherten Geschichten. Schreib oben deine erste.',
    read: 'Lesen',
    hide: 'Text ausblenden',
    rebuild: 'Hörmaterial neu erstellen',
    rebuildFailed: 'Das Hörmaterial konnte nicht neu erstellt werden.',
    materialMissing: 'Ihr Hörmaterial wurde gelöscht.',
    deleteTitle: 'Geschichte löschen',
    deleteMessage: '„{title}“ löschen? Das Hörmaterial und dein Hörfortschritt bleiben erhalten.',
    deleteFailed: 'Die Geschichte konnte nicht gelöscht werden.',
  },
  examples: {
    title: 'KI-Beispielsätze',
    subtitle:
      'Schreibt für jedes Wort eines Kapitels, das noch keinen Beispielsatz hat, einen – {size} Wörter pro Anfrage.',
    choose: 'Wähle ein Vokabelbuch und ein Kapitel.',
    missing: 'Wörter ohne Beispielsatz in {chapter}: {count} / {total}',
    complete: 'Jedes Wort in {chapter} hat schon einen Beispielsatz.',
    generate: 'Beispielsätze schreiben',
    progress: 'Stapel {batch} von {batches} · {done} / {total} Wörter',
    error: 'Das Schreiben der Beispielsätze wurde wegen eines Fehlers abgebrochen.',
    result: {
      done: 'Gespeicherte Beispielsätze: {saved}. Wörter ohne brauchbaren Satz: {skipped}.',
      cancelled: 'Abgebrochen. Bis dahin gespeicherte Beispielsätze: {saved}.',
      failed: 'Vor dem Fehler gespeicherte Beispielsätze: {saved}.',
    },
  },
  activity: {
    waiting: 'Warte auf das Modell…',
    receiving: 'Empfangene Zeichen: {count}',
  },
  aiErrors: {
    setup:
      'Das KI-Modell ist noch nicht bereit: Es ist deaktiviert, oder der API-Schlüssel oder der Modellname fehlt. Prüfe es auf der Seite „KI-Modelle“.',
    auth: 'Der KI-Dienst hat die Anfrage abgelehnt. Prüfe den API-Schlüssel auf der Seite „KI-Modelle“.',
    busy: 'Der KI-Dienst ist ausgelastet oder dein Kontingent ist aufgebraucht. Warte kurz und versuch es noch einmal.',
    connection:
      'Der KI-Dienst ist nicht erreichbar. Prüfe dein Netzwerk, die Proxy-Einstellungen und die Adresse des Modells.',
    format:
      'Die Antwort des Modells war auch nach mehreren Korrekturen nicht brauchbar. Versuch es noch einmal oder wähle ein anderes Modell.',
    service:
      'Der KI-Dienst hat einen Fehler gemeldet. Details findest du unter „KI-Denkprozess anzeigen“.',
    unknown:
      'Die KI-Anfrage ist fehlgeschlagen. Details findest du unter „KI-Denkprozess anzeigen“.',
  },
};
