import type { ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ImageIcon } from '../icons';

/**
 * 安全 URL 策略（纵深防御）：
 * - 仅允许 http(s)、mailto 与页内锚点；其余协议/相对地址一律丢弃，不回填到 DOM 属性。
 * - 外链新标签打开并带 rel="noopener noreferrer"，不向目标页发送 referrer。
 * - 图片不渲染 <img>、不发起请求，只展示 alt/链接文本与「当前接入路径不提供图片/附件」。
 * - 原始 HTML 由 skipHtml 整体忽略；没有 dangerouslySetInnerHTML，也没有 rehype-raw。
 */
const EXTERNAL_URL = /^(https?:\/\/|mailto:)/i;
const FRAGMENT_URL = /^#/;

function sanitizeUrl(url: string): string {
  const value = (url ?? '').trim();
  if (FRAGMENT_URL.test(value)) return value;
  if (EXTERNAL_URL.test(value)) return value;
  return '';
}

function MarkdownLink({ href, title, children }: { href?: string; title?: string; children?: ReactNode }) {
  const raw = typeof href === 'string' ? href.trim() : '';
  if (raw && EXTERNAL_URL.test(raw)) {
    return (
      <a href={raw} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" title={title}>
        {children}
      </a>
    );
  }
  if (raw && FRAGMENT_URL.test(raw)) {
    return (
      <a href={raw} title={title}>
        {children}
      </a>
    );
  }
  return (
    <span className="md-link-blocked" title="出于安全或接入范围限制，此链接不会打开">
      {children}
    </span>
  );
}

function MarkdownImage({ alt, src, title }: { alt?: string; src?: string; title?: string }) {
  const altText = (alt ?? '').trim() || '图片';
  const rawSrc = typeof src === 'string' ? src.trim() : '';
  // data: 之类内联内容不展示为文本；其余以纯文本显示，绝不作为资源地址请求。
  const shownSrc = rawSrc && !/^data:/i.test(rawSrc) ? rawSrc : '';
  return (
    <span className="md-image-placeholder" role="note" title={title || undefined}>
      <span className="md-image-head">
        <ImageIcon size={15} />
        <span className="md-image-alt">{altText}</span>
      </span>
      {shownSrc ? <span className="md-image-url">{shownSrc}</span> : null}
      <span className="md-image-note">当前接入路径不提供图片/附件</span>
    </span>
  );
}

const components: Components = {
  a({ href, title, children }) {
    return (
      <MarkdownLink href={href} title={title}>
        {children}
      </MarkdownLink>
    );
  },
  img({ alt, src, title }) {
    return <MarkdownImage alt={alt} src={typeof src === 'string' ? src : undefined} title={title} />;
  },
  table({ children }) {
    return (
      <div className="md-table-wrap">
        <table>{children}</table>
      </div>
    );
  }
};

const remarkPlugins = [remarkGfm];

interface MarkdownViewProps {
  content: string;
}

/** .md 正文：GFM + 安全清洗；不执行/不渲染 raw HTML，不加载任何外部资源。 */
export function MarkdownView({ content }: MarkdownViewProps) {
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        skipHtml
        urlTransform={sanitizeUrl}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
