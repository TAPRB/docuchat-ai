import React from 'react';
import { FileText } from 'lucide-react';

interface MarkdownWithCitationsProps {
  content: string;
  validChunkIndices: Set<number>;
  onCitationClick: (chunkIndex: number) => void;
  activeChunkIndex?: number | null;
}

/**
 * Safely parses inline markdown (**bold**, *italic*, `code`) AND converts
 * inline RAG citations like [Chunk 1] or [Chunk 1, Chunk 3] into interactive chips.
 * Zero dangerouslySetInnerHTML usage.
 */
function renderInline(
  text: string,
  validChunkIndices: Set<number>,
  onCitationClick: (chunkIndex: number) => void,
  activeChunkIndex: number | null | undefined,
  keyPrefix: string
): React.ReactNode[] {
  // Order matters: citation tags, inline code, bold, italic
  const tokenRegex =
    /(\[Chunk\s+\d+(?:\s*[,;&]\s*(?:Chunk\s+)?\d+)*\]|`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*)/gi;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-t${tokenIdx++}`;

    if (/^\[Chunk\s+/i.test(token)) {
      const nums = (token.match(/\d+/g) ?? [])
        .map((n) => Number.parseInt(n, 10))
        .filter((n) => Number.isFinite(n) && n > 0);

      nums.forEach((chunkNum, idx) => {
        const isValid = validChunkIndices.has(chunkNum);
        const isActive = activeChunkIndex === chunkNum;
        nodes.push(
          <button
            key={`${key}-c${idx}`}
            type="button"
            className={`citation-chip ${isValid ? 'is-valid' : 'is-unverified'} ${
              isActive ? 'is-active' : ''
            }`}
            onClick={() => onCitationClick(chunkNum)}
            title={
              isValid
                ? `Inspect Chunk ${chunkNum} in Retrieved Context`
                : `Chunk ${chunkNum} was not in the retrieved set`
            }
          >
            <FileText size={11} aria-hidden="true" />
            <span>Chunk {chunkNum}</span>
          </button>
        );
        if (idx < nums.length - 1) {
          nodes.push(' ');
        }
      });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key} className="inline-code">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key}>
          {renderInline(
            token.slice(2, -2),
            validChunkIndices,
            onCitationClick,
            activeChunkIndex,
            `${key}-b`
          )}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key}>
          {renderInline(
            token.slice(1, -1),
            validChunkIndices,
            onCitationClick,
            activeChunkIndex,
            `${key}-i`
          )}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function isTableSeparatorLine(line: string): boolean {
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(line.trim());
}

function parseTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

export const MarkdownWithCitations: React.FC<MarkdownWithCitationsProps> = ({
  content,
  validChunkIndices,
  onCitationClick,
  activeChunkIndex = null,
}) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      blocks.push(
        <pre key={`code-${i}`} className="md-code-block" data-lang={lang || undefined}>
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const rendered = renderInline(
        text,
        validChunkIndices,
        onCitationClick,
        activeChunkIndex,
        `h-${i}`
      );
      if (level === 1) blocks.push(<h3 key={`h-${i}`} className="md-h1">{rendered}</h3>);
      else if (level === 2) blocks.push(<h4 key={`h-${i}`} className="md-h2">{rendered}</h4>);
      else blocks.push(<h5 key={`h-${i}`} className="md-h3">{rendered}</h5>);
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="md-hr" />);
      i++;
      continue;
    }

    // Markdown table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = parseTableCells(trimmed);
      i += 2; // skip header & separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(parseTableCells(lines[i]));
        i++;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {headers.map((cell, ci) => (
                  <th key={ci}>
                    {renderInline(
                      cell,
                      validChunkIndices,
                      onCitationClick,
                      activeChunkIndex,
                      `th-${i}-${ci}`
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci}>
                      {renderInline(
                        cell,
                        validChunkIndices,
                        onCitationClick,
                        activeChunkIndex,
                        `td-${i}-${ri}-${ci}`
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote key={`bq-${i}`} className="md-blockquote">
          {renderInline(
            quoteLines.join(' '),
            validChunkIndices,
            onCitationClick,
            activeChunkIndex,
            `bq-${i}`
          )}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="md-list">
          {items.map((item, idx) => (
            <li key={idx}>
              {renderInline(
                item,
                validChunkIndices,
                onCitationClick,
                activeChunkIndex,
                `ul-${i}-${idx}`
              )}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="md-list md-list-ordered">
          {items.map((item, idx) => (
            <li key={idx}>
              {renderInline(
                item,
                validChunkIndices,
                onCitationClick,
                activeChunkIndex,
                `ol-${i}-${idx}`
              )}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (gather consecutive plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3}\s|[-*+]\s|\d+\.\s|```|>|-{3,}$|\*{3,}$)/.test(lines[i].trim()) &&
      !(
        lines[i].trim().includes('|') &&
        i + 1 < lines.length &&
        isTableSeparatorLine(lines[i + 1])
      )
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }

    if (paraLines.length > 0) {
      blocks.push(
        <p key={`p-${i}`} className="md-p">
          {renderInline(
            paraLines.join(' '),
            validChunkIndices,
            onCitationClick,
            activeChunkIndex,
            `p-${i}`
          )}
        </p>
      );
    }
  }

  return <div className="md-root">{blocks}</div>;
};
