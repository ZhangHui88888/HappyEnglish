export default {
  title: 'Sesión de escucha',
  modes: {
    marking: 'Marcado',
    dictation: 'Dictado de frases',
    playback: 'Reproducción de audio',
  },
  scopes: {
    review: 'Repaso',
    errors: 'Frases con errores',
  },
  progress: '{current} / {total}',
  sentenceNumber: 'Frase {n}',
  fromMaterial: 'De «{title}»',
  backToListening: 'Volver a la escucha intensiva',
  empty: {
    review:
      'No hay nada que repasar: ninguna frase está marcada como dudosa o perdida y todos los dictados son perfectos.',
    errors: 'No hay frases con errores. Haz primero algunos dictados.',
  },
  toolbar: {
    options: 'Opciones de escucha',
    report: 'Informe',
  },
  options: {
    slowSpeed: 'Velocidad lenta',
    autoPlay: 'Reproducir cada frase automáticamente',
  },
  audio: {
    slow: 'Despacio',
    stop: 'Detener',
  },
  source: {
    show: 'Mostrar el texto original',
    hide: 'Ocultar el texto original',
  },
  marking: {
    prompt: 'Escucha y luego indica cuánto has entendido.',
    ratingGroup: '¿Cuánto has entendido?',
    hints: {
      understood: 'El 80\u00a0% o más',
      fuzzy: 'Solo una parte',
      lost: 'Poco o nada',
    },
    lastRating: 'La última vez: {rating}',
  },
  dictation: {
    prompt: 'Escribe la frase que oyes.',
    placeholder: 'Escribe lo que oyes…',
    keyHint: 'Intro envía · Mayús+Intro añade una línea',
    imeHint:
      'Tu método de entrada todavía está componiendo texto. Intro y los atajos esperarán a que termines.',
    names: 'Nombres de esta frase (no puntúan):',
    score: 'Palabras correctas: {matched} de {total}',
    accept: 'Contar como correcta',
    accepted: 'Contada como correcta',
    tryAgain: 'Intentar de nuevo',
    expected: 'debería ser: {word}',
    status: {
      match: 'Correcta',
      wrong: 'Palabra incorrecta',
      missing: 'Falta',
      extra: 'Sobra',
      given: 'Dada, no puntúa',
    },
  },
  playback: {
    list: 'Frases',
    jump: 'Reproducir desde la frase {n}',
    loopOne: 'Repetir la frase',
    showEnglish: 'Mostrar el inglés',
    hideEnglish: 'Ocultar el inglés',
  },
  report: {
    title: 'Informe',
    finished: 'Has llegado al final de esta sesión.',
    unrated: 'Sin marcar',
    averageAccuracy: 'Precisión media del dictado',
    noDictation: 'Aún no hay dictados',
    reviewTitle: 'Frases dudosas, perdidas o con fallos',
    reviewEmpty: 'No queda nada que repasar. ¡Bien hecho!',
    dictationScore: 'Dictado {percent}\u00a0%',
    practiceAgain: 'Practicar estas otra vez',
    saveFailed: 'No se ha podido guardar tu tiempo de estudio.',
  },
};
