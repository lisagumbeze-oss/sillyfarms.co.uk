export interface Collection {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly subtitle: string;
  readonly description: string;
  readonly imageUrl: string;
  readonly imageAlt: string;
  readonly sortOrder: number;
  readonly isPlaceholder: boolean;
}

export interface CollectionWithCount extends Collection {
  readonly productCount: number;
}
