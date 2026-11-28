import { defineBoot } from '#q-app/wrappers';
import PrimeVue from 'primevue/config';
import TsukuyomiPreset from 'src/theme/tsukuyomi-preset';
import ConfirmationService from 'primevue/confirmationservice';
import ToastService from 'primevue/toastservice';
import Tooltip from 'primevue/tooltip';

import 'primeicons/primeicons.css';

export default defineBoot(({ app }: any) => {
  app.use(PrimeVue, {
    theme: {
      preset: TsukuyomiPreset,
      options: {
        // A custom selector is nested as `selector { :root, :host { … } }` by @primeuix/styled and never
        // matches; the [CSS] template puts the dark variables straight on <html> (default: moonlit).
        darkModeSelector: 'html:not([data-appearance="book"]){[CSS]}',
        cssLayer: false,
      },
    },
    ripple: false,
  });
  app.use(ConfirmationService);
  app.use(ToastService);
  app.directive('tooltip', Tooltip);
});
