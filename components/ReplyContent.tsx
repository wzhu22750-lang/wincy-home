import { parseReplyContent } from "@/lib/reply-format";

interface ReplyContentProps {
  answer: string;
}

export function ReplyContent({ answer }: ReplyContentProps) {
  const parsed = parseReplyContent(answer);
  if (!parsed.hasContent) return null;

  return (
    <div className="reply-content-block">
      {parsed.ink ? (
        <div className="reply-ink-wrap">
          <svg
            className="reply-ink-svg"
            viewBox={`0 ${parsed.ink.y} ${parsed.ink.w} ${parsed.ink.h}`}
            role="img"
            aria-label={parsed.text ? `手写回信：${parsed.text}` : "站长手写回信"}
          >
            {parsed.ink.paths.map((d, idx) => (
              <path key={idx} d={d} fill="currentColor" />
            ))}
          </svg>
        </div>
      ) : null}
      {parsed.text ? (
        <p className={`qa-a ${parsed.font === "hand" ? "is-hand-font" : ""}`}>
          {parsed.text}
        </p>
      ) : null}
    </div>
  );
}
