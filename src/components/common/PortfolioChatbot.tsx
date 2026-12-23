import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const initialMessage: ChatMessage = {
  role: "assistant",
  content:
    "Hi! I'm Maxi, your AI assistant. I can answer questions about Moeez's services, experience, technologies, project pricing, and development process. How can I help you today?",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export default function PortfolioChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([initialMessage]);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
      messagesEndRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
    }
  }, [isOpen, messages, isSending, error]);

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || isSending) return;

    const userMessage: ChatMessage = { role: "user", content };
    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setDraft("");
    setError("");
    setIsSending(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: updatedMessages.slice(-12) }),
      });
      const result: unknown = await response.json();

      if (!isRecord(result)) {
        setError("The assistant returned an invalid response. Please try again.");
        return;
      }

      if (!response.ok) {
        setError(
          typeof result.error === "string"
            ? result.error
            : "The assistant could not respond. Please try again.",
        );
        return;
      }

      const reply = result.reply;
      if (typeof reply !== "string" || reply.trim().length === 0) {
        setError("The assistant returned an invalid response. Please try again.");
        return;
      }

      setMessages((currentMessages) => [
        ...currentMessages,
        { role: "assistant", content: reply.trim() },
      ]);
    } catch {
      setError(
        "The chat service could not be reached. Please try again or email moeezahmed13@gmail.com.",
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleInputKeyDown = (
    event: KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  return (
    <div className="portfolio-chatbot">
      {isOpen && (
        <section
          id="portfolio-chatbot-panel"
          className="portfolio-chatbot__panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="portfolio-chatbot-title"
        >
          <header className="portfolio-chatbot__header">
            <div className="portfolio-chatbot__identity">
              <img
                className="portfolio-chatbot__avatar"
                src="/assets/images/maxi-assistant.jpg"
                alt=""
                width={40}
                height={40}
              />
              <div>
                <h2 id="portfolio-chatbot-title">Maxi</h2>
                <p>Ai Assistant</p>
              </div>
            </div>
            <button
              className="portfolio-chatbot__close"
              type="button"
              aria-label="Close chat"
              onClick={() => setIsOpen(false)}
            >
              <i className="fa-solid fa-xmark" aria-hidden="true" />
            </button>
          </header>

          <div
            className="portfolio-chatbot__messages"
            role="log"
            aria-label="Chat messages"
            aria-live="polite"
            aria-relevant="additions text"
          >
            {messages.map((message, index) => (
              <div
                className={`portfolio-chatbot__message portfolio-chatbot__message--${message.role}`}
                key={`${message.role}-${index}`}
              >
                <p>{message.content}</p>
              </div>
            ))}
            {isSending && (
              <div
                className="portfolio-chatbot__message portfolio-chatbot__message--assistant"
                role="status"
                aria-label="Maxi is typing"
              >
                <span className="portfolio-chatbot__typing" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {error && (
            <p className="portfolio-chatbot__error" role="alert">
              {error}
            </p>
          )}

          <form
            className="portfolio-chatbot__form"
            onSubmit={sendMessage}
          >
            <label className="visually-hidden" htmlFor="portfolio-chatbot-input">
              Your message
            </label>
            <textarea
              id="portfolio-chatbot-input"
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Ask a question…"
              rows={1}
              maxLength={1500}
              disabled={isSending}
            />
            <button
              type="submit"
              aria-label="Send message"
              disabled={isSending || draft.trim().length === 0}
            >
              <i className="fa-solid fa-paper-plane" aria-hidden="true" />
            </button>
          </form>
          <p className="portfolio-chatbot__notice">
            AI replies may be inaccurate. Please don't share confidential
            information. Pricing is custom-quoted.
          </p>
        </section>
      )}

      <button
        className="portfolio-chatbot__launcher"
        type="button"
        aria-label={isOpen ? "Close portfolio assistant" : "Chat with the portfolio assistant"}
        aria-expanded={isOpen}
        aria-controls="portfolio-chatbot-panel"
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? (
          <i className="fa-solid fa-xmark" aria-hidden="true" />
        ) : (
          <i className="fa-solid fa-comments" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
