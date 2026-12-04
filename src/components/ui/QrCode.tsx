import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** رمز QR يُولد محليًا (لا يرسل الرابط لأي خدمة خارجية) */
export function QrCode({ value, size = 128, className }: { value: string; size?: number; className?: string }) {
  const [src, setSrc] = useState<string>('');
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, { width: size * 2, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0b3a46', light: '#ffffff' } })
      .then((u) => alive && setSrc(u)).catch(() => setSrc(''));
    return () => { alive = false; };
  }, [value, size]);
  if (!src) return <div style={{ width: size, height: size }} className="animate-pulse rounded bg-stone-100" aria-hidden />;
  return <img src={src} width={size} height={size} alt="رمز QR" className={className} />;
}
