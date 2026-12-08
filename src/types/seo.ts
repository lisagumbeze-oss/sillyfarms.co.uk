export interface PageSeoMetadata {
  readonly title: string;
  readonly description: string;
  readonly canonicalPath: string;
  readonly ogType?: 'website' | 'product';
  readonly structuredData?: Record<string, unknown>;
}
