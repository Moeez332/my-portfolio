import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type FeedbackRating = "up" | "down";

const initialMessage: ChatMessage = {
  role: "assistant",
  content:
    "Hi! I'm Maxi, your AI assistant. I can answer questions about Moeez's services, experience, technologies, project pricing, and development process. How can I help you today?",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const messageLinkPattern =
  /(https:\/\/[^\s<>"']+|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi;
const emailPattern = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;

function renderAssistantMessage(content: string) {
  return content.split(messageLinkPattern).map((part, index) => {
    if (/^https:\/\//i.test(part)) {
      const punctuation = part.match(/[.,!?;:)\]}]+$/)?.[0] ?? "";
      const url = part.slice(0, part.length - punctuation.length);

      return (
        <span key={`url-${index}`}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open link: ${url}`}
            title={url}
          >
            <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" />
          </a>
          {punctuation}
        </span>
      );
    }

    if (emailPattern.test(part)) {
      return (
        <a
          key={`email-${index}`}
          href={`mailto:${part}`}
          aria-label={`Email ${part}`}
          title={part}
        >
          <i className="fa-solid fa-envelope" aria-hidden="true" />
        </a>
      );
    }

    return part;
  });
}

export default function PortfolioChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([initialMessage]);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<Record<number, FeedbackRating>>({});
  const [feedbackErrors, setFeedbackErrors] = useState<Record<number, string>>(
    {},
  );
  const [feedbackPending, setFeedbackPending] = useState<number | null>(null);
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

  const sendFeedback = async (
    messageIndex: number,
    rating: FeedbackRating,
    question: string,
    responseText: string,
  ) => {
    if (feedback[messageIndex] || feedbackPending !== null) return;

    setFeedbackPending(messageIndex);
    setFeedbackErrors((currentErrors) => ({
      ...currentErrors,
      [messageIndex]: "",
    }));

    try {
      const response = await fetch("/api/chat-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, question, response: responseText }),
      });
      const result: unknown = await response.json();

      if (!response.ok || !isRecord(result) || result.ok !== true) {
        throw new Error(
          isRecord(result) && typeof result.error === "string"
            ? result.error
            : "Feedback could not be saved. Please try again.",
        );
      }

      setFeedback((currentFeedback) => ({
        ...currentFeedback,
        [messageIndex]: rating,
      }));
    } catch {
      setFeedbackErrors((currentErrors) => ({
        ...currentErrors,
        [messageIndex]: "Feedback could not be saved. Please try again.",
      }));
    } finally {
      setFeedbackPending(null);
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
                <p>AI Assistant</p>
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
            {messages.map((message, index) => {
              const previousUserMessage =
                message.role === "assistant"
                  ? messages
                      .slice(0, index)
                      .reverse()
                      .find((earlierMessage) => earlierMessage.role === "user")
                  : undefined;

              return (
                <div
                  className={`portfolio-chatbot__message portfolio-chatbot__message--${message.role}`}
                  key={`${message.role}-${index}`}
                >
                  <p>
                    {message.role === "assistant"
                      ? renderAssistantMessage(message.content)
                      : message.content}
                  </p>
                  {previousUserMessage && (
                    <div className="portfolio-chatbot__feedback">
                      <button
                        type="button"
                        aria-label="This reply was helpful"
                        aria-pressed={feedback[index] === "up"}
                        disabled={
                          feedback[index] !== undefined ||
                          feedbackPending !== null
                        }
                        onClick={() =>
                          void sendFeedback(
                            index,
                            "up",
                            previousUserMessage.content,
                            message.content,
                          )
                        }
                      >
                        👍
                      </button>
                      <button
                        type="button"
                        aria-label="This reply was not helpful"
                        aria-pressed={feedback[index] === "down"}
                        disabled={
                          feedback[index] !== undefined ||
                          feedbackPending !== null
                        }
                        onClick={() =>
                          void sendFeedback(
                            index,
                            "down",
                            previousUserMessage.content,
                            message.content,
                          )
                        }
                      >
                        👎
                      </button>
                      {feedbackErrors[index] && (
                        <span role="status">{feedbackErrors[index]}</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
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
            AI replies may be inaccurate. Chat inquiries and feedback may be
            logged for follow-up. Please don't share confidential information.
            Pricing is custom-quoted.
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
