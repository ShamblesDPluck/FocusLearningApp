import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { cn } from '@/lib/utils';

export function hasCloze(text: string): boolean {
  return /\{\{c\d+::[\s\S]*?\}\}/.test(text);
}

/**
 * Wandelt Cloze-Ausdrücke {{c1::Antwort}} bzw. {{c1::Antwort::Hinweis}} in Markdown um.
 * Auf der Vorderseite wird die Antwort verborgen, auf der Rückseite fett hervorgehoben.
 */
export function clozeToMarkdown(text: string, mode: 'front' | 'back'): string {
  return String(text ?? '').replace(/\{\{c(\d+)::([\s\S]*?)\}\}/g, (_match, _num: string, inner: string) => {
    const parts = inner.split('::');
    const answer = (parts[0] ?? '').trim();
    const hint = parts.slice(1).join('::').trim();
    if (mode === 'front') {
      return hint ? `**[ … ${hint} … ]**` : '**[ … ]**';
    }
    return `**${answer}**`;
  });
}

export interface MarkdownViewProps {
  content: string;
  clozeMode?: 'none' | 'front' | 'back';
  className?: string;
}

export function MarkdownView({ content, clozeMode = 'none', className }: MarkdownViewProps) {
  const processed = clozeMode === 'none' ? content : clozeToMarkdown(content, clozeMode);
  return (
    <div className={cn('prose-focusflow max-w-none', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeHighlight, rehypeKatex]}
      >
        {processed || ''}
      </ReactMarkdown>
    </div>
  );
}
