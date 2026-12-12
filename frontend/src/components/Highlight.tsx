import { Fragment } from "react";

/**
 * Renders a search snippet in which only <mark>…</mark> is treated as markup.
 * Everything else is rendered as plain text (React escapes it), so no raw HTML is injected.
 */
export function Highlight({ text }: { text: string }) {
  const parts = text.split(/(<mark>[\s\S]*?<\/mark>)/g);
  return (
    <>
      {parts.map((part, i) => {
        const m = /^<mark>([\s\S]*?)<\/mark>$/.exec(part);
        if (m) {
          return (
            <mark key={i} className="rounded-sm bg-ember-100 px-0.5 font-medium text-ink-900">
              {m[1]}
            </mark>
          );
        }
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}
