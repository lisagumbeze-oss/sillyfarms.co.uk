import { useEffect } from 'react';
import { STORE_CONFIG } from '../config/store.ts';
import type { PageSeoMetadata } from '../types/seo.ts';

function setMetaTag(selector: string, attributeName: 'name' | 'property', key: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(selector);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attributeName, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

export function useDocumentMeta(meta: PageSeoMetadata): void {
  useEffect(() => {
    const fullTitle = meta.title.includes(STORE_CONFIG.name)
      ? meta.title
      : `${meta.title} | ${STORE_CONFIG.seoDefaults.titleSuffix}`;

    document.title = fullTitle;

    const canonicalUrl = `${STORE_CONFIG.baseUrl}${meta.canonicalPath}`;

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', canonicalUrl);

    setMetaTag('meta[name="description"]', 'name', 'description', meta.description);
    setMetaTag('meta[property="og:title"]', 'property', 'og:title', fullTitle);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', meta.description);
    setMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    setMetaTag('meta[property="og:type"]', 'property', 'og:type', meta.ogType ?? 'website');
    setMetaTag(
      'meta[property="og:image"]',
      'property',
      'og:image',
      meta.ogImage ?? `${STORE_CONFIG.baseUrl}/images/brand/hero-desktop.webp`
    );
    setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', fullTitle);
    setMetaTag(
      'meta[name="twitter:description"]',
      'name',
      'twitter:description',
      meta.description
    );
    setMetaTag(
      'meta[name="twitter:image"]',
      'name',
      'twitter:image',
      meta.ogImage ?? `${STORE_CONFIG.baseUrl}/images/brand/hero-desktop.webp`
    );
    setMetaTag(
      'meta[name="robots"]',
      'name',
      'robots',
      meta.noIndex ? 'noindex, follow' : 'index, follow'
    );

    const scriptId = 'sf-route-structured-data';
    const existingScript = document.getElementById(scriptId);
    if (existingScript) {
      existingScript.remove();
    }

    if (meta.structuredData) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      script.textContent = JSON.stringify(meta.structuredData);
      document.head.appendChild(script);
    }
  }, [meta.canonicalPath, meta.description, meta.ogType, meta.structuredData, meta.title]);
}
