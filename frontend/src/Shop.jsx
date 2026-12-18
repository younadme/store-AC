import { useEffect, useState } from 'react';
import { api } from './api.js';
import AccountCard from './AccountCard.jsx';

export default function Shop() {
  const [config, setConfig] = useState({ shopName: 'PUBG Account Shop', telegram: '' });
  const [accounts, setAccounts] = useState(null);
  const [banner, setBanner] = useState('/banner.jpg');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('new');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api('/api/config'), api('/api/accounts'), api('/api/banner')])
      .then(([c, list, b]) => {
        setConfig(c);
        setAccounts(list);
        setBanner(b.url);
        document.title = c.shopName;
      })
      .catch((e) => setError(e.message));
  }, []);

  const shown = (accounts || [])
    .filter((a) => `${a.title} ${a.rank} ${a.description}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => a.sold - b.sold ||
      (sort === 'low' ? a.price - b.price : sort === 'high' ? b.price - a.price : b.createdAt - a.createdAt));

  return (
    <>
      <header><h1>{config.shopName}</h1></header>
      <main>
        <section className="hero">
          <img className="banner" src={banner} alt="DAVANX Gaming: buy and sell PUBG accounts and top up UC" />
          <div>
            <h2>Choose your next PUBG account</h2>
            <p>Watch each account's video, check the price, then message us on Telegram to buy.</p>
            <a className="btn" href="#accounts">See accounts</a>
          </div>
        </section>
        <div className="toolbar" id="accounts">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search accounts, skins, rank…" aria-label="Search" />
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
            <option value="new">Newest</option>
            <option value="low">Price: low to high</option>
            <option value="high">Price: high to low</option>
          </select>
        </div>
        {error && <p className="msg">{error}</p>}
        {accounts && shown.length === 0 && <p>No accounts found.</p>}
        <div className="grid">
          {shown.map((a) => <AccountCard key={a.id} account={a} telegram={config.telegram} />)}
        </div>
      </main>
    </>
  );
}
