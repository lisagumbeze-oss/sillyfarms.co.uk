import { useEffect, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  Link2,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '../../components/ui/Button.tsx';
import { MediaFrame } from '../../components/ui/MediaFrame.tsx';
import { AdminApiError, adminFetch } from './adminApi.ts';

export interface EditableProductImage {
  id: string;
  url: string;
  alt: string;
  width?: number;
  height?: number;
  isPrimary?: boolean;
}

interface MediaAssetOption {
  id: string;
  filename: string;
  publicUrl: string;
  altText: string | null;
  source?: 'studio-preset' | 'uploaded';
}

interface ProductImageManagerProps {
  images: readonly EditableProductImage[];
  onChange: (nextImages: EditableProductImage[]) => void;
  disabled?: boolean;
  csrfToken: string | null;
  productName: string;
}

function isDisallowedHotlink(url: string): boolean {
  try {
    const trimmed = url.trim();
    if (trimmed.startsWith('/')) return false;
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    return host === 'sillyfarms.co' || host.endsWith('.sillyfarms.co');
  } catch {
    return true;
  }
}

export function ProductImageManager({
  images,
  onChange,
  disabled = false,
  csrfToken,
  productName,
}: ProductImageManagerProps) {
  const [libraryPresets, setLibraryPresets] = useState<readonly MediaAssetOption[]>([]);
  const [libraryUploaded, setLibraryUploaded] = useState<readonly MediaAssetOption[]>([]);
  const [showLibrary, setShowLibrary] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [manualUrl, setManualUrl] = useState('');
  const [manualAlt, setManualAlt] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadLibrary = async () => {
    try {
      const data = await adminFetch<{
        presets: MediaAssetOption[];
        uploaded: MediaAssetOption[];
      }>('/api/admin/media/images');
      setLibraryPresets(data.presets ?? []);
      setLibraryUploaded(data.uploaded ?? []);
    } catch {
      // Keep UI usable even if optional preset listing fails
    }
  };

  useEffect(() => {
    loadLibrary();
  }, []);

  const ensureSinglePrimary = (list: EditableProductImage[]): EditableProductImage[] => {
    if (list.length === 0) return [];
    const hasPrimary = list.some((img) => img.isPrimary);
    if (hasPrimary) {
      let seenPrimary = false;
      return list.map((img) => {
        if (img.isPrimary && !seenPrimary) {
          seenPrimary = true;
          return { ...img, isPrimary: true };
        }
        return { ...img, isPrimary: false };
      });
    }
    return list.map((img, idx) => ({ ...img, isPrimary: idx === 0 }));
  };

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please select a PNG, JPEG, or WEBP image file.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Image exceeds the 5 MB upload limit.');
      return;
    }

    setUploading(true);
    setError(null);

    try {
      const base64Content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });

      const response = await adminFetch<{
        asset: { id: string; filename: string; publicUrl: string; altText: string | null };
      }>('/api/admin/media/images', {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({
          originalFilename: file.name,
          mimeType: file.type,
          base64Content,
          altText: `${productName || 'Product'} studio photograph`,
        }),
      });

      const next = ensureSinglePrimary([
        ...images,
        {
          id: response.asset.id,
          url: response.asset.publicUrl,
          alt: response.asset.altText || `${productName || 'Product'} photograph`,
          isPrimary: images.length === 0,
        },
      ]);
      onChange(next);
      await loadLibrary();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleAddFromAsset = (asset: MediaAssetOption) => {
    setError(null);
    if (images.some((img) => img.url === asset.publicUrl)) {
      setError('That image is already attached to this product.');
      return;
    }
    const next = ensureSinglePrimary([
      ...images,
      {
        id: `${asset.id}-${Date.now().toString(36)}`,
        url: asset.publicUrl,
        alt: asset.altText || `${productName || 'Product'} studio visual`,
        isPrimary: images.length === 0,
      },
    ]);
    onChange(next);
  };

  const handleAddManualUrl = () => {
    setError(null);
    const url = manualUrl.trim();
    if (!url) {
      setError('Enter an approved HTTPS URL or studio /api/media/ path.');
      return;
    }
    if (isDisallowedHotlink(url)) {
      setError(
        'Invalid URL or hotlink blocked: sillyfarms.co source URLs cannot be hotlinked. Upload original images instead.'
      );
      return;
    }
    const next = ensureSinglePrimary([
      ...images,
      {
        id: `img-${Date.now().toString(36)}`,
        url,
        alt: manualAlt.trim() || `${productName || 'Product'} photograph`,
        isPrimary: images.length === 0,
      },
    ]);
    onChange(next);
    setManualUrl('');
    setManualAlt('');
  };

  const handleSetPrimary = (index: number) => {
    onChange(
      images.map((img, i) => ({
        ...img,
        isPrimary: i === index,
      }))
    );
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    const copy = [...images];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChange(ensureSinglePrimary(copy));
  };

  const handleRemove = (index: number) => {
    const copy = images.filter((_, i) => i !== index);
    onChange(ensureSinglePrimary(copy));
  };

  const handleAltChange = (index: number, alt: string) => {
    onChange(images.map((img, i) => (i === index ? { ...img, alt } : img)));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--sf-text-primary)]">
            Product Imagery ({images.length})
          </h3>
          <p className="text-xs text-[var(--sf-text-muted)]">
            Upload original PNG, JPEG, or WEBP imagery (max 5 MB) or select from the studio library. Source hotlinks from sillyfarms.co are blocked.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--sf-radius-md)] bg-[var(--sf-accent-primary)] px-3.5 text-xs font-medium text-white transition-colors ${
              disabled || uploading
                ? 'opacity-50 cursor-not-allowed'
                : 'hover:bg-[var(--sf-accent-primary-hover)] cursor-pointer'
            }`}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={disabled || uploading}
              onChange={handleFileUpload}
              className="sr-only"
            />
          </label>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => setShowLibrary((v) => !v)}
          >
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showLibrary ? 'Hide Studio Library' : 'Studio Library'}</span>
          </Button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-[var(--sf-status-blocked)]">
          {error}
        </p>
      ) : null}

      {/* Current Gallery Grid or Branded Placeholder */}
      {images.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 rounded-[var(--sf-radius-md)] border border-dashed border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-4 sm:grid-cols-12 sm:items-center">
          <div className="sm:col-span-4 overflow-hidden rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-hairline)]">
            <MediaFrame
              src=""
              alt={productName || 'Silly Farms UK Botanical Placeholder'}
              aspectClassName="aspect-[4/3]"
            />
          </div>
          <div className="sm:col-span-8 space-y-1.5">
            <p className="text-xs font-semibold text-[var(--sf-text-primary)]">
              Branded Botanical Placeholder Active
            </p>
            <p className="text-xs leading-relaxed text-[var(--sf-text-secondary)]">
              No replacement photography has been attached yet. Storefront cards display the consistent botanical placeholder shown here instead of broken or external hotlinked images.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {images.map((img, index) => (
            <div
              key={img.id}
              className="flex flex-col overflow-hidden rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)]"
            >
              <div className="relative">
                <MediaFrame
                  src={img.url}
                  alt={img.alt}
                  aspectClassName="aspect-[4/3]"
                  className="border-b border-[var(--sf-border-hairline)]"
                />
                {img.isPrimary ? (
                  <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-[var(--sf-radius-sm)] bg-[var(--sf-accent-primary)] px-2 py-1 text-[10px] font-semibold text-white">
                    <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                    Primary
                  </span>
                ) : null}
              </div>

              <div className="p-3 space-y-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-[var(--sf-text-muted)]">
                    Image Alt Text
                  </label>
                  <input
                    type="text"
                    value={img.alt}
                    disabled={disabled}
                    onChange={(e) => handleAltChange(index, e.target.value)}
                    placeholder="Accessible image description"
                    className="min-h-[34px] w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={disabled || index === 0}
                      onClick={() => handleMove(index, -1)}
                      aria-label="Move image earlier"
                    >
                      <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={disabled || index === images.length - 1}
                      onClick={() => handleMove(index, 1)}
                      aria-label="Move image later"
                    >
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!img.isPrimary ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={disabled}
                        onClick={() => handleSetPrimary(index)}
                      >
                        Set Primary
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={disabled}
                      onClick={() => handleRemove(index)}
                      aria-label="Remove image"
                      className="text-[var(--sf-status-blocked)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Optional Studio Library + Approved URL Picker */}
      {showLibrary ? (
        <div className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-4 space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--sf-text-primary)]">
              Studio Library &amp; Uploaded Images
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[...libraryUploaded, ...libraryPresets].map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleAddFromAsset(asset)}
                  className="group flex flex-col overflow-hidden rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] text-left hover:border-[var(--sf-accent-primary)] cursor-pointer"
                >
                  <MediaFrame
                    src={asset.publicUrl}
                    alt={asset.altText || asset.filename}
                    aspectClassName="aspect-[4/3]"
                    className="w-full border-b border-[var(--sf-border-hairline)]"
                  />
                  <span className="truncate px-2 py-1.5 text-[11px] font-medium text-[var(--sf-text-secondary)] group-hover:text-[var(--sf-accent-primary)]">
                    + {asset.filename}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[var(--sf-border-hairline)] pt-3 space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--sf-text-primary)]">
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Attach Approved Replacement URL</span>
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="url"
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                disabled={disabled}
                placeholder="https://... or /api/media/..."
                className="sm:col-span-6 min-h-[38px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-3 text-xs font-mono"
              />
              <input
                type="text"
                value={manualAlt}
                onChange={(e) => setManualAlt(e.target.value)}
                disabled={disabled}
                placeholder="Alt text description"
                className="sm:col-span-4 min-h-[38px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-3 text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={handleAddManualUrl}
                className="sm:col-span-2"
              >
                Attach
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
