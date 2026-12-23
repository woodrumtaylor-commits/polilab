/** A plain-English reading of one result, written for undergraduates. */
export interface Interpretation {
  /** One sentence with the main takeaway. Plain text, no Markdown. */
  headline: string;
  /** Supporting points, one short paragraph each. Inline Markdown (**bold**, *italic*) is allowed. */
  details: string[];
  /** Caveats the student should keep in mind (small groups, correlation is not causation, ...). */
  cautions: string[];
}
