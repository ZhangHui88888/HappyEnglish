import { nextTick } from 'vue';

/** What can take the focus inside a field, in document order. */
const FOCUSABLE =
  'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex="0"]';

/**
 * After a save that `errors` blocked, moves the focus to the first invalid field of a plan
 * dialog (the `data-invalid` mark of `PlanFormField`): its control marked `aria-invalid`, else
 * the first control of the field (a picker). Waits for the error messages to render first.
 * Does nothing without errors.
 */
export async function focusFirstInvalid(
  root: HTMLElement | null,
  errors: Readonly<Record<string, unknown>>,
): Promise<void> {
  if (Object.keys(errors).length === 0) return;
  await nextTick();
  const field = root?.querySelector<HTMLElement>('[data-invalid="true"]');
  const control =
    field?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
    field?.querySelector<HTMLElement>(FOCUSABLE);
  control?.focus();
}
