import type { ReactNode } from 'react';

import type { LegalBlock, LegalDocument } from '@/content/legal';

/**
 * The published legal documents.
 *
 * A renderer for the small structure in `@/content/legal`. It is not a
 * general-purpose Markdown renderer: it understands bold, an email address
 * written in angle brackets, and a bare address. That is all the copy needs,
 * and keeping it this small means the published page cannot be made to render
 * anything the author did not intend.
 */

/**
 * The inline marks the copy uses.
 *
 * The capturing group is what makes `String.split` keep the marks in the
 * result, so the text can be walked once and each mark turned into its own
 * element.
 */
const INLINE = /(\*\*[^*]+\*\*|<[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}>|https:\/\/\S+)/gi;

/**
 * Turn one run of text into elements.
 *
 * Nothing is injected as HTML. The text is split into plain strings and
 * elements, so a stray angle bracket in the copy is a stray angle bracket on
 * the page rather than a tag.
 */
function renderInline(text: string): ReactNode[] {
  const parts = text.split(INLINE);

  return parts.map((part, index) => {
    if (!part) return null;

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={index} className="font-semibold text-ink-900">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('<') && part.endsWith('>')) {
      const address = part.slice(1, -1);

      return (
        <a
          key={index}
          href={`mailto:${address}`}
          className="font-medium text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
        >
          {address}
        </a>
      );
    }

    if (part.startsWith('https://')) {
      return (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
        >
          {part}
        </a>
      );
    }

    return part;
  });
}

/** One block of a section. */
function Block({ block }: { block: LegalBlock }) {
  if (block.kind === 'paragraph') {
    return (
      <p className="mt-3 text-body leading-relaxed text-ink-600">{renderInline(block.text)}</p>
    );
  }

  if (block.kind === 'bullets') {
    return (
      <ul className="mt-3 flex flex-col gap-2">
        {block.items.map((item) => (
          <li key={item} className="flex gap-3 text-body leading-relaxed text-ink-600">
            <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-emerald-600" />
            <span>{renderInline(item)}</span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="mt-4 overflow-x-auto rounded-xl border border-ink-200/80">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead>
          <tr className="bg-surface-canvas">
            {block.head.map((cell) => (
              <th
                key={cell}
                scope="col"
                className="px-4 py-3 font-semibold text-ink-900 whitespace-nowrap"
              >
                {renderInline(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row) => (
            <tr key={row[0]} className="border-t border-ink-200/60">
              {row.map((cell, index) => (
                <td
                  key={`${row[0]}-${index}`}
                  className={`px-4 py-3 align-top leading-relaxed ${
                    index === 0 ? 'font-medium text-ink-900' : 'text-ink-600'
                  }`}
                >
                  {renderInline(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A published legal document. */
export function LegalDocumentView({ document }: { document: LegalDocument }) {
  return (
    <article className="container-page py-10 lg:py-16">
      <header className="max-w-3xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
          Last updated {document.lastUpdated}
        </p>
        <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          {document.title}
        </h1>
        <p className="mt-3 text-body text-ink-500">{document.summary}</p>
      </header>

      <div className="mt-10 max-w-3xl">
        {document.sections.map((section) => (
          <section key={section.heading} className="mt-8 first:mt-0">
            <h2 className="font-display text-h3 font-bold tracking-[-0.014em] text-ink-900">
              {section.heading}
            </h2>
            {section.blocks.map((block, index) => (
              <Block key={`${section.heading}-${index}`} block={block} />
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
