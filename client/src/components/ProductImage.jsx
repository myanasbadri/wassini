import { ImageOff } from 'lucide-react';
import { thumbUrl } from '../lib/upload.js';

/** Square product picture, or a placeholder for products that have none yet. */
export default function ProductImage({ url, size = 64, className = '' }) {
  const box = { width: size, height: size };
  if (!url) {
    return (
      <span style={box} className={`flex shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400 ${className}`} aria-hidden>
        <ImageOff size={Math.round(size * 0.4)} strokeWidth={1.5} />
      </span>
    );
  }
  return <img src={thumbUrl(url, size)} alt="" loading="lazy" style={box} className={`shrink-0 rounded-xl bg-slate-100 object-cover ${className}`} />;
}
