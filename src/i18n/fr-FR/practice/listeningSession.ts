export default {
  title: 'Séance d’écoute',
  modes: {
    marking: 'Évaluation',
    dictation: 'Dictée de phrases',
    playback: 'Lecture audio',
  },
  scopes: {
    review: 'Révision',
    errors: 'Phrases avec erreurs',
  },
  progress: '{current} / {total}',
  sentenceNumber: 'Phrase {n}',
  fromMaterial: 'Extrait de «\u00a0{title}\u00a0»',
  backToListening: 'Retour à l’écoute intensive',
  empty: {
    review:
      'Rien à réviser\u00a0: aucune phrase n’est marquée floue ou perdue, et toutes les dictées sont parfaites.',
    errors: 'Il n’y a aucune phrase avec erreurs. Faites d’abord quelques dictées.',
  },
  toolbar: {
    options: 'Options d’écoute',
    report: 'Bilan',
  },
  options: {
    slowSpeed: 'Vitesse lente',
    autoPlay: 'Lire chaque phrase automatiquement',
  },
  audio: {
    slow: 'Lentement',
    stop: 'Arrêter',
  },
  source: {
    show: 'Afficher le texte d’origine',
    hide: 'Masquer le texte d’origine',
  },
  marking: {
    prompt: 'Écoutez, puis indiquez ce que vous avez compris.',
    ratingGroup: 'Qu’avez-vous compris\u00a0?',
    hints: {
      understood: '80\u00a0% ou plus',
      fuzzy: 'Une partie seulement',
      lost: 'Peu ou rien',
    },
    lastRating: 'La dernière fois\u00a0: {rating}',
  },
  dictation: {
    prompt: 'Écrivez la phrase que vous entendez.',
    placeholder: 'Écrivez ce que vous entendez…',
    keyHint: 'Entrée pour valider · Maj+Entrée pour aller à la ligne',
    imeHint:
      'Votre méthode de saisie compose encore du texte. Entrée et les raccourcis attendent que vous ayez terminé.',
    names: 'Noms dans cette phrase (non notés)\u00a0:',
    score: 'Mots justes\u00a0: {matched} sur {total}',
    accept: 'Compter comme juste',
    accepted: 'Compté comme juste',
    tryAgain: 'Réessayer',
    expected: 'attendu\u00a0: {word}',
    status: {
      match: 'Juste',
      wrong: 'Mot erroné',
      missing: 'Manquant',
      extra: 'En trop',
      given: 'Fourni, non noté',
    },
  },
  playback: {
    list: 'Phrases',
    jump: 'Lire à partir de la phrase {n}',
    loopOne: 'Répéter la phrase',
    showEnglish: 'Afficher l’anglais',
    hideEnglish: 'Masquer l’anglais',
  },
  report: {
    title: 'Bilan',
    finished: 'Vous avez atteint la fin de cette séance.',
    unrated: 'Non évaluées',
    averageAccuracy: 'Taux de réussite moyen en dictée',
    noDictation: 'Aucune dictée pour l’instant',
    reviewTitle: 'Phrases floues, perdues ou imparfaites',
    reviewEmpty: 'Plus rien à réviser. Bravo\u00a0!',
    dictationScore: 'Dictée {percent}\u00a0%',
    practiceAgain: 'Retravailler ces phrases',
    saveFailed: 'Votre temps d’étude n’a pas pu être enregistré.',
  },
};
