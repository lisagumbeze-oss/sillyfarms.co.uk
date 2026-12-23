export interface PageSeoMetadata {
  readonly title: string;
  readonly description: string;
  readonly canonicalPath: string;
  readonly ogType?: 'website' | 'product' | 'article';
  readonly ogImage?: string;
  readonly noIndex?: boolean;
  readonly structuredData?: Record<string, unknown>;
}
