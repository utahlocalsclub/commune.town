// Renders an email body exactly as the recipient's inbox will: real paragraph
// spacing, clickable links, lists. Used by the workflow cards so the card view
// and the sent email match instead of showing flattened plain text.
export default function EmailBodyPreview({ html }) {
  return (
    <div
      className="email-body-preview max-h-56 overflow-auto rounded-lg border border-border bg-background px-2.5 py-2 text-xs"
      onClick={(e) => {
        const a = e.target.closest("a");
        if (!a) return;
        e.preventDefault();
        const href = a.getAttribute("href");
        if (href) window.open(href, "_blank", "noopener,noreferrer");
      }}
      dangerouslySetInnerHTML={{ __html: html || "" }}
    />
  );
}