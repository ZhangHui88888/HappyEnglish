export default {
  title: 'Escuta intensiva',
  library: {
    title: 'Materiais de escuta',
    subtitle:
      'Ouça frase por frase: marque quanto você entendeu, escreva as frases ou reproduza o texto inteiro.',
  },
  actions: {
    fromChapter: 'De um capítulo de romance',
    customText: 'Texto próprio',
    rename: 'Renomear “{title}”',
    delete: 'Excluir “{title}”',
    reviewWeak: 'Praticar frases em dúvida e perdidas ({count})',
    dismiss: 'Fechar aviso',
  },
  modes: {
    marking: 'Marcação',
    dictation: 'Ditado de frases',
    playback: 'Reprodução de áudio',
  },
  sources: {
    chapter: 'Capítulo de romance',
    custom: 'Texto próprio',
    story: 'História com IA',
  },
  card: {
    lastStudied: 'Último estudo: {date}',
    notStudied: 'Ainda não estudado',
    unrated: 'Sem marcação',
    dictation: 'Ditado: {dictated} de {total} · taxa de acerto média {accuracy}',
    noDictation: 'Nenhum ditado de frase ainda',
    openMode: '{mode}: {title}',
  },
  empty: {
    title: 'Ainda não há materiais de escuta',
    text: 'Você pode adicionar seu primeiro material de duas formas.',
    chapter:
      'Importe um capítulo de um dos seus romances que tenha texto em inglês. O texto original continua disponível ao lado de cada frase.',
    custom:
      'Cole qualquer texto em inglês, como uma notícia ou um roteiro, e pratique frase por frase.',
  },
  chapterDialog: {
    title: 'Importar um capítulo de romance',
    hint: 'Só aparecem capítulos com texto em inglês. Traduza um capítulo no leitor para que ele apareça aqui.',
    chapterCount: 'Capítulos com texto em inglês: {count}',
    noBooks:
      'Nenhum dos seus romances tem ainda um capítulo com texto em inglês. Traduza primeiro um capítulo no leitor.',
    allBooks: 'Todos os romances',
    paragraphCount: 'Parágrafos com texto em inglês: {count}',
    imported: 'Importado',
    import: 'Importar',
    importAgain: 'Importar de novo',
    importLabel: 'Importar: {title}',
    importAgainLabel: 'Importar de novo: {title}',
    noChapters: 'Este romance não tem nenhum capítulo com texto em inglês.',
  },
  customDialog: {
    title: 'Adicionar texto próprio',
    titlePlaceholder: 'Por exemplo: Notícias de 28 de novembro',
    textLabel: 'Texto em inglês',
    textPlaceholder: 'Cole o texto em inglês aqui. Uma linha em branco começa um novo parágrafo.',
    counter: '{count} / {max}',
    create: 'Adicionar material',
    textRequired: 'Cole um texto em inglês.',
    textTooLong: 'O texto tem mais de {max} caracteres. Encurte-o ou divida-o em dois materiais.',
    textNotEnglish: 'O texto não contém letras do alfabeto inglês. Cole um texto em inglês.',
  },
  renameDialog: {
    title: 'Renomear material',
  },
  titleField: {
    required: 'Digite um título.',
    tooLong: 'O título pode ter no máximo {max} caracteres.',
  },
  deleteDialog: {
    header: 'Excluir material',
    message:
      'Excluir “{title}”? As frases, marcações e resultados de ditado também serão excluídos. Não é possível desfazer.',
  },
  import: {
    importing: 'Importando “{title}”…',
    importingFromReader: 'Importando o capítulo que você estava lendo…',
    confirming:
      'O texto do capítulo mudou desde a importação. Escolha na caixa de diálogo se quer importá-lo de novo.',
    created: '“{title}” está pronto. Frases: {count}.',
    reused: '“{title}” já tinha sido importado. Seu progresso foi mantido.',
    replaced:
      '“{title}” agora usa o texto atual do capítulo. O progresso de escuta recomeça do zero.',
    declined:
      'O capítulo não foi importado de novo. O material mantém o texto antigo e seu progresso.',
    notTranslated:
      'A escuta intensiva usa o texto em inglês de um capítulo. Traduza este capítulo no leitor e abra a escuta intensiva de novo pela barra de ferramentas do leitor.',
    changedHeader: 'O texto do capítulo mudou',
    changedMessage:
      'Este capítulo foi alterado depois de ser importado. Importá-lo de novo substitui as frases e zera o progresso de escuta deste material.',
    replace: 'Importar de novo e zerar',
  },
  reader: {
    button: 'Escuta intensiva: praticar este capítulo',
  },
  mistakes: {
    title: 'Frases com erros',
    subtitle: 'Frases cujo último ditado teve erros. Um ditado perfeito tira a frase desta lista.',
    practiceAll: 'Praticar estas frases',
    removeSelected: 'Remover selecionadas ({count})',
    selectAll: 'Selecionar todas nesta página',
    selectSentence: 'Selecionar a frase {ordinal} de “{material}”',
    lastInput: 'Você digitou: {input}',
    emptyInput: 'Nada foi digitado',
    lastAccuracy: 'Taxa de acerto {value}',
    empty: 'Nenhuma frase com erros. As frases com erros no ditado aparecem aqui.',
    removeHeader: 'Remover do caderno de erros',
    removeMessage:
      'Remover as frases selecionadas ({count}) do caderno de erros? Uma frase volta se o ditado dela tiver erros de novo.',
    removed: 'Frases removidas do caderno de erros: {count}.',
  },
  picker: {
    label: 'Material de escuta',
    placeholder: 'Escolha um material de escuta',
    filter: 'Filtrar materiais',
    empty: 'Ainda não há materiais de escuta. Adicione um em “Escuta intensiva”.',
  },
};
