'use client';
import { startTransition, useActionState, useEffect, useRef } from 'react';

// Shows the action's message and keeps what was typed when there is a problem.
export function Form({ action, submit, alt, reset, children }) {
  const [state, send, pending] = useActionState(action, {});
  const ref = useRef(null);
  useEffect(() => { if (reset && state.ok) ref.current?.reset(); }, [reset, state]);
  const onSubmit = (e) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => send(data));
  };
  return (
    <form className="form" ref={ref} onSubmit={onSubmit}>
      {children}
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.ok && <p className="done" role="status">{state.ok}</p>}
      <div><button className={alt ? 'btn alt' : 'btn'} disabled={pending}>{pending ? 'Saving…' : submit}</button></div>
    </form>
  );
}
