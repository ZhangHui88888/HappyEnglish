export default {
  title: 'Caderno de erros',
  tabs: {
    words: 'Palavras',
    sentences: 'Frases',
  },
  list: {
    search: 'Pesquisar palavras ou significados',
    clearSearch: 'Limpar pesquisa',
    selectAll: 'Selecionar tudo',
    selectWord: 'Selecionar “{word}”',
    idle: 'Selecione palavras para praticar ou remover, ou entre {min} e {max} delas para escrever uma história com IA.',
    selected: 'Selecionadas: {count}',
    practiceSelected: 'Praticar seleção ({count})',
    remove: 'Remover ({count})',
    story: 'História com IA',
    storyRange: 'Uma história com IA usa entre {min} e {max} palavras (selecionadas: {count}).',
    selectionLimit:
      'No máximo {max} palavras podem ser praticadas ou removidas de uma vez (selecionadas: {count}).',
    showing: 'Mostrando {shown} de {total}',
    loadMore: 'Carregar mais',
    yesterday: 'Ontem',
  },
  words: {
    practiceAll: 'Praticar todos os resultados ({count})',
    practiceCap:
      'Uma sessão tem no máximo {max} palavras, então seus erros mais recentes são praticados.',
    typing: 'Prática de digitação',
    empty: 'Ainda não há erros. As palavras que você errar nas práticas ficam reunidas aqui.',
    browseBooks: 'Escolher um livro de vocabulário',
    removeHeader: 'Remover do caderno de erros',
    removeMessage:
      'Remover as palavras selecionadas ({count}) do caderno de erros? O histórico de prática é mantido.',
    removed: 'Removidas do caderno de erros: {count}.',
    wrongCount: 'Erros: {count}',
  },
  filters: {
    toggle: 'Filtros',
    toggleActive: 'Filtros ({count})',
    clear: 'Limpar filtros',
    mode: 'Último erro no modo',
    anyMode: 'Qualquer modo',
    minWrong: 'Mínimo de erros',
    anyCount: 'Sem mínimo',
    minWrongValue: '{count} vezes ou mais',
    from: 'De',
    to: 'Até',
    bookChapter: 'Livro de vocabulário e capítulo',
  },
  favorites: {
    practiceAll: 'Praticar todas as palavras salvas',
    empty:
      'Você ainda não salvou palavras. Salve palavras durante a prática ou pelo cartão de palavra do leitor.',
    savedOn: 'Salva em {date}',
    removeHeader: 'Remover das palavras salvas',
    removeMessage: 'Remover as palavras selecionadas ({count}) das suas palavras salvas?',
    removed: 'Removidas das palavras salvas: {count}.',
  },
  mastery: {
    intro:
      'Longo prazo: palavras que você marcou como conhecidas ou lembrou em revisões bem espaçadas. Curto prazo: palavras que você escreveu certo pelo menos duas vezes seguidas.',
    vocabTest: 'Fazer o teste de vocabulário',
    emptyMastered:
      'Ainda não há palavras de longo prazo. Marque palavras como conhecidas ou revise até fixá-las.',
    emptyFamiliar:
      'Ainda não há palavras de curto prazo. Escreva uma palavra certo duas vezes seguidas e ela aparecerá aqui.',
    masteredOn: 'Conhecida desde {date}',
    streak: '{count} acertos seguidos',
    unmark: 'Desmarcar como conhecida',
    unmarkLabel: 'Desmarcar “{word}” como conhecida',
    unmarkMessage: '“{word}” sai da lista de longo prazo e pode voltar a aparecer nas práticas.',
    unmarked: '“{word}” não está mais marcada como conhecida.',
  },
};
