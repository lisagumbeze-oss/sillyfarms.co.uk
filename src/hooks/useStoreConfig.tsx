import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { STORE_CONFIG } from '../config/store.ts';
import { commerceProvider } from '../services/commerce/index.ts';
import type { PublicStoreRuntimeConfig } from '../types/order.ts';

const DEFAULT_RUNTIME_CONFIG: PublicStoreRuntimeConfig = {
  storeName: STORE_CONFIG.name,
  domain: STORE_CONFIG.domain,
  previewMode: STORE_CONFIG.previewDefaults.previewMode,
  liveCheckoutEnabled: STORE_CONFIG.previewDefaults.liveCheckoutEnabled,
  currency: STORE_CONFIG.currency,
  locale: STORE_CONFIG.locale,
};

const StoreConfigContext = createContext<PublicStoreRuntimeConfig>(DEFAULT_RUNTIME_CONFIG);

export function StoreConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<PublicStoreRuntimeConfig>(DEFAULT_RUNTIME_CONFIG);

  useEffect(() => {
    let active = true;
    commerceProvider.getRuntimeConfig().then((resolved) => {
      if (active) {
        setConfig(resolved);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <StoreConfigContext.Provider value={config}>
      {children}
    </StoreConfigContext.Provider>
  );
}

export function useStoreConfig(): PublicStoreRuntimeConfig {
  return useContext(StoreConfigContext);
}
