import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const MAX_IMAGES = 30;
const EMPTY = { title: '', price: '', level: '', rank: '', description: '', sold: false };

export default function Admin() {
  const [admin, setAdmin] = useState(null);

  useEffect(() => { api('/api/me').then((r) => setAdmin(r.admin)).catch(() => setAdmin(false)); }, []);

  const logout = async () => { await api('/api/logout', { method: 'POST' }); setAdmin(false); };

  return (
    <>
      <header>
        <h1>Admin</h1>
        <div><a href="/">View shop</a> {admin && <button className="plain" onClick={logout}>Log out</button>}</div>
      </header>
      <main>
        {admin === false && <Login onDone={() => setAdmin(true)} />}
        {admin && <Dashboard />}
      </main>
    </>
  );
}

function Login({ onDone }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      onDone();
    } catch (err) { setError(err.message); }
  };

  return (
    <form className="panel" onSubmit={submit}>
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Admin password" required />
      <button>Log in</button>
      <p className="msg">{error}</p>
    </form>
  );
}

function Dashboard() {
  const [accounts, setAccounts] = useState([]);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');

  const refresh = () => api('/api/accounts').then(setAccounts).catch((e) => setError(e.message));
  useEffect(() => { refresh(); }, []);

  const remove = async (a) => {
    if (!window.confirm(`Delete "${a.title}"?`)) return;
    try {
      await api(`/api/accounts/${a.id}`, { method: 'DELETE' });
      setEditing(null);
      refresh();
    } catch (e) { setError(e.message); }
  };

  return (
    <>
      <BannerForm />
      <AccountForm
        key={editing?.id || 'new'}
        account={editing}
        onSaved={() => { setEditing(null); refresh(); }}
        onCancel={() => setEditing(null)}
      />
      <div id="rows">
        {error && <p className="msg">{error}</p>}
        {accounts.map((a) => (
          <div className="row" key={a.id}>
            <span>{a.title}, ${a.price}{a.sold && ' (SOLD)'}</span>
            <span>
              <button className="plain" onClick={() => { setEditing(a); window.scrollTo(0, 0); }}>Edit</button>{' '}
              <button className="plain" onClick={() => remove(a)}>Delete</button>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

function AccountForm({ account, onSaved, onCancel }) {
  const [fields, setFields] = useState(account || EMPTY);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [removed, setRemoved] = useState([]);
  const [pending, setPending] = useState([]); // images chosen but not saved yet: { file, url }
  const picked = pending.length;
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  useEffect(() => () => pendingRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);
  const existing = account?.images || [];
  const kept = existing.filter((n) => !removed.includes(n));
  const toggle = (n) => setRemoved((r) => (r.includes(n) ? r.filter((x) => x !== n) : [...r, n]));

  // every pick adds to the list, so images can be chosen in several rounds
  const addFiles = (list) => {
    const same = (a, b) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
    const notes = [];
    const next = [...pending];
    let room = MAX_IMAGES - kept.length - next.length;
    for (const file of list) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { notes.push(`${file.name} is not a JPG, PNG or WEBP image`); continue; }
      if (file.size > 10 * 1024 * 1024) { notes.push(`${file.name} is over 10 MB`); continue; }
      if (next.some((p) => same(p.file, file))) continue;
      if (room <= 0) { notes.push(`only ${MAX_IMAGES} images fit in one account`); break; }
      next.push({ file, url: URL.createObjectURL(file) });
      room--;
    }
    setPending(next);
    setStatus(notes.length ? `Skipped: ${[...new Set(notes)].join('; ')}` : '');
  };
  const dropPending = (url) => {
    URL.revokeObjectURL(url);
    setPending((list) => list.filter((p) => p.url !== url));
  };
  const clearPending = () => {
    pending.forEach((p) => URL.revokeObjectURL(p.url));
    setPending([]);
  };

  const bind = (name) => ({
    name,
    value: fields[name],
    onChange: (e) => setFields({ ...fields, [name]: e.target.value }),
  });

  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    data.delete('images');
    pending.forEach((p) => data.append('images', p.file));
    if (kept.length + picked > MAX_IMAGES) {
      setStatus(`An account can have up to ${MAX_IMAGES} images. Remove some or choose fewer.`);
      return;
    }
    data.append('removeImages', JSON.stringify(removed));
    setBusy(true);
    setStatus(picked ? `Uploading ${picked} image${picked > 1 ? 's' : ''}…` : 'Saving…');
    try {
      await api(account ? `/api/accounts/${account.id}` : '/api/accounts', { method: account ? 'PUT' : 'POST', body: data });
      form.reset();
      setFields(EMPTY);
      clearPending();
      setRemoved([]);
      setStatus('Saved');
      onSaved();
    } catch (err) { setStatus(err.message); }
    setBusy(false);
  };

  return (
    <form className="panel" id="editor" onSubmit={submit}>
      <strong>{account ? `Edit: ${account.title} (leave images or video empty to keep the current ones)` : 'Add account'}</strong>
      <input {...bind('title')} placeholder="Title (e.g. M416 Glacier account)" maxLength="80" required />
      <input {...bind('price')} type="number" min="0.01" step="0.01" placeholder="Price (USD)" required />
      <input {...bind('level')} placeholder="Level" maxLength="20" />
      <input {...bind('rank')} placeholder="Rank (e.g. Conqueror)" maxLength="30" />
      <textarea {...bind('description')} placeholder="Skins, outfits, other details" rows="4" maxLength="1000" />
      {existing.length > 0 && (
        <div>
          <p className="hint">Current images ({kept.length} kept). Click one to remove or restore it.</p>
          <div className="thumbs">
            {existing.map((n) => (
              <button type="button" key={n} className={removed.includes(n) ? 'thumb off' : 'thumb'} onClick={() => toggle(n)}
                aria-pressed={removed.includes(n)} aria-label={removed.includes(n) ? 'Restore image' : 'Remove image'}>
                <img src={`/uploads/${n}`} alt="" />
                <span>{removed.includes(n) ? 'Will be removed' : 'Remove'}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
        Add images (JPG, PNG or WEBP, up to 10 MB each, {MAX_IMAGES} per account). You can add more than once, or drop files here.
        <input type="file" multiple accept="image/jpeg,image/png,image/webp"
          onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
      </label>
      {picked > 0 && (
        <div>
          <p className="hint">{picked} new image{picked > 1 ? 's' : ''} ready ({kept.length + picked} of {MAX_IMAGES} in this account). They upload when you click Save.</p>
          <div className="thumbs">
            {pending.map((p) => (
              <button type="button" key={p.url} className="thumb" onClick={() => dropPending(p.url)} aria-label={`Remove ${p.file.name}`}>
                <img src={p.url} alt="" />
                <span>Remove</span>
              </button>
            ))}
          </div>
          <p><button type="button" className="plain" onClick={clearPending}>Remove all new images</button></p>
        </div>
      )}
      <label>Video (MP4, WEBM or MOV)<input name="video" type="file" accept="video/mp4,video/webm,video/quicktime" /></label>
      <label>
        <input name="sold" type="checkbox" value="true" checked={fields.sold} onChange={(e) => setFields({ ...fields, sold: e.target.checked })} /> Sold
      </label>
      <div>
        <button disabled={busy}>Save</button>{' '}
        <button type="button" className="plain" onClick={() => { setFields(EMPTY); setStatus(''); clearPending(); setRemoved([]); onCancel(); }}>Clear</button>
      </div>
      <p className="msg" role="status">{status}</p>
    </form>
  );
}

function BannerForm() {
  const [url, setUrl] = useState('/banner.jpg');
  const [status, setStatus] = useState('');
  const load = () => api('/api/banner').then((b) => setUrl(b.url)).catch((e) => setStatus(e.message));
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    setStatus('Uploading…');
    try {
      await api('/api/banner', { method: 'POST', body: new FormData(form) });
      form.reset();
      await load();
      setStatus('Banner changed');
    } catch (err) { setStatus(err.message); }
  };

  return (
    <form className="panel" id="bannerForm" onSubmit={submit}>
      <strong>Top banner image</strong>
      <img className="preview" src={url} alt="Current banner" />
      <label>New image (JPG, PNG or WEBP, up to 10 MB)<input name="banner" type="file" accept="image/jpeg,image/png,image/webp" required /></label>
      <div><button>Change banner</button></div>
      <p className="msg" role="status">{status}</p>
    </form>
  );
}
