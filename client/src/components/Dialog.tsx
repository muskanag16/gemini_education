import { type ReactNode, useEffect, useRef } from "react";

interface Props {
  title: string;
  children: ReactNode;
  /** Called when the user presses Escape. Omit when a choice is required. */
  onDismiss?: () => void;
}

/** Native modal dialog, so focus trapping and background inertness come from the browser. */
export function Dialog({ title, children, onDismiss }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onDismiss?.();
      }}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-3xl bg-cream p-6 text-ink shadow-xl backdrop:bg-ink/60 sm:p-8"
    >
      <h2 id="dialog-title" className="font-serif text-2xl">
        {title}
      </h2>
      {children}
    </dialog>
  );
}
