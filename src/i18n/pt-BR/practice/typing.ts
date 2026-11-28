export default {
  title: 'Prática de digitação',
  view: {
    subtitle:
      'Digite palavras e textos do seu próprio material de estudo para ganhar velocidade sem perder precisão.',
    sourceTitle: 'O que digitar',
    modeTitle: 'Modo',
    historyTitle: 'Rodadas recentes',
    historyEmpty: 'Ainda não há rodadas de digitação. As rodadas concluídas aparecem aqui.',
    historyBest: 'Melhor velocidade: {count} PPM',
    customLabel: 'Suas palavras',
    customPlaceholder:
      'Uma palavra ou expressão por linha. O significado depois de uma tabulação ou em chinês é ignorado.',
    customCount: 'Itens: {count}',
    customKept: 'Fica salvo nesta aba do navegador até você fechá-la.',
  },
  sources: {
    errors: 'Palavras do caderno de erros',
    chapter: 'Capítulo de um livro de vocabulário',
    custom: 'Palavras próprias',
    material: 'Material de escuta',
  },
  sourceHints: {
    errors: 'Até {count} palavras aleatórias do seu caderno de erros.',
    chapter: 'As palavras de um capítulo, na ordem do livro.',
    custom: 'Palavras, expressões ou um texto curto digitados por você.',
    material: 'As frases de um dos seus materiais de escuta.',
  },
  modes: {
    normal: 'Normal',
    game: 'Chuva de palavras',
  },
  modeHints: {
    normal:
      'Digite o texto inteiro, com velocidade e taxa de acerto em tempo real e um teclado na tela.',
    game: 'Um jogo de arcade: elimine as palavras que caem antes que cheguem ao chão.',
  },
  stats: {
    wpm: 'PPM',
    errors: 'Erros',
    characters: 'Caracteres',
    score: 'Pontuação',
    level: 'Nível',
    lives: 'Vidas',
    combo: 'Combo',
  },
  session: {
    ieltsGoal: 'IELTS no computador, prova escrita: tente chegar a {count} PPM ou mais',
    startHint: 'Comece a digitar quando quiser. O cronômetro começa na primeira tecla.',
    imeHint:
      'Um método de entrada está compondo texto. Mude para a entrada em inglês para continuar; o cronômetro está pausado.',
    focusHint: 'Clique ou toque aqui para continuar digitando.',
    paused: 'Pausado',
    pausedHint: 'Pressione Esc ou escolha “Retomar” para continuar.',
    resume: 'Retomar',
    finish: 'Encerrar',
    shortened: 'Este texto é longo, então esta rodada usa os primeiros {count} caracteres.',
    invalidLink: 'Este link de digitação está incompleto. Volte e escolha o que digitar.',
    emptyErrors:
      'Seu caderno de erros ainda não tem palavras. As palavras que você erra na prática ficam reunidas lá.',
    emptyCustom: 'Não há palavras próprias para digitar. Volte e insira algumas primeiro.',
    emptyText: 'Esta fonte não tem nada que possa ser digitado em um teclado inglês.',
    textLabel: 'Texto para digitar',
    inputLabel: 'Campo de digitação',
  },
  game: {
    rules:
      'Digite as letras de uma palavra que cai para eliminá-la. Cada palavra que chega ao chão custa uma das suas {lives} vidas. A cada {words} palavras eliminadas a chuva acelera, e sequências sem erros aumentam seu multiplicador de pontos.',
    field: 'Palavras caindo',
    levelValue: 'Nível {level}',
    multiplier: '×{count}',
    livesValue: 'Vidas restantes: {count}',
  },
  result: {
    titleNormal: 'Rodada concluída',
    titleGame: 'Fim de jogo',
    titleStopped: 'Partida interrompida',
    goalReached: 'Você atingiu a meta do IELTS de {count} PPM.',
    goalMissing: 'Faltam {missing} PPM para a meta do IELTS de {count} PPM.',
    saving: 'Salvando o resultado…',
    saved: 'Resultado salvo no seu histórico.',
    notSaved: 'Nada foi digitado, então esta rodada não foi salva.',
    again: 'De novo',
  },
  history: {
    wpm: '{count} PPM',
    score: 'Pontos: {count}',
    noValue: '—',
  },
};
