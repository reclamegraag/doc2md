import TurndownService from "turndown";

// Create and configure turndown service
const turndown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  emDelimiter: "_",
});

// Add rule for code blocks with language detection
turndown.addRule("codeBlocks", {
  filter: (node) => {
    return (
      node.nodeName === "PRE" &&
      node.firstChild !== null &&
      node.firstChild.nodeName === "CODE"
    );
  },
  replacement: (_, node) => {
    const codeEl = node.firstChild as HTMLElement;
    const code = codeEl.textContent || "";

    // Try to detect language from class
    const className = codeEl.getAttribute("class") || "";
    const langMatch = className.match(/(?:language-|lang-)(\w+)/);
    const lang = langMatch ? langMatch[1] : "";

    return `\n\n\`\`\`${lang}\n${code.trim()}\n\`\`\`\n\n`;
  },
});

// Keep tables intact
turndown.addRule("tables", {
  filter: "table",
  replacement: (content, node) => {
    // For simple tables, try to convert to markdown
    const el = node as HTMLTableElement;
    const rows = Array.from(el.rows);

    if (rows.length === 0) return content;

    const markdown: string[] = [];

    rows.forEach((row, rowIndex) => {
      const cells = Array.from(row.cells).map((cell) =>
        cell.textContent?.trim().replace(/\|/g, "\\|") || ""
      );
      markdown.push("| " + cells.join(" | ") + " |");

      // Add separator after header row
      if (rowIndex === 0) {
        markdown.push("| " + cells.map(() => "---").join(" | ") + " |");
      }
    });

    return "\n\n" + markdown.join("\n") + "\n\n";
  },
});

/**
 * Convert HTML to Markdown
 */
export function htmlToMarkdown(html: string, title: string): string {
  if (!html.trim()) {
    return `# ${title}\n\n_No content found_\n`;
  }

  const markdown = turndown.turndown(html);

  // Add title if not already present
  const hasTitle = markdown.trim().startsWith("#");

  if (hasTitle) {
    return markdown;
  }

  return `# ${title}\n\n${markdown}`;
}
