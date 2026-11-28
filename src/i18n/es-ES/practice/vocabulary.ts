export default {
  title: 'Vocabulario de lectura',
  card: {
    loading: 'Leyendo el diccionario local…',
    notFound:
      'Esta palabra no está en el diccionario local, así que no se inventa ningún significado.',
    ielts: 'IELTS',
    uk: 'UK',
    us: 'US',
    playUk: 'Reproducir la pronunciación británica de {word}',
    playUs: 'Reproducir la pronunciación americana de {word}',
    sourceText: 'Texto original correspondiente',
    audioMissing: 'La pronunciación aún no se ha generado',
    audioPreparing: 'Algunas pronunciaciones se están preparando',
    audioFailed: 'No se han podido generar algunas pronunciaciones',
    markKnownHint:
      'Marcar como conocida se aplica a esta palabra en todos los libros de vocabulario',
    knownHint: 'Aplicado en todos los libros de vocabulario; ya no se resalta al leer',
    pendingHint:
      'Aún no se ha sincronizado con el servidor local; hasta entonces, el cambio solo se aplica en este navegador.',
    storageError:
      'El almacenamiento del navegador no está disponible, así que este cambio no se ha podido guardar en este navegador.',
  },
  page: {
    heading: 'Mi vocabulario',
    intro: 'Convierte cada palabra que encuentres al leer en vocabulario que conservas.',
    totalLabel: 'Palabras de la lista',
    overview: {
      label: 'Progreso',
      learning: 'Por aprender',
      mastered: 'Conocidas',
      progress: 'Conocidas hasta ahora',
      progressLabel: 'Proporción de palabras conocidas',
      progressHint: 'Cada palabra que conoces hace la lectura un poco más fácil.',
    },
    lists: {
      title: 'Listas resaltadas',
      hint: 'Elige qué listas de palabras se resaltan al leer; las palabras conocidas se omiten.',
      toggle: 'Resaltar {list} al leer',
    },
    groups: {
      label: 'Estado de aprendizaje',
      learning: 'Por aprender ({count})',
      mastered: 'Conocidas ({count})',
    },
    search: {
      label: 'Buscar en la lista',
      placeholder: 'Buscar palabras o significados en chino',
    },
    empty: {
      learning: 'No quedan palabras por aprender en esta lista.',
      mastered: 'Todavía no hay palabras conocidas. Márcalas como conocidas en «Por aprender».',
    },
    clearSearch: 'Borrar búsqueda',
    relearn: 'Volver a aprender',
    entryAction: '{action}: {word}',
    pagination: {
      label: 'Páginas de la lista de palabras',
      previous: 'Página anterior',
      next: 'Página siguiente',
      status: '{page} / {pages} · {words}',
    },
    footnote:
      'El estado de dominio se aplica a todas las listas de palabras y libros, y se guarda en tu servidor local.',
  },
};
