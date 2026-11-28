export default {
  title: 'Écoute intensive',
  library: {
    title: 'Supports d’écoute',
    subtitle:
      'Écoutez phrase par phrase\u00a0: indiquez ce que vous avez compris, écrivez les phrases ou écoutez le texte en entier.',
  },
  actions: {
    fromChapter: 'Depuis un chapitre de roman',
    customText: 'Texte personnalisé',
    rename: 'Renommer «\u00a0{title}\u00a0»',
    delete: 'Supprimer «\u00a0{title}\u00a0»',
    reviewWeak: 'Travailler les phrases floues et perdues ({count})',
    dismiss: 'Fermer le message',
  },
  modes: {
    marking: 'Évaluation',
    dictation: 'Dictée de phrases',
    playback: 'Lecture audio',
  },
  sources: {
    chapter: 'Chapitre de roman',
    custom: 'Texte personnalisé',
    story: 'Histoire IA',
  },
  card: {
    lastStudied: 'Dernière séance\u00a0: {date}',
    notStudied: 'Pas encore étudié',
    unrated: 'Non évaluées',
    dictation: 'Dictée\u00a0: {dictated} sur {total} · taux de réussite moyen {accuracy}',
    noDictation: 'Aucune dictée de phrase pour l’instant',
    openMode: '{mode}\u00a0: {title}',
  },
  empty: {
    title: 'Aucun support d’écoute pour l’instant',
    text: 'Vous pouvez ajouter votre premier support de deux façons.',
    chapter:
      'Importez un chapitre de l’un de vos romans qui possède un texte anglais. Le texte d’origine reste disponible à côté de chaque phrase.',
    custom:
      'Collez n’importe quel texte anglais, par exemple un article de presse ou un script, et travaillez-le phrase par phrase.',
  },
  chapterDialog: {
    title: 'Importer un chapitre de roman',
    hint: 'Seuls les chapitres avec un texte anglais sont listés. Traduisez un chapitre dans le lecteur pour qu’il apparaisse ici.',
    chapterCount: 'Chapitres avec texte anglais\u00a0: {count}',
    noBooks:
      'Aucun de vos romans n’a encore de chapitre avec un texte anglais. Traduisez d’abord un chapitre dans le lecteur.',
    allBooks: 'Tous les romans',
    paragraphCount: 'Paragraphes avec texte anglais\u00a0: {count}',
    imported: 'Importé',
    import: 'Importer',
    importAgain: 'Importer à nouveau',
    importLabel: 'Importer\u00a0: {title}',
    importAgainLabel: 'Importer à nouveau\u00a0: {title}',
    noChapters: 'Ce roman n’a aucun chapitre avec un texte anglais.',
  },
  customDialog: {
    title: 'Ajouter un texte personnalisé',
    titlePlaceholder: 'Par exemple\u00a0: Actualités du 28 novembre',
    textLabel: 'Texte anglais',
    textPlaceholder: 'Collez le texte anglais ici. Une ligne vide commence un nouveau paragraphe.',
    counter: '{count} / {max}',
    create: 'Ajouter le support',
    textRequired: 'Collez un texte anglais.',
    textTooLong:
      'Le texte dépasse {max} caractères. Raccourcissez-le ou répartissez-le sur deux supports.',
    textNotEnglish:
      'Le texte ne contient aucune lettre de l’alphabet anglais. Collez un texte anglais.',
  },
  renameDialog: {
    title: 'Renommer le support',
  },
  titleField: {
    required: 'Saisissez un titre.',
    tooLong: 'Le titre ne peut pas dépasser {max} caractères.',
  },
  deleteDialog: {
    header: 'Supprimer le support',
    message:
      'Supprimer «\u00a0{title}\u00a0»\u00a0? Ses phrases, évaluations et résultats de dictée seront aussi supprimés. Cette action est irréversible.',
  },
  import: {
    importing: 'Import de «\u00a0{title}\u00a0»…',
    importingFromReader: 'Import du chapitre que vous lisiez…',
    confirming:
      'Le texte du chapitre a changé depuis son import. Choisissez dans la boîte de dialogue s’il faut l’importer à nouveau.',
    created: '«\u00a0{title}\u00a0» est prêt. Phrases\u00a0: {count}.',
    reused: '«\u00a0{title}\u00a0» a déjà été importé. Votre progression est conservée.',
    replaced:
      '«\u00a0{title}\u00a0» utilise maintenant le texte actuel du chapitre. La progression d’écoute repart de zéro.',
    declined:
      'Le chapitre n’a pas été réimporté. Le support garde l’ancien texte et votre progression.',
    notTranslated:
      'L’écoute intensive utilise le texte anglais d’un chapitre. Traduisez ce chapitre dans le lecteur, puis rouvrez l’écoute intensive depuis la barre d’outils du lecteur.',
    changedHeader: 'Le texte du chapitre a changé',
    changedMessage:
      'Ce chapitre a été modifié après son import. Le réimporter remplace les phrases et remet à zéro la progression d’écoute de ce support.',
    replace: 'Réimporter et remettre à zéro',
  },
  reader: {
    button: 'Écoute intensive\u00a0: travailler ce chapitre',
  },
  mistakes: {
    title: 'Phrases avec erreurs',
    subtitle:
      'Phrases dont la dernière dictée comportait des erreurs. Une dictée parfaite retire la phrase de cette liste.',
    practiceAll: 'Travailler ces phrases',
    removeSelected: 'Retirer la sélection ({count})',
    selectAll: 'Tout sélectionner sur cette page',
    selectSentence: 'Sélectionner la phrase {ordinal} de «\u00a0{material}\u00a0»',
    lastInput: 'Votre saisie\u00a0: {input}',
    emptyInput: 'Rien n’a été saisi',
    lastAccuracy: 'Taux de réussite {value}',
    empty:
      'Aucune phrase avec erreurs. Les phrases dont la dictée comporte des erreurs apparaissent ici.',
    removeHeader: 'Retirer du carnet d’erreurs',
    removeMessage:
      'Retirer les phrases sélectionnées ({count}) du carnet d’erreurs\u00a0? Une phrase revient si sa dictée comporte de nouveau des erreurs.',
    removed: 'Phrases retirées du carnet d’erreurs\u00a0: {count}.',
  },
  picker: {
    label: 'Support d’écoute',
    placeholder: 'Choisir un support d’écoute',
    filter: 'Filtrer les supports',
    empty:
      'Aucun support d’écoute pour l’instant. Ajoutez-en un dans «\u00a0Écoute intensive\u00a0».',
  },
};
