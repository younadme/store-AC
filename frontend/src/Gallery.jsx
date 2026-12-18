import { useEffect, useRef, useState } from 'react';

// Cover photo on the card. Clicking it opens every photo of the account.
export default function Gallery({ images, title }) {
  const [open, setOpen] = useState(null); // index of the photo being viewed, or null
  const opener = useRef(null);
  if (!images.length) return null;

  return (
    <>
      <button type="button" className="cover" ref={opener} onClick={() => setOpen(0)} aria-label={`View ${images.length} photos of ${title}`}>
        <img className="photo" src={`/uploads/${images[0]}`} alt="" loading="lazy" />
        {images.length > 1 && <span className="count">{images.length} photos</span>}
      </button>
      {open !== null && (
        <Lightbox
          images={images}
          title={title}
          index={open}
          setIndex={setOpen}
          onClose={() => { setOpen(null); opener.current?.focus(); }}
        />
      )}
    </>
  );
}

function Lightbox({ images, title, index, setIndex, onClose }) {
  const last = images.length - 1;
  const go = (i) => setIndex(i < 0 ? last : i > last ? 0 : i);
  const closeRef = useRef(null);

  useEffect(() => {
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') go(index - 1);
      if (e.key === 'ArrowRight') go(index + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={`${title} photos`} onClick={onClose}>
      <div className="lb-top" onClick={(e) => e.stopPropagation()}>
        <span>{title}: {index + 1} of {images.length}</span>
        <button type="button" className="plain" ref={closeRef} onClick={onClose}>Close</button>
      </div>
      <div className="lb-main" onClick={(e) => e.stopPropagation()}>
        {images.length > 1 && <button type="button" className="plain lb-nav" onClick={() => go(index - 1)} aria-label="Previous photo">‹</button>}
        <img src={`/uploads/${images[index]}`} alt={`${title}, photo ${index + 1}`} />
        {images.length > 1 && <button type="button" className="plain lb-nav" onClick={() => go(index + 1)} aria-label="Next photo">›</button>}
      </div>
      {images.length > 1 && (
        <div className="lb-thumbs" onClick={(e) => e.stopPropagation()}>
          {images.map((n, i) => (
            <button type="button" key={n} className={i === index ? 'on' : ''} onClick={() => setIndex(i)} aria-label={`Photo ${i + 1}`}>
              <img src={`/uploads/${n}`} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
