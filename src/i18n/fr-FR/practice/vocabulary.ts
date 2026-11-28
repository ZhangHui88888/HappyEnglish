export default {
  title: 'Vocabulaire de lecture',
  card: {
    loading: 'Lecture du dictionnaire local…',
    notFound:
      'Ce mot ne figure pas dans le dictionnaire local\u00a0: aucune définition n’est devinée.',
    ielts: 'IELTS',
    uk: 'UK',
    us: 'US',
    playUk: 'Écouter la prononciation britannique de {word}',
    playUs: 'Écouter la prononciation américaine de {word}',
    sourceText: 'Texte d’origine correspondant',
    audioMissing: 'La prononciation n’a pas encore été générée',
    audioPreparing: 'Certaines prononciations sont en préparation',
    audioFailed: 'Certaines prononciations n’ont pas pu être générées',
    markKnownHint:
      'Le marquage «\u00a0connu\u00a0» s’applique à ce mot dans tous les carnets de vocabulaire',
    knownHint:
      'Appliqué à tous les carnets de vocabulaire\u00a0; ce mot n’est plus surligné pendant la lecture',
    pendingHint:
      'Pas encore synchronisé avec le serveur local\u00a0; d’ici là, la modification ne s’applique que dans ce navigateur.',
    storageError:
      'Le stockage du navigateur est indisponible\u00a0: cette modification n’a pas pu être enregistrée dans ce navigateur.',
  },
  page: {
    heading: 'Mon vocabulaire',
    intro: 'Faites de chaque mot rencontré en lisant un mot que vous gardez.',
    totalLabel: 'Mots de la liste',
    overview: {
      label: 'Progression',
      learning: 'À apprendre',
      mastered: 'Connus',
      progress: 'Mots connus',
      progressLabel: 'Part des mots connus',
      progressHint: 'Chaque mot connu rend la lecture un peu plus facile.',
    },
    lists: {
      title: 'Listes surlignées',
      hint: 'Choisissez les listes de mots surlignées pendant la lecture\u00a0; les mots connus sont ignorés.',
      toggle: 'Surligner {list} pendant la lecture',
    },
    groups: {
      label: 'État d’apprentissage',
      learning: 'À apprendre ({count})',
      mastered: 'Connus ({count})',
    },
    search: {
      label: 'Rechercher dans la liste',
      placeholder: 'Rechercher un mot ou un sens en chinois',
    },
    empty: {
      learning: 'Il n’y a plus de mots à apprendre dans cette liste.',
      mastered:
        'Aucun mot connu pour l’instant. Marquez des mots comme connus dans «\u00a0À apprendre\u00a0».',
    },
    clearSearch: 'Effacer la recherche',
    relearn: 'Réapprendre',
    entryAction: '{action}\u00a0: {word}',
    pagination: {
      label: 'Pages de la liste de mots',
      previous: 'Page précédente',
      next: 'Page suivante',
      status: '{page} / {pages} · {words}',
    },
    footnote:
      'L’état de maîtrise s’applique à toutes les listes de mots et à tous les livres, et il est enregistré sur votre serveur local.',
  },
};
