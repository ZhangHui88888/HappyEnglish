export default {
  title: 'Exercices d’écoute',
  intro:
    'De courts exercices générés automatiquement sur les détails que demandent les tests d’écoute\u00a0: nombres, dates, codes et noms épelés. Écoutez, tapez ce que vous entendez, puis comparez.',
  types: {
    numbers: {
      name: 'Nombres et argent',
      description: '-teen ou -ty, grands nombres, décimaux, prix et pourcentages.',
    },
    dates: {
      name: 'Dates et heures',
      description: 'Jours et mois sous leurs formes orales, années et heures.',
    },
    codes: {
      name: 'Numéros de téléphone et codes',
      description:
        'Groupes de chiffres lus avec «\u00a0double\u00a0» et «\u00a0oh\u00a0», codes postaux et références de réservation.',
    },
    names: {
      name: 'Noms épelés',
      description: 'Noms de famille, noms de lieux et mots difficiles, lettre par lettre.',
    },
  },
  hints: {
    number: 'Nombre',
    decimal: 'Nombre décimal',
    price: 'Prix',
    percentage: 'Pourcentage',
    date: 'Date',
    year: 'Année',
    time: 'Heure',
    phone: 'Numéro de téléphone',
    postcode: 'Code postal',
    reference: 'Référence',
    surname: 'Nom de famille',
    place: 'Nom de lieu',
    word: 'Mot',
  },
  view: {
    choose: 'Choisir un exercice',
    count: 'Questions par exercice',
    youHear: 'Vous entendez',
    youWrite: 'Vous écrivez',
    startType: 'Commencer\u00a0: {name}',
    recent: 'Exercices récents',
    recentEmpty:
      'Aucun exercice terminé pour l’instant. Choisissez-en un ci-dessus pour commencer.',
    score: 'Bonnes réponses\u00a0: {correct} sur {total}',
    again: 'Refaire',
  },
  session: {
    placeholder: 'Tapez ce que vous entendez',
    dontKnow: 'Je ne sais pas',
    imeHint:
      'La méthode de saisie compose encore du texte. Terminez la saisie ou passez au clavier anglais avant de répondre.',
    youHeard: 'Ce qui a été dit',
    alsoAccepted: 'Également accepté\u00a0: {forms}',
    skipped: 'Passé',
    noAnswer: 'Pas de réponse',
    complete: 'Exercice terminé',
    review: 'Questions à revoir',
    allRight: 'Tout est juste. Bravo\u00a0!',
    newDrill: 'Nouvel exercice',
    practiceMissed: 'Retravailler ces questions',
    backToDrills: 'Retour aux exercices',
    saving: 'Enregistrement du résultat…',
    saved: 'Résultat enregistré',
    leaveTitle: 'Quitter cet exercice\u00a0?',
    leaveMessage: 'Vos réponses jusqu’ici ne seront pas enregistrées.',
    leave: 'Quitter',
    unknown: 'Cet exercice n’existe pas.',
  },
};
