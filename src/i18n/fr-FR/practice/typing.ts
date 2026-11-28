export default {
  title: 'Entraînement à la frappe',
  view: {
    subtitle:
      'Tapez des mots et des textes tirés de votre propre matériel d’étude pour gagner en vitesse sans perdre en précision.',
    sourceTitle: 'Que taper',
    modeTitle: 'Mode',
    historyTitle: 'Derniers essais',
    historyEmpty: 'Aucun essai de frappe pour l’instant. Les essais terminés apparaîtront ici.',
    historyBest: 'Meilleure vitesse\u00a0: {count} MPM',
    customLabel: 'Vos mots',
    customPlaceholder:
      'Un mot ou une expression par ligne. Un sens placé après une tabulation ou en chinois est ignoré.',
    customCount: 'Entrées\u00a0: {count}',
    customKept: 'Conservé dans cet onglet du navigateur jusqu’à sa fermeture.',
  },
  sources: {
    errors: 'Mots du carnet d’erreurs',
    chapter: 'Chapitre d’un carnet de vocabulaire',
    custom: 'Mots personnalisés',
    material: 'Support d’écoute',
  },
  sourceHints: {
    errors: 'Jusqu’à {count} mots tirés au hasard de votre carnet d’erreurs.',
    chapter: 'Les mots d’un chapitre, dans l’ordre du carnet.',
    custom: 'Des mots, des expressions ou un court texte que vous saisissez vous-même.',
    material: 'Les phrases de l’un de vos supports d’écoute.',
  },
  modes: {
    normal: 'Normal',
    game: 'Pluie de mots',
  },
  modeHints: {
    normal:
      'Tapez tout le texte, avec la vitesse et le taux de réussite en direct et un clavier à l’écran.',
    game: 'Un jeu d’arcade\u00a0: effacez les mots qui tombent avant qu’ils ne touchent le sol.',
  },
  stats: {
    wpm: 'MPM',
    errors: 'Erreurs',
    characters: 'Caractères',
    score: 'Score',
    level: 'Niveau',
    lives: 'Vies',
    combo: 'Combo',
  },
  session: {
    ieltsGoal: 'IELTS sur ordinateur, épreuve écrite\u00a0: visez au moins {count} MPM',
    startHint:
      'Commencez à taper dès que vous le souhaitez. Le chronomètre démarre à la première touche.',
    imeHint:
      'Une méthode de saisie compose du texte. Passez à la saisie en anglais pour continuer\u00a0; le chronomètre est en pause.',
    focusHint: 'Cliquez ou touchez ici pour continuer à taper.',
    paused: 'En pause',
    pausedHint: 'Appuyez sur Échap ou choisissez «\u00a0Reprendre\u00a0» pour continuer.',
    resume: 'Reprendre',
    finish: 'Terminer',
    shortened: 'Ce texte est long\u00a0: cet essai utilise ses {count} premiers caractères.',
    invalidLink:
      'Ce lien d’entraînement à la frappe est incomplet. Revenez en arrière et choisissez quoi taper.',
    emptyErrors:
      'Votre carnet d’erreurs ne contient encore aucun mot. Les mots que vous ratez à l’entraînement y sont rassemblés.',
    emptyCustom: 'Aucun mot personnalisé à taper. Revenez en arrière et saisissez-en d’abord.',
    emptyText: 'Cette source ne contient rien qui puisse être tapé sur un clavier anglais.',
    textLabel: 'Texte à taper',
    inputLabel: 'Zone de frappe',
  },
  game: {
    rules:
      'Tapez les lettres d’un mot qui tombe pour l’effacer. Chaque mot qui touche le sol vous coûte l’une de vos {lives} vies. Tous les {words} mots effacés, la pluie accélère, et les séries sans faute augmentent votre multiplicateur de points.',
    field: 'Mots qui tombent',
    levelValue: 'Niveau {level}',
    multiplier: '×{count}',
    livesValue: 'Vies restantes\u00a0: {count}',
  },
  result: {
    titleNormal: 'Essai terminé',
    titleGame: 'Partie terminée',
    titleStopped: 'Partie interrompue',
    goalReached: 'Vous avez atteint l’objectif IELTS de {count} MPM.',
    goalMissing: 'Encore {missing} MPM pour atteindre l’objectif IELTS de {count} MPM.',
    saving: 'Enregistrement du résultat…',
    saved: 'Résultat enregistré dans votre historique.',
    notSaved: 'Rien n’a été tapé, cet essai n’a donc pas été enregistré.',
    again: 'Recommencer',
  },
  history: {
    wpm: '{count} MPM',
    score: 'Points\u00a0: {count}',
    noValue: '—',
  },
};
