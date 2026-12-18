import Gallery from './Gallery.jsx';

export default function AccountCard({ account: a, telegram }) {
  const meta = [a.level && `Level ${a.level}`, a.rank].filter(Boolean).join(', ');
  const message = encodeURIComponent(`I want to buy: ${a.title} ($${a.price})`);

  return (
    <article className={a.sold ? 'card sold' : 'card'}>
      <Gallery images={a.images || []} title={a.title} />
      {a.video
        ? <video src={`/uploads/${a.video}`} controls preload="metadata" playsInline />
        : !a.images?.length && <div className="novideo">No video</div>}
      <div className="body">
        <h2>{a.title}</h2>
        {meta && <div className="meta">{meta}</div>}
        {a.description && <p>{a.description}</p>}
        <div className="foot">
          <span className="price">${a.price}</span>
          {a.sold
            ? <span className="tag">SOLD</span>
            : telegram && (
              <a className="btn" href={`https://t.me/${telegram}?text=${message}`} target="_blank" rel="noopener">
                Buy on Telegram
              </a>
            )}
        </div>
      </div>
    </article>
  );
}
