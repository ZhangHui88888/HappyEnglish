type Translate = (key: string, params?: Record<string, string>) => string;

export function getComponentLocale(t: Translate) {
  const label = (key: string) => t(`workbench.${key}`);
  return {
    accept: label('yes'),
    reject: label('no'),
    cancel: label('cancel'),
    choose: label('add'),
    upload: label('importData'),
    emptyMessage: label('noResults'),
    emptyFilterMessage: label('noResults'),
    emptySearchMessage: label('noResults'),
    emptySelectionMessage: label('notSet'),
    searchMessage: t('workbench.resultsCount', { count: '{0}' }),
    selectionMessage: t('workbench.selectedCount', { count: '{0}' }),
    aria: {
      trueLabel: label('yes'),
      falseLabel: label('no'),
      close: label('close'),
      previous: label('previousPage'),
      next: label('nextPage'),
      navigation: label('navigation'),
      firstPageLabel: label('firstPage'),
      lastPageLabel: label('lastPage'),
      prevPageLabel: label('previousPage'),
      nextPageLabel: label('nextPage'),
      pageLabel: t('workbench.pageNumber', { page: '{page}' }),
      jumpToPageDropdownLabel: label('catalog'),
      jumpToPageInputLabel: label('catalog'),
    },
  };
}
