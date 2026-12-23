import { useState } from 'react';
import { STORE_CONFIG } from '../../config/store.ts';

const AGE_STORAGE_KEY = 'sf_uk_age_verified_v1';

function isInitiallyVerified(): boolean {
  try {
    return window.localStorage.getItem(AGE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function AgeGateModal() {
  const [verified, setVerified] = useState<boolean>(isInitiallyVerified);
  const [denied, setDenied] = useState(false);

  if (verified) {
    return null;
  }

  const handleConfirm = () => {
    try {
      window.localStorage.setItem(AGE_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage failures
    }
    setVerified(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="age-gate-heading"
      className="sf-backdrop-fade fixed inset-0 z-[70] flex items-center justify-center bg-black/92 p-4"
    >
      <div className="sf-modal-panel w-full max-w-md rounded-2xl border border-white/15 bg-[#101010] p-7 text-center text-white shadow-2xl space-y-5">
        <div className="flex justify-center">
          <img
            src="/images/brand/mushroom-mark.webp"
            alt={STORE_CONFIG.name}
            width={56}
            height={56}
            className="h-14 w-14 object-contain"
          />
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#ffd875]">
            {STORE_CONFIG.name} · Age Verification
          </p>
          <h2 id="age-gate-heading" className="font-anton text-3xl uppercase tracking-wide text-white">
            Are you 18 or older?
          </h2>
          <p className="text-sm leading-relaxed text-white/70">
            You must be at least 18 years of age to browse {STORE_CONFIG.domain}.
          </p>
        </div>

        {denied ? (
          <div className="rounded-xl border border-[#ff6b6b]/30 bg-[#ff6b6b]/10 p-4 text-xs leading-relaxed text-[#ff9b9b]">
            Sorry, you must be 18 or older to enter Silly Farms UK.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={handleConfirm}
              className="min-h-[46px] rounded-full bg-[#ffd875] px-5 text-sm font-semibold text-black hover:bg-[#ffe59c] transition-colors cursor-pointer"
            >
              Yes, I am 18+
            </button>
            <button
              type="button"
              onClick={() => setDenied(true)}
              className="min-h-[46px] rounded-full border border-white/25 bg-transparent px-5 text-sm font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              No, I am under 18
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
