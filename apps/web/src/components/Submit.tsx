'use client';
/**
 * A form's submit button that shows the form is working. Server actions here can
 * take a while (an analysis, a sandbox, a proposal); without this, a click looks
 * like nothing happened and people click again.
 *
 * While the form is pending every submit button in it is disabled; the one that
 * was pressed shows a spinner and, when given, `pending` text.
 */
import { useFormStatus } from 'react-dom';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { pending?: ReactNode };

export function Submit({ pending: pendingText, children, disabled, formAction, ...rest }: Props) {
  const status = useFormStatus();
  // With several buttons in one form (formAction), only the pressed one shows progress.
  const mine = status.pending && (!formAction || typeof formAction !== 'function' || status.action === formAction);
  return (
    <button
      type="submit"
      {...rest}
      {...(formAction ? { formAction } : {})}
      disabled={disabled || status.pending}
      aria-busy={mine || undefined}
      data-pending={mine || undefined}
    >
      {mine ? <span className="spin" aria-hidden="true" /> : null}
      {mine && pendingText ? pendingText : children}
    </button>
  );
}
