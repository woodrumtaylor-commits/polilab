import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "./cn";

/** Renders trusted-or-not Markdown safely (raw HTML in the source is ignored). */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("prose-lab text-sm text-slate-800", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml>
        {children}
      </ReactMarkdown>
    </div>
  );
}
