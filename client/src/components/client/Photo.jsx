import { thumbUrl } from '../../lib/upload.js';

/**
 * Photo that fills its box (the parent sets the size and radius).
 * Without a URL it shows a mist panel with the given icon, so cards keep their shape.
 * width/height: the CSS size of the box, used to ask Cloudinary for a cropped copy.
 */
export default function Photo({ url, width, height, Icon, className = '' }) {
  if (!url) {
    return (
      <span className={`flex size-full items-center justify-center bg-(--tint) text-(--brand) ${className}`} aria-hidden>
        {Icon && <Icon size={Math.min(48, Math.round(Math.min(width, height) * 0.3))} strokeWidth={1.5} />}
      </span>
    );
  }
  return <img src={thumbUrl(url, width, height)} alt="" loading="lazy" className={`size-full bg-(--tint) object-cover ${className}`} />;
}
