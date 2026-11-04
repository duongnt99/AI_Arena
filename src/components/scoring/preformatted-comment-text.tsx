import { cn } from "@/lib/utils";

/** Preserves reviewer line breaks and blank lines in read-only comment display. */
export const PREFORMATTED_COMMENT_CLASS =
  "whitespace-pre-wrap break-words [overflow-wrap:anywhere]";

type PreformattedCommentTextProps = {
  children: string;
  className?: string;
  as?: "p" | "span" | "div";
};

export function PreformattedCommentText({
  children,
  className,
  as = "p",
}: PreformattedCommentTextProps) {
  const Tag = as;
  return <Tag className={cn(PREFORMATTED_COMMENT_CLASS, className)}>{children}</Tag>;
}
