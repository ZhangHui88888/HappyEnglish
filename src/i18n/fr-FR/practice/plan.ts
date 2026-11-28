export default {
  title: 'Plan d’étude',
  intro:
    'Planifiez ce que vous travaillez chaque jour, cochez les tâches terminées et lancez-les directement d’ici.',
  actions: {
    generate: 'Générer un plan',
    addTask: 'Ajouter une tâche',
    backToToday: 'Revenir à aujourd’hui',
    previousMonth: 'Mois précédent',
    nextMonth: 'Mois suivant',
    moreActions: 'Autres actions pour «\u00a0{title}\u00a0»',
    saveAsTemplate: 'Enregistrer comme tâche fréquente',
    deletePlan: 'Supprimer tout le plan',
    useTemplate: 'Utiliser',
    deleteNamed: 'Supprimer «\u00a0{title}\u00a0»',
  },
  calendar: {
    daySummary: '{date}, tâches\u00a0: {count}, terminées\u00a0: {done}',
  },
  day: {
    empty: 'Aucune tâche ce jour-là.',
  },
  types: {
    vocabulary: 'Vocabulaire',
    review: 'Révision',
    listening: 'Écoute intensive',
    typing: 'Entraînement à la frappe',
    custom: 'Tâche personnalisée',
  },
  repeat: {
    once: 'Ce jour-là seulement',
    daily: 'Tous les jours',
    dailyUntil: 'Tous les jours jusqu’au {date}',
  },
  task: {
    generated: 'Plan généré',
    doneHint: 'Tous les chapitres ont été travaillés ce jour-là',
    chapters: 'Chapitres {list}',
    missingBook: 'Carnet de vocabulaire supprimé',
    missingMaterial: 'Support supprimé',
  },
  fields: {
    title: 'Nom de la tâche',
    type: 'Type',
    startDate: 'Date de début',
    repeat: 'Répétition',
    endDate: 'Date de fin',
    endDateHint: 'Facultatif. Laissez vide pour répéter sans fin.',
    chapters: 'Carnet de vocabulaire et chapitres',
    material: 'Support d’écoute',
    note: 'Note',
  },
  errors: {
    titleRequired: 'Saisissez un nom de tâche.',
    tooLong: '{max} caractères au maximum.',
    dateInvalid: 'Choisissez une date valide.',
    endBeforeStart: 'La date de fin ne peut pas précéder la date de début.',
    tooManyChapters: 'Choisissez au plus {max} chapitres.',
    bookRequired: 'Choisissez un carnet de vocabulaire.',
    chaptersPerDay: 'Saisissez un nombre entre {min} et {max}.',
    targetAfterStart: 'La date cible doit être postérieure à la date de début.',
  },
  dialog: {
    addTitle: 'Nouvelle tâche',
    editTitle: 'Modifier la tâche',
    fromTemplateTitle: 'Nouvelle tâche à partir d’une tâche fréquente',
  },
  templates: {
    title: 'Tâches fréquentes',
    subtitle:
      'Enregistrez les tâches que vous planifiez souvent et ajoutez-les en un clic à n’importe quel jour.',
    empty:
      'Aucune tâche fréquente pour l’instant. Choisissez «\u00a0Enregistrer comme tâche fréquente\u00a0» dans le menu d’une tâche ou dans la fenêtre de la tâche.',
    saved: 'Enregistrée comme tâche fréquente',
  },
  generator: {
    title: 'Générer un plan',
    intro: 'Répartissez les chapitres d’un carnet de vocabulaire sur les jours à venir.',
    chooseBook: 'Choisir un carnet de vocabulaire',
    startChapter: 'Chapitre de départ',
    startChapterAuto: 'Premier chapitre pas encore travaillé',
    pace: 'Rythme',
    paces: {
      chapters: 'Chapitres par jour',
      target: 'Date cible',
    },
    withReview: 'Ajouter aussi une tâche de révision quotidienne',
    previewTitle: 'Aperçu du plan',
    previewDays: 'Jours',
    previewChapters: 'Chapitres',
    previewLastDay: 'Dernier jour',
    allPractised:
      'Tous les chapitres de ce carnet ont déjà été travaillés. Choisissez le chapitre de départ.',
    noBooks:
      'Il n’y a pas encore de carnet de vocabulaire. Ajoutez-en d’abord un dans «\u00a0{section}\u00a0».',
    submit: 'Générer',
    taskTitle: '{book} — chapitres du jour',
    reviewTitle: 'Révision quotidienne',
    replaceHeader: 'Remplacer le plan existant\u00a0?',
    replaceMessage:
      'Ce carnet a déjà un plan généré avec des tâches le {date} ou après. Le remplacement supprime ces tâches avec leurs coches, et c’est irréversible. Voulez-vous les remplacer par le nouveau plan\u00a0?',
    replace: 'Remplacer',
    created: 'Plan créé du {from} au {to}.',
  },
  confirm: {
    deleteTaskHeader: 'Supprimer la tâche',
    deleteTaskMessage:
      'Supprimer «\u00a0{title}\u00a0»\u00a0? Elle disparaît de tous les jours prévus, avec ses coches.',
    deletePlanHeader: 'Supprimer le plan généré',
    deletePlanMessage:
      'Supprimer toutes les tâches du plan généré auquel appartient «\u00a0{title}\u00a0»\u00a0?',
    deleteTemplateHeader: 'Supprimer la tâche fréquente',
    deleteTemplateMessage: 'Supprimer la tâche fréquente «\u00a0{title}\u00a0»\u00a0?',
  },
};
