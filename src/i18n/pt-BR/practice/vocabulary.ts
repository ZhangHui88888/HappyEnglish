export default {
  title: 'Vocabulário de leitura',
  card: {
    loading: 'Lendo o dicionário local…',
    notFound: 'Esta palavra não está no dicionário local, então nenhum significado é inventado.',
    ielts: 'IELTS',
    uk: 'UK',
    us: 'US',
    playUk: 'Ouvir a pronúncia britânica de {word}',
    playUs: 'Ouvir a pronúncia americana de {word}',
    sourceText: 'Texto original correspondente',
    audioMissing: 'A pronúncia ainda não foi gerada',
    audioPreparing: 'Algumas pronúncias ainda estão sendo preparadas',
    audioFailed: 'Não foi possível gerar algumas pronúncias',
    markKnownHint: 'Marcar como conhecida vale para esta palavra em todos os livros de vocabulário',
    knownHint:
      'Aplicado em todos os livros de vocabulário; a palavra não é mais destacada durante a leitura',
    pendingHint:
      'Ainda não sincronizado com o servidor local; até lá, a alteração só vale neste navegador.',
    storageError:
      'O armazenamento do navegador não está disponível, então esta alteração não pôde ser salva neste navegador.',
  },
  page: {
    heading: 'Meu vocabulário',
    intro: 'Transforme cada palavra que você encontra na leitura em vocabulário que fica.',
    totalLabel: 'Palavras na lista',
    overview: {
      label: 'Progresso',
      learning: 'Para aprender',
      mastered: 'Conhecidas',
      progress: 'Conhecidas até agora',
      progressLabel: 'Proporção de palavras conhecidas',
      progressHint: 'Cada palavra que você conhece deixa a leitura um pouco mais fácil.',
    },
    lists: {
      title: 'Listas destacadas',
      hint: 'Escolha quais listas de palavras são destacadas durante a leitura; palavras conhecidas são ignoradas.',
      toggle: 'Destacar {list} durante a leitura',
    },
    groups: {
      label: 'Status de aprendizado',
      learning: 'Para aprender ({count})',
      mastered: 'Conhecidas ({count})',
    },
    search: {
      label: 'Pesquisar na lista',
      placeholder: 'Pesquisar palavras ou significados em chinês',
    },
    empty: {
      learning: 'Não há mais palavras para aprender nesta lista.',
      mastered:
        'Ainda não há palavras conhecidas. Marque palavras como conhecidas em “Para aprender”.',
    },
    clearSearch: 'Limpar pesquisa',
    relearn: 'Aprender de novo',
    entryAction: '{action}: {word}',
    pagination: {
      label: 'Páginas da lista de palavras',
      previous: 'Página anterior',
      next: 'Próxima página',
      status: '{page} / {pages} · {words}',
    },
    footnote:
      'O status de domínio vale para todas as listas de palavras e livros e fica salvo no seu servidor local.',
  },
};
