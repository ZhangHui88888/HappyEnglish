import workbench from './workbench';
import practice from './practice';

export default {
  ...{
    failed: 'Aktion fehlgeschlagen',
    success: 'Aktion erfolgreich',
    languageSettings: {
      title: 'Sprache',
      description: 'Oberflächensprache und Sprachrichtung für neue Übersetzungen wählen.',
      interfaceLanguage: 'Oberflächensprache',
      interfaceLanguageDesc: 'Ändert die Sprache der Oberfläche sofort.',
      translationDirection: 'Übersetzungsrichtung',
      translationDirectionDesc:
        'Gilt für neue Übersetzungen, Terminologie, Überarbeitung und Korrektur.',
      sourceLanguage: 'Ausgangssprache',
      targetLanguage: 'Zielsprache',
      retranslationNote:
        'Vorhandene Übersetzungen bleiben unverändert. Für die neue Richtung erneut übersetzen.',
    },
    settingsNav: {
      aiModels: 'KI-Modelle',
      proxy: 'Proxy',
      apiKeys: 'API-Schlüssel',
      sync: 'Synchronisierung',
      embedding: 'Lokale Embeddings',
      scraper: 'Web-Import',
      importExport: 'Import / Export',
      about: 'Über die App',
      appearance: 'Darstellung',
      language: 'Sprache',
    },
    settingsPage: {
      title: 'Einstellungen',
      workbench: 'Einstellungen',
      back: 'Zurück',
      sections: 'Bereiche',
      currentSection: 'Aktueller Bereich',
      environment: 'Umgebung',
    },
    memoryInjection: {
      tabTitle: 'Kontextspeicher',
      charBudget: 'Zeichenlimit für Kontext',
      charBudgetDesc: 'Maximale Zeichenzahl des Kontexts pro Übersetzung',
      semanticSearch: 'Semantische Suche',
      semanticSearchDesc: 'Lokales Modell zur Vektorisierung des Kontexts für genauere Treffer',
      modelStatus: {
        idle: 'Nicht geladen',
        loading: 'Wird geladen…',
        ready: 'Bereit',
        failed: 'Laden fehlgeschlagen',
      },
      downloadModel: 'Modell herunterladen',
      reload: 'Neu laden',
      retry: 'Erneut versuchen',
      modelInfo: 'Modell: {modelId} (~195 MB, Download bei erster Nutzung)',
      advanced: 'Erweiterte Einstellungen',
      minScoreThreshold: 'Mindestpunktzahl',
      minScoreThresholdDesc: 'Kontext unter diesem Wert wird nicht eingefügt (max. 1,0)',
      minScoreAll: '0 (alles einfügen)',
      infoText:
        'Mit Embeddings zählt semantische Ähnlichkeit (0,85), ergänzt durch Schlüsselwörter und Aktualität (0,10 / 0,05). Sonst gelten Schlüsselwörter und Aktualität (0,75 / 0,25).',
    },
    memoryPanel: {
      reEmbed: 'Buch neu einbetten',
      embeddingProgress: 'Embedding-Fortschritt',
      pause: 'Pausieren',
      resume: 'Fortsetzen',
      unembeddedOnly: 'Nur nicht eingebettete anzeigen',
      embeddingReady: 'Eingebettet',
      embeddingStale: 'Veraltete Embeddings werden neu berechnet',
      embeddingPending: 'Einbettung ausstehend',
    },
    scoring: {
      semanticSimilarity: 'Semantische Ähnlichkeit',
      keywordMatch: 'Schlüsselworttreffer',
      timeDecay: 'Zeitlicher Abfall',
      totalScore: 'Gesamtpunktzahl',
      maxScore: 'Max. 1,0',
      aiInvoked: 'KI aufgerufen',
    },
    chat: {
      thinkingPhrases: [
        'Denke nach…',
        'In Bearbeitung…',
        'Prüfe Möglichkeiten…',
        'Einen Moment…',
        'Sehe nach…',
      ],
    },
  },
  workbench,
  practice,
};
