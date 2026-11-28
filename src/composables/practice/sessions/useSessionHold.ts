/**
 * Overlays above a running session (its practice settings, the word list, the toolbar menus)
 * hold the session's automatic moves while they are open. The session screen provides what a
 * hold does; an overlay shown anywhere else (a drill, the walkman) holds nothing.
 */
import { inject, provide, type InjectionKey, type Ref } from 'vue';

/** Holds the session while `held` is true; the hold ends with the caller's component. */
export type SessionHold = (held: Readonly<Ref<boolean>>) => void;

const SESSION_HOLD: InjectionKey<SessionHold> = Symbol('practice-session-hold');

/** For the session screen: how the overlays below it hold the session. */
export function provideSessionHold(hold: SessionHold): void {
  provide(SESSION_HOLD, hold);
}

/** For an overlay: holds the session behind it while `open` is true. */
export function useSessionHold(open: Readonly<Ref<boolean>>): void {
  inject(SESSION_HOLD, null)?.(open);
}
