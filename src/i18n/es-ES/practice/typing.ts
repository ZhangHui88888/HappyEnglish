export default {
  title: 'Práctica de mecanografía',
  view: {
    subtitle:
      'Escribe palabras y textos de tu propio material de estudio para ganar velocidad sin perder precisión.',
    sourceTitle: 'Qué escribir',
    modeTitle: 'Modo',
    historyTitle: 'Últimas rondas',
    historyEmpty: 'Todavía no hay rondas de mecanografía. Las rondas terminadas aparecerán aquí.',
    historyBest: 'Mejor velocidad: {count} PPM',
    customLabel: 'Tus palabras',
    customPlaceholder:
      'Una palabra o expresión por línea. Se ignora el significado tras un tabulador o en chino.',
    customCount: 'Entradas: {count}',
    customKept: 'Se guarda en esta pestaña del navegador hasta que la cierres.',
  },
  sources: {
    errors: 'Palabras del cuaderno de errores',
    chapter: 'Capítulo de un libro de vocabulario',
    custom: 'Palabras propias',
    material: 'Material de escucha',
  },
  sourceHints: {
    errors: 'Hasta {count} palabras al azar de tu cuaderno de errores.',
    chapter: 'Las palabras de un capítulo, en el orden del libro.',
    custom: 'Palabras, expresiones o un texto corto que escribes tú.',
    material: 'Las frases de uno de tus materiales de escucha.',
  },
  modes: {
    normal: 'Normal',
    game: 'Lluvia de palabras',
  },
  modeHints: {
    normal:
      'Escribe todo el texto, con velocidad y precisión en tiempo real y un teclado en pantalla.',
    game: 'Un juego arcade: elimina las palabras que caen antes de que lleguen al suelo.',
  },
  stats: {
    wpm: 'PPM',
    errors: 'Errores',
    characters: 'Caracteres',
    score: 'Puntuación',
    level: 'Nivel',
    lives: 'Vidas',
    combo: 'Combo',
  },
  session: {
    ieltsGoal: 'IELTS por ordenador, prueba escrita: apunta a {count} PPM o más',
    startHint: 'Empieza a escribir cuando quieras. El cronómetro arranca con la primera tecla.',
    imeHint:
      'Un método de entrada está componiendo texto. Cambia a la entrada en inglés para seguir; el cronómetro está en pausa.',
    focusHint: 'Haz clic o toca aquí para seguir escribiendo.',
    paused: 'En pausa',
    pausedHint: 'Pulsa Esc o elige «Reanudar» para continuar.',
    resume: 'Reanudar',
    finish: 'Terminar',
    shortened: 'Este texto es largo, así que esta ronda usa sus primeros {count} caracteres.',
    invalidLink: 'Este enlace de mecanografía está incompleto. Vuelve atrás y elige qué escribir.',
    emptyErrors:
      'Tu cuaderno de errores aún no tiene palabras. Ahí se reúnen las palabras que fallas al practicar.',
    emptyCustom: 'No hay palabras propias para escribir. Vuelve atrás e introduce algunas primero.',
    emptyText: 'Esta fuente no tiene nada que se pueda escribir con un teclado inglés.',
    textLabel: 'Texto para escribir',
    inputLabel: 'Campo de escritura',
  },
  game: {
    rules:
      'Escribe las letras de una palabra que cae para eliminarla. Cada palabra que llega al suelo te cuesta una de tus {lives} vidas. Cada {words} palabras eliminadas la lluvia se acelera, y las series sin fallos aumentan tu multiplicador de puntos.',
    field: 'Palabras que caen',
    levelValue: 'Nivel {level}',
    multiplier: '×{count}',
    livesValue: 'Vidas restantes: {count}',
  },
  result: {
    titleNormal: 'Ronda completada',
    titleGame: 'Fin de la partida',
    titleStopped: 'Partida interrumpida',
    goalReached: 'Has alcanzado el objetivo IELTS de {count} PPM.',
    goalMissing: 'Te faltan {missing} PPM para el objetivo IELTS de {count} PPM.',
    saving: 'Guardando el resultado…',
    saved: 'Resultado guardado en tu historial.',
    notSaved: 'No se ha escrito nada, así que esta ronda no se ha guardado.',
    again: 'Otra vez',
  },
  history: {
    wpm: '{count} PPM',
    score: 'Puntos: {count}',
    noValue: '—',
  },
};
