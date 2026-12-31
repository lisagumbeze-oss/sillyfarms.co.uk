import { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import type { ContactLinkParams } from '../../config/contactChannels.ts';

export interface ActivePageContactContext {
  readonly linkParams: ContactLinkParams;
  readonly productId?: string;
  readonly productName?: string;
  readonly category?: string;
  readonly pageType?: string;
  readonly mobileBottomOffsetPx?: number;
}

interface ContactPageContextValue {
  readonly activeContext: ActivePageContactContext | null;
  readonly setActiveContext: (ctx: ActivePageContactContext | null) => void;
}

const ContactPageContext = createContext<ContactPageContextValue>({
  activeContext: null,
  setActiveContext: () => {},
});

export function ContactPageProvider({ children }: { children: ReactNode }) {
  const [activeContext, setActiveContext] = useState<ActivePageContactContext | null>(null);
  return (
    <ContactPageContext.Provider value={{ activeContext, setActiveContext }}>
      {children}
    </ContactPageContext.Provider>
  );
}

export function useContactPageContext() {
  return useContext(ContactPageContext);
}
