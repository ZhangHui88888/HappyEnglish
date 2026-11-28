export default {
  title: 'Test de vocabulaire',
  kinds: {
    listening: 'Vocabulaire à l’écoute',
    reading: 'Vocabulaire à la lecture',
  },
  kindHints: {
    listening: 'Vous entendez chaque mot et choisissez son sens.',
    reading: 'Vous voyez chaque mot et choisissez son sens.',
  },
  overview: {
    latest: 'Dernière estimation',
    testedOn: 'Testé le {date}',
    notTested: 'Pas encore testé',
    start: 'Commencer le test',
    resume: 'Reprendre',
    unfinished: 'Test inachevé du {date}',
    answered: 'Réponses\u00a0: {count} sur {total}',
    restartHeader: 'Recommencer le test\u00a0?',
    restartMessage:
      'Réponses données\u00a0: {count} sur {total}. Recommencer efface ces réponses et reprend à la question 1 avec les mêmes mots.',
  },
  explainer: {
    title: 'Comment l’estimation est calculée',
    sample:
      'Le test couvre les {words} mots anglais les plus fréquents, répartis en {bands} tranches de {size} mots. Dans chaque tranche, {perBand} mots sont tirés au hasard, soit {questions} questions au total.',
    score:
      'Dans chaque tranche, la part des mots que vous connaissez est multipliée par {size}. La somme, arrondie à la centaine, donne votre vocabulaire estimé.',
    kinds:
      'Le test à l’écoute mesure les mots que vous reconnaissez à l’oral, le test à la lecture ceux que vous reconnaissez à l’écrit.',
    honest:
      'Choisissez «\u00a0Je ne sais pas\u00a0» plutôt que de deviner\u00a0: les réponses trouvées par chance gonflent l’estimation.',
  },
  history: {
    title: 'Tests terminés',
    empty: 'Aucun test terminé pour l’instant. Vos résultats apparaîtront ici.',
    score: 'Bonnes réponses\u00a0: {correct} / {total}',
  },
  session: {
    question: 'Question {n} sur {total}',
    readPrompt: 'Que signifie ce mot\u00a0?',
    listenPrompt: 'Écoutez le mot. Que signifie-t-il\u00a0?',
    dontKnow: 'Je ne sais pas',
    ttsHint:
      'Vous pouvez plutôt passer le test de vocabulaire à la lecture, qui ne demande pas de son.',
    allAnswered: 'Toutes les questions ont une réponse. Rendez le test pour voir votre résultat.',
    submit: 'Rendre le test',
    newTest: 'Commencer un nouveau test',
  },
  result: {
    estimate: 'Vocabulaire estimé',
    score: 'Mots connus\u00a0: {correct} sur {total}',
    chartTitle: 'Mots connus par tranche de fréquence',
    band: 'Mots {from} à {to}\u00a0: {correct} sur {asked} connus',
    axis: 'Rang de fréquence\u00a0: les mots les plus courants sont à gauche.',
    missedTitle: 'Mots que vous ne connaissiez pas',
    noMissed: 'Vous connaissiez tous les mots de ce test.',
    missedLater:
      'La liste des mots inconnus reste sur l’appareil où vous avez passé le test, jusqu’à ce que vous l’ajoutiez aux mots enregistrés ou la supprimiez.',
    saveAll: 'Tout ajouter aux mots enregistrés',
    saving: 'Enregistrement… {done} / {total}',
    allSaved: 'Tous les mots ({count}) figurent dans vos mots enregistrés.',
    partlySaved: 'Mots enregistrés\u00a0: {saved} sur {total}.',
    back: 'Retour au test de vocabulaire',
    dismiss: 'Supprimer la liste',
    playWord: 'Écouter «\u00a0{word}\u00a0»',
  },
};
