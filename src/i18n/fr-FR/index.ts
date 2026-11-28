import workbench from './workbench';
import practice from './practice';

export default {
  ...{
    failed: 'Échec de l’action',
    success: 'Action réussie',
    languageSettings: {
      title: 'Langue',
      description: 'Choisissez la langue de l’interface et le sens des nouvelles traductions.',
      interfaceLanguage: 'Langue de l’interface',
      interfaceLanguageDesc: 'Change immédiatement la langue de l’interface.',
      translationDirection: 'Sens de traduction',
      translationDirectionDesc:
        'S’applique aux nouvelles traductions, à la terminologie, à la révision et à la correction.',
      sourceLanguage: 'Langue source',
      targetLanguage: 'Langue cible',
      retranslationNote:
        'Les traductions existantes restent inchangées. Retraduisez pour appliquer le nouveau sens.',
    },
    settingsNav: {
      aiModels: 'Modèles IA',
      proxy: 'Proxy',
      apiKeys: 'Clés API',
      sync: 'Synchronisation',
      embedding: 'Embeddings locaux',
      scraper: 'Collecte web',
      importExport: 'Import / Export',
      about: 'À propos',
      appearance: 'Apparence',
      language: 'Langue',
    },
    settingsPage: {
      title: 'Paramètres',
      workbench: 'Espace de configuration',
      back: 'Retour',
      sections: 'Sections',
      currentSection: 'Section actuelle',
      environment: 'Environnement',
    },
    memoryInjection: {
      tabTitle: 'Injection de mémoire',
      charBudget: 'Limite de caractères de mémoire',
      charBudgetDesc: 'Nombre maximal de caractères de mémoire par traduction',
      semanticSearch: 'Recherche sémantique',
      semanticSearchDesc:
        'Utilise un modèle local pour vectoriser les mémoires et améliorer la pertinence',
      modelStatus: {
        idle: 'Non chargé',
        loading: 'Chargement…',
        ready: 'Prêt',
        failed: 'Échec du chargement',
      },
      downloadModel: 'Télécharger le modèle',
      reload: 'Recharger',
      retry: 'Réessayer',
      modelInfo: 'Modèle : {modelId} (~195 Mo, téléchargé à la première utilisation)',
      advanced: 'Paramètres avancés',
      minScoreThreshold: 'Score minimal',
      minScoreThresholdDesc: 'Les mémoires sous ce score ne sont pas injectées (max. 1,0)',
      minScoreAll: '0 (tout injecter)',
      infoText:
        'Avec les embeddings, la similarité sémantique prime (0,85), suivie des mots-clés et de la récence (0,10 / 0,05). Sinon, seuls les mots-clés et la récence comptent (0,75 / 0,25).',
    },
    memoryPanel: {
      reEmbed: 'Recalculer les embeddings du livre',
      embeddingProgress: 'Progression des embeddings',
      pause: 'Pause',
      resume: 'Reprendre',
      unembeddedOnly: 'Afficher uniquement les éléments non traités',
      embeddingReady: 'Traité',
      embeddingStale: 'Embeddings obsolètes, recalcul prévu',
      embeddingPending: 'En attente de traitement',
    },
    scoring: {
      semanticSimilarity: 'Similarité sémantique',
      keywordMatch: 'Correspondance des mots-clés',
      timeDecay: 'Décroissance temporelle',
      totalScore: 'Score total',
      maxScore: 'Max. 1,0',
      aiInvoked: 'IA appelée',
    },
    chat: {
      thinkingPhrases: [
        'Réflexion…',
        'Traitement en cours…',
        'Examen en cours…',
        'Un instant…',
        'Vérification…',
      ],
    },
  },
  workbench,
  practice,
};
