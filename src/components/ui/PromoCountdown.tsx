import { Clock } from 'lucide-react';
import { useEffect, useState } from 'react';

interface PromoCountdownProps {
  readonly endIso: string;
  readonly label?: string;
}

function computeRemaining(endIso: string) {
  const diff = Math.max(0, Date.parse(endIso) - Date.now());
  const days = Math.floor(diff / (24 * 60 * 60_000));
  const hours = Math.floor((diff % (24 * 60 * 60_000)) / (60 * 60_000));
  const minutes = Math.floor((diff % (60 * 60_000)) / 60_000);
  const seconds = Math.floor((diff % 60_000) / 1000);
  return { diff, days, hours, minutes, seconds };
}

export function PromoCountdown({ endIso, label = 'Ends in' }: PromoCountdownProps) {
  const [rem, setRem] = useState(() => computeRemaining(endIso));

  useEffect(() => {
    const id = window.setInterval(() => {
      setRem(computeRemaining(endIso));
    }, 1000);
    return () => window.clearInterval(id);
  }, [endIso]);

  if (rem.diff <= 0) {
    return null;
  }

  return (
    <div
      aria-label={`${label} ${rem.days} days ${rem.hours} hours ${rem.minutes} minutes`}
      className="inline-flex items-center gap-2 rounded-full border border-[#ffd875]/35 bg-black/70 px-3.5 py-1.5 text-xs text-white"
    >
      <Clock className="h-3.5 w-3.5 text-[#ffd875]" aria-hidden="true" />
      <span className="text-white/70">{label}</span>
      <span className="font-mono font-bold tabular-nums text-[#ffd875]">
        {rem.days}d {String(rem.hours).padStart(2, '0')}h {String(rem.minutes).padStart(2, '0')}m{' '}
        {String(rem.seconds).padStart(2, '0')}s
      </span>
    </div>
  );
}
