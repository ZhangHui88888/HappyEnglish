export default {
  title: 'Carnet d’erreurs',
  tabs: {
    words: 'Mots',
    sentences: 'Phrases',
  },
  list: {
    search: 'Rechercher un mot ou un sens',
    clearSearch: 'Effacer la recherche',
    selectAll: 'Tout sélectionner',
    selectWord: 'Sélectionner «\u00a0{word}\u00a0»',
    idle: 'Sélectionnez des mots pour vous entraîner ou les retirer, ou entre {min} et {max} mots pour écrire une histoire IA.',
    selected: 'Sélection\u00a0: {count}',
    practiceSelected: 'S’entraîner sur la sélection ({count})',
    remove: 'Retirer ({count})',
    story: 'Histoire IA',
    storyRange: 'Une histoire IA utilise entre {min} et {max} mots (sélection\u00a0: {count}).',
    selectionLimit:
      'Vous pouvez vous entraîner sur {max} mots au maximum, ou les retirer, en une fois (sélection\u00a0: {count}).',
    showing: '{shown} affichés sur {total}',
    loadMore: 'Afficher plus',
    yesterday: 'Hier',
  },
  words: {
    practiceAll: 'S’entraîner sur tous les résultats ({count})',
    practiceCap:
      'Une séance compte au maximum {max} mots\u00a0: vos erreurs les plus récentes sont retenues.',
    typing: 'Entraînement à la frappe',
    empty:
      'Aucune erreur pour l’instant. Les mots que vous ratez à l’entraînement sont rassemblés ici.',
    browseBooks: 'Choisir un carnet de vocabulaire',
    removeHeader: 'Retirer du carnet d’erreurs',
    removeMessage:
      'Retirer les mots sélectionnés ({count}) du carnet d’erreurs\u00a0? Leur historique d’entraînement est conservé.',
    removed: 'Retirés du carnet d’erreurs\u00a0: {count}.',
    wrongCount: 'Erreurs\u00a0: {count}',
  },
  filters: {
    toggle: 'Filtres',
    toggleActive: 'Filtres ({count})',
    clear: 'Effacer les filtres',
    mode: 'Dernière erreur en mode',
    anyMode: 'Tous les modes',
    minWrong: 'Nombre minimal d’erreurs',
    anyCount: 'Sans minimum',
    minWrongValue: '{count} fois ou plus',
    from: 'Du',
    to: 'Au',
    bookChapter: 'Carnet de vocabulaire et chapitre',
  },
  favorites: {
    practiceAll: 'S’entraîner sur tous les mots enregistrés',
    empty:
      'Aucun mot enregistré pour l’instant. Enregistrez des mots pendant l’entraînement ou depuis la fiche de mot du lecteur.',
    savedOn: 'Enregistré le {date}',
    removeHeader: 'Retirer des mots enregistrés',
    removeMessage: 'Retirer les mots sélectionnés ({count}) de vos mots enregistrés\u00a0?',
    removed: 'Retirés des mots enregistrés\u00a0: {count}.',
  },
  mastery: {
    intro:
      'Long terme\u00a0: les mots que vous avez marqués comme connus ou retenus sur de longs intervalles de révision. Court terme\u00a0: les mots écrits correctement au moins deux fois de suite.',
    vocabTest: 'Passer le test de vocabulaire',
    emptyMastered:
      'Aucun mot à long terme pour l’instant. Marquez des mots comme connus ou révisez-les jusqu’à ce qu’ils soient acquis.',
    emptyFamiliar:
      'Aucun mot à court terme pour l’instant. Écrivez un mot correctement deux fois de suite pour qu’il apparaisse ici.',
    masteredOn: 'Connu depuis le {date}',
    streak: 'Juste {count} fois de suite',
    unmark: 'Ne plus marquer comme connu',
    unmarkLabel: 'Ne plus marquer «\u00a0{word}\u00a0» comme connu',
    unmarkMessage:
      '«\u00a0{word}\u00a0» quitte la liste à long terme et pourra réapparaître pendant l’entraînement.',
    unmarked: '«\u00a0{word}\u00a0» n’est plus marqué comme connu.',
  },
};
