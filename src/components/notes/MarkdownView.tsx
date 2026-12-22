import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { cn } from '@/lib/utils';
import { resolveAssetUrl } from '@/components/layout/navigation';

interface MarkdownViewProps {
  content: string;
  className?: string;
  emptyText?: string;
}

function resolveImageSrc(src: string | undefined): string {
  if (!src) return '';
  if (/^(data:|blob:|\/api\/|https?:\/\/)/i.test(src)) return src;
  return resolveAssetUrl(src);
}

/** Gemeinsame Markdown-Vorschau mit GFM, KaTeX-Formeln und Syntax-Highlighting. */
export function MarkdownView({ content, className, emptyText = 'Noch kein Inhalt vorhanden.' }: MarkdownViewProps) {
  if (!content || !content.trim()) {
    return <p className={cn('text-sm italic text-muted', className)}>{emptyText}</p>;
  }
  return (
    <div className={cn('prose-focusflow', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex, [rehypeHighlight, { ignoreMissing: true, detect: false }]]}
        components={{
          a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
          img: ({ node: _node, src, alt, ...props }) => (
            <img src={resolveImageSrc(typeof src === 'string' ? src : undefined)} alt={alt ?? ''} loading="lazy" {...props} />
          ),
          input: ({ node: _node, ...props }) => <input {...props} readOnly />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
