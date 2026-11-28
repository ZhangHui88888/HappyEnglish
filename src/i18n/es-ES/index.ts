import workbench from './workbench';
import practice from './practice';

export default {
  ...{
    failed: 'La acción falló',
    success: 'Acción completada',
    languageSettings: {
      title: 'Idioma',
      description: 'Elige el idioma de la interfaz y la dirección de las nuevas traducciones.',
      interfaceLanguage: 'Idioma de la interfaz',
      interfaceLanguageDesc: 'Cambia inmediatamente el idioma de la interfaz.',
      translationDirection: 'Dirección de traducción',
      translationDirectionDesc:
        'Se aplica a nuevas traducciones, terminología, revisión y corrección.',
      sourceLanguage: 'Idioma de origen',
      targetLanguage: 'Idioma de destino',
      retranslationNote:
        'Las traducciones existentes no cambian. Vuelve a traducir para aplicar la nueva dirección.',
    },
    settingsNav: {
      aiModels: 'Modelos de IA',
      proxy: 'Proxy',
      apiKeys: 'Claves API',
      sync: 'Sincronización',
      embedding: 'Embeddings locales',
      scraper: 'Extracción web',
      importExport: 'Importar / Exportar',
      about: 'Acerca de',
      appearance: 'Apariencia',
      language: 'Idioma',
    },
    settingsPage: {
      title: 'Ajustes',
      workbench: 'Panel de ajustes',
      back: 'Volver',
      sections: 'Secciones',
      currentSection: 'Sección actual',
      environment: 'Entorno',
    },
    memoryInjection: {
      tabTitle: 'Inserción de memoria',
      charBudget: 'Límite de caracteres de memoria',
      charBudgetDesc: 'Máximo de caracteres de memoria por traducción',
      semanticSearch: 'Búsqueda semántica',
      semanticSearchDesc: 'Usa un modelo local para vectorizar memorias y mejorar la precisión',
      modelStatus: {
        idle: 'Sin cargar',
        loading: 'Cargando…',
        ready: 'Listo',
        failed: 'Error al cargar',
      },
      downloadModel: 'Descargar modelo',
      reload: 'Recargar',
      retry: 'Reintentar',
      modelInfo: 'Modelo: {modelId} (~195 MB, se descarga en el primer uso)',
      advanced: 'Ajustes avanzados',
      minScoreThreshold: 'Puntuación mínima',
      minScoreThresholdDesc: 'No se insertan memorias con una puntuación inferior (máx. 1,0)',
      minScoreAll: '0 (insertar todas)',
      infoText:
        'Con embeddings se prioriza la similitud semántica (0,85), junto con palabras clave y actualidad (0,10 / 0,05). Si no están disponibles, se usan palabras clave y actualidad (0,75 / 0,25).',
    },
    memoryPanel: {
      reEmbed: 'Recalcular embeddings del libro',
      embeddingProgress: 'Progreso de embeddings',
      pause: 'Pausar',
      resume: 'Continuar',
      unembeddedOnly: 'Mostrar solo pendientes',
      embeddingReady: 'Procesado',
      embeddingStale: 'Embeddings obsoletos, se recalcularán',
      embeddingPending: 'Pendiente de embeddings',
    },
    scoring: {
      semanticSimilarity: 'Similitud semántica',
      keywordMatch: 'Coincidencia de palabras clave',
      timeDecay: 'Decaimiento temporal',
      totalScore: 'Puntuación total',
      maxScore: 'Máx. 1,0',
      aiInvoked: 'IA invocada',
    },
    chat: {
      thinkingPhrases: ['Pensando…', 'Procesando…', 'Evaluando…', 'Un momento…', 'Comprobando…'],
    },
  },
  workbench,
  practice,
};
