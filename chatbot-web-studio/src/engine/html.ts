const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};

export function escapeHtml(input: string): string {
  return input.replace(/[&<>"]/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}
