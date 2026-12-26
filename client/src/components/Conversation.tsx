import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";
import type { ChatMessage } from "../types";
import { Button } from "./Button";

interface Props {
  messages: ChatMessage[];
  replying: boolean;
  canRetry: boolean;
  onRetry: (message: ChatMessage) => void;
}

export function Conversation({ messages, replying, canRetry, onRetry }: Props) {
  const logRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const log = logRef.current;
    if (!log) return;
    const showLatest = () => {
      log.scrollTop = log.scrollHeight;
    };
    showLatest();
    // The controls below grow and shrink with their labels, which would otherwise cover the latest message.
    let height = log.clientHeight;
    const observer = new ResizeObserver(() => {
      const wasAtEnd = log.scrollHeight - log.scrollTop - height < 40;
      height = log.clientHeight;
      if (wasAtEnd) showLatest();
    });
    observer.observe(log);
    return () => observer.disconnect();
  }, [messages, replying]);

  return (
    <div ref={logRef} tabIndex={0} role="log" aria-label="Conversation" className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <ol className="mx-auto flex max-w-2xl flex-col gap-5">
        {messages.map((message) => {
          const isStudent = message.speaker === "student";
          return (
            <motion.li
              key={message.id}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={`max-w-[85%] ${isStudent ? "self-end" : "self-start"}`}
            >
              <p className={`mb-1 text-sm font-medium ${isStudent ? "text-right text-blue" : "text-sage"}`}>
                {isStudent ? "You" : "Margaret"}
              </p>
              <p
                className={`rounded-2xl px-4 py-3 leading-relaxed break-words ${
                  isStudent ? "rounded-tr-sm bg-mist" : "rounded-tl-sm border border-line bg-white font-serif text-lg"
                }`}
              >
                {message.text}
              </p>
              {message.failed && (
                <p className="mt-1 text-right text-sm text-clay">
                  Not answered.
                  <Button variant="quiet" className="px-2" disabled={!canRetry} onClick={() => onRetry(message)}>
                    Try again
                  </Button>
                </p>
              )}
            </motion.li>
          );
        })}
        {replying && <li className="self-start font-serif text-muted italic">Margaret is thinking…</li>}
      </ol>
    </div>
  );
}
