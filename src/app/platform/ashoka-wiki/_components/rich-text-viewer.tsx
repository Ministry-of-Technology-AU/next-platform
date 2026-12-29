'use client';

import type { Element, Root } from 'hast';
import ReactMarkdown, { type Components } from 'react-markdown';

// Only pair bare underline markers. Preserve nested Markdown and leave code
// and all other HTML to ReactMarkdown's normal escaping.
function underlinePlugin() {
  function visit(parent: Root | Element) {
    const starts: number[] = [];
    for (let i = 0; i < parent.children.length; i++) {
      const child = parent.children[i];
      if (child.type === 'element') visit(child);
      if (child.type !== 'raw') continue;
      if (/^<u\s*>$/i.test(child.value)) starts.push(i);
      if (!/^<\/u\s*>$/i.test(child.value)) continue;
      const start = starts.pop();
      if (start === undefined) continue;
      const children = parent.children.slice(start + 1, i).filter((node) => node.type !== 'doctype');
      parent.children.splice(start, i - start + 1, { type: 'element', tagName: 'u', properties: {}, children });
      i = start;
    }
  }
  return visit;
}

const BLOCK_TEXT_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'td', 'th', 'li']);
const BLOCK_CHILD_TAGS = new Set(['p', 'ul', 'ol', 'blockquote', 'pre', 'hr']);
const SKIP_TAGS = new Set(['pre', 'code']);

// Match Strapi's classic rich-text preview: turn soft line breaks inside text
// into <br /> elements, without adding breaks between block nodes or inside code.
function lineBreaksPlugin() {
  function visit(parent: Root | Element, convert: boolean) {
    if (parent.type === 'element' && SKIP_TAGS.has(parent.tagName)) return;
    for (let i = 0; i < parent.children.length; i++) {
      const child = parent.children[i];
      if (child.type === 'element') {
        visit(child, convert || BLOCK_TEXT_TAGS.has(child.tagName));
        continue;
      }
      if (!convert || child.type !== 'text' || !child.value.includes('\n')) continue;

      const prevSibling = parent.children[i - 1];
      const nextSibling = parent.children[i + 1];
      const afterBlock = prevSibling?.type === 'element' && BLOCK_CHILD_TAGS.has(prevSibling.tagName);
      const beforeBlock = nextSibling?.type === 'element' && BLOCK_CHILD_TAGS.has(nextSibling.tagName);
      if ((afterBlock || beforeBlock) && child.value.trim() === '') continue;

      const trimmed = beforeBlock ? child.value.replace(/\n$/, '') : child.value;
      const parts = trimmed.split('\n');
      const replacement: Element['children'] = [];
      parts.forEach((part, idx) => {
        if (part) replacement.push({ type: 'text', value: part });
        if (idx < parts.length - 1) {
          replacement.push({ type: 'element', tagName: 'br', properties: {}, children: [] });
        }
      });
      parent.children.splice(i, 1, ...replacement);
      i += replacement.length - 1;
    }
  }
  return (tree: Root) => visit(tree, false);
}

const COMPONENTS: Components = {
  h1: ({ children }) => <h1 className="mb-4 mt-8 text-2xl font-bold first:mt-0">{children}</h1>,
  h2: ({ children }) => <h2 className="mb-3 mt-8 text-xl font-bold first:mt-0">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-2 mt-6 text-lg font-semibold first:mt-0">{children}</h3>,
  h4: ({ children }) => <h4 className="mb-2 mt-4 font-semibold first:mt-0">{children}</h4>,
  p: ({ children }) => <p className="mb-4 leading-relaxed last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-4 list-disc space-y-1 pl-6">{children}</ul>,
  ol: ({ children }) => <ol className="mb-4 list-decimal space-y-1 pl-6">{children}</ol>,
  blockquote: ({ children }) => (
    <blockquote className="mb-4 border-l-4 border-primary/40 pl-4 italic text-muted-foreground">{children}</blockquote>
  ),
  a: ({ href, children }) => {
    const external = href?.startsWith('http') ?? false;
    return (
      <a
        href={href}
        className="font-medium text-primary underline underline-offset-2 hover:opacity-80"
        {...(external && { target: '_blank', rel: 'noopener noreferrer' })}
      >
        {children}
      </a>
    );
  },
  code: ({ children }) => <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.9em]">{children}</code>,
  pre: ({ children }) => <pre className="mb-4 overflow-x-auto rounded-lg bg-muted p-4 text-sm">{children}</pre>,
  hr: () => <hr className="my-6 border-border" />,
  img: () => null,
};

/** Renders a Strapi classic rich text (markdown) document in the viewer. */
export function RichTextViewer({ markdown }: { markdown: string }) {
  return (
    <div className="[&_:is(h1,h2,h3,h4,h5,h6)]:text-left! max-w-3xl px-5 py-5 text-sm sm:px-6 sm:py-6 sm:text-base">
      <ReactMarkdown components={COMPONENTS} rehypePlugins={[underlinePlugin, lineBreaksPlugin]}>{markdown}</ReactMarkdown>
    </div>
  );
}
