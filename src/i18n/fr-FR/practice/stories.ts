export default {
  title: 'Histoires IA',
  listen: 'Écoute intensive',
  dictate: 'Dictée de phrases',
  writer: {
    title: 'Une histoire à partir de vos mots',
    subtitle:
      'Choisissez de {min} à {max} mots. L’IA écrit une courte histoire qui les utilise tous\u00a0; enregistrez-la pour l’écouter et vous entraîner à la dictée.',
    inputLabel: 'Mots à ajouter',
    inputPlaceholder: 'Saisissez des mots ou des expressions, séparés par des virgules',
    fromMistakes: 'Depuis le carnet d’erreurs',
    fromFavorites: 'Depuis les mots enregistrés',
    clear: 'Tout retirer',
    count: 'Mots\u00a0: {count} / {max}',
    needMore: 'Ajoutez au moins {min} mots pour écrire une histoire.',
    removeWord: 'Retirer «\u00a0{word}\u00a0»',
    rejected:
      'Seuls les mots et expressions en anglais peuvent être ajoutés. Non ajoutés\u00a0: {words}',
    overflow: 'Une histoire utilise au plus {max} mots. Non ajoutés\u00a0: {count}.',
    generate: 'Écrire l’histoire',
    regenerate: 'Écrire une nouvelle version',
    generating: 'Écriture de votre histoire',
    generateFailed: 'L’histoire n’a pas pu être écrite.',
    writtenBy: 'Écrite par {model}',
    save: 'Enregistrer comme support d’écoute',
    saveFailed: 'L’histoire n’a pas pu être enregistrée.',
    saved: 'Enregistrée dans «\u00a0Mes histoires\u00a0». Entraînez-vous dès maintenant\u00a0:',
  },
  text: {
    showChinese: 'Afficher le chinois',
    hideChinese: 'Masquer le chinois',
  },
  picker: {
    errorsTitle: 'Mots du carnet d’erreurs',
    favoritesTitle: 'Mots enregistrés',
    filter: 'Filtrer les mots',
    capacity: 'Mots que vous pouvez encore ajouter\u00a0: {count}',
    partial: 'Affichage des {shown} mots les plus récents sur {total}.',
    errorsEmpty: 'Votre carnet d’erreurs est vide.',
    favoritesEmpty: 'Vous n’avez encore enregistré aucun mot.',
    allTaken: 'Tous ces mots sont déjà dans votre liste.',
    add: 'Ajouter ({count})',
  },
  list: {
    title: 'Mes histoires',
    subtitle: 'Chaque histoire enregistrée est aussi un support d’écoute.',
    empty: 'Aucune histoire enregistrée pour l’instant. Écrivez la première ci-dessus.',
    read: 'Lire',
    hide: 'Masquer le texte',
    rebuild: 'Recréer le support d’écoute',
    rebuildFailed: 'Le support d’écoute n’a pas pu être recréé.',
    materialMissing: 'Son support d’écoute a été supprimé.',
    deleteTitle: 'Supprimer l’histoire',
    deleteMessage:
      'Supprimer «\u00a0{title}\u00a0»\u00a0? Le support d’écoute et votre progression d’écoute sont conservés.',
    deleteFailed: 'L’histoire n’a pas pu être supprimée.',
  },
  examples: {
    title: 'Exemples IA',
    subtitle:
      'Écrit un exemple pour chaque mot d’un chapitre qui n’en a pas encore, {size} mots par requête.',
    choose: 'Choisissez un carnet de vocabulaire et un chapitre.',
    missing: 'Mots sans exemple dans {chapter}\u00a0: {count} / {total}',
    complete: 'Chaque mot de {chapter} a déjà un exemple.',
    generate: 'Écrire les exemples',
    progress: 'Lot {batch} sur {batches} · {done} / {total} mots',
    error: 'L’écriture des exemples s’est arrêtée à cause d’une erreur.',
    result: {
      done: 'Exemples enregistrés\u00a0: {saved}. Mots sans exemple utilisable\u00a0: {skipped}.',
      cancelled: 'Arrêté. Exemples enregistrés avant l’arrêt\u00a0: {saved}.',
      failed: 'Exemples enregistrés avant l’erreur\u00a0: {saved}.',
    },
  },
  activity: {
    waiting: 'En attente du modèle…',
    receiving: 'Caractères reçus\u00a0: {count}',
  },
  aiErrors: {
    setup:
      'Le modèle IA n’est pas prêt\u00a0: il est désactivé, ou sa clé API ou son nom de modèle manque. Vérifiez-le dans la page «\u00a0Modèles IA\u00a0».',
    auth: 'Le service IA a refusé la requête. Vérifiez la clé API dans la page «\u00a0Modèles IA\u00a0».',
    busy: 'Le service IA est surchargé ou votre quota est épuisé. Patientez un instant, puis réessayez.',
    connection:
      'Impossible de joindre le service IA. Vérifiez votre réseau, les paramètres de proxy et l’adresse du modèle.',
    format:
      'La réponse du modèle reste inutilisable, même après plusieurs corrections. Réessayez ou choisissez un autre modèle.',
    service:
      'Le service IA a signalé une erreur. Les détails se trouvent dans «\u00a0Détails du raisonnement IA\u00a0».',
    unknown:
      'La requête IA a échoué. Les détails se trouvent dans «\u00a0Détails du raisonnement IA\u00a0».',
  },
};
