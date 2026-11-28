export default {
  title: 'Sessão de escuta',
  modes: {
    marking: 'Marcação',
    dictation: 'Ditado de frases',
    playback: 'Reprodução de áudio',
  },
  scopes: {
    review: 'Revisão',
    errors: 'Frases com erros',
  },
  progress: '{current} / {total}',
  sentenceNumber: 'Frase {n}',
  fromMaterial: 'De “{title}”',
  backToListening: 'Voltar à escuta intensiva',
  empty: {
    review:
      'Nada para revisar: nenhuma frase está marcada como em dúvida ou perdida, e todos os ditados estão perfeitos.',
    errors: 'Não há frases com erros. Faça alguns ditados primeiro.',
  },
  toolbar: {
    options: 'Opções de escuta',
    report: 'Relatório',
  },
  options: {
    slowSpeed: 'Velocidade lenta',
    autoPlay: 'Reproduzir cada frase automaticamente',
  },
  audio: {
    slow: 'Devagar',
    stop: 'Parar',
  },
  source: {
    show: 'Mostrar o texto original',
    hide: 'Ocultar o texto original',
  },
  marking: {
    prompt: 'Ouça e depois marque o quanto você entendeu.',
    ratingGroup: 'Quanto você entendeu?',
    hints: {
      understood: '80% ou mais',
      fuzzy: 'Só uma parte',
      lost: 'Pouco ou nada',
    },
    lastRating: 'Da última vez: {rating}',
  },
  dictation: {
    prompt: 'Digite a frase que você ouve.',
    placeholder: 'Digite o que você ouve…',
    keyHint: 'Enter envia · Shift+Enter quebra a linha',
    imeHint:
      'Seu método de entrada ainda está compondo o texto. Enter e os atalhos aguardam até você terminar.',
    names: 'Nomes nesta frase (sem pontuação):',
    score: 'Palavras certas: {matched} de {total}',
    accept: 'Contar como certa',
    accepted: 'Contada como certa',
    tryAgain: 'Tentar de novo',
    expected: 'deveria ser: {word}',
    status: {
      match: 'Certa',
      wrong: 'Palavra errada',
      missing: 'Faltando',
      extra: 'A mais',
      given: 'Fornecida, sem pontuação',
    },
  },
  playback: {
    list: 'Frases',
    jump: 'Reproduzir a partir da frase {n}',
    loopOne: 'Repetir a frase',
    showEnglish: 'Mostrar o inglês',
    hideEnglish: 'Ocultar o inglês',
  },
  report: {
    title: 'Relatório',
    finished: 'Você chegou ao fim desta sessão.',
    unrated: 'Sem marcação',
    averageAccuracy: 'Taxa de acerto média no ditado',
    noDictation: 'Nenhum ditado ainda',
    reviewTitle: 'Frases em dúvida, perdidas ou com erros',
    reviewEmpty: 'Nada mais para revisar. Muito bem!',
    dictationScore: 'Ditado {percent}%',
    practiceAgain: 'Praticar estas de novo',
    saveFailed: 'Não foi possível salvar seu tempo de estudo.',
  },
};
