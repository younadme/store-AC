const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

try { process.loadEnvFile(path.join(__dirname, '.env')); } catch {}

const PORT = process.env.PORT || 3000;
const PASSWORD = process.env.ADMIN_PASSWORD;
if (!PASSWORD || PASSWORD.length < 8 || PASSWORD === 'change-this-password') {
  console.error('Set ADMIN_PASSWORD (8+ characters, not the example) in the .env file.');
  process.exit(1);
}

const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'accounts.json');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const load = () => {
  const list = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : [];
  return list.map(({ image, ...x }) => ({ ...x, images: x.images || (image ? [image] : []) }));
};
const save = (list) => {
  fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(list, null, 2));
  fs.renameSync(DB_FILE + '.tmp', DB_FILE);
};

// accepts a username, @username, +phone number or a t.me link
const telegramName = (v = '') => v.trim().replace(/^(https?:\/\/)?t\.me\//i, '').replace(/^@/, '').replace(/[^\w+]/g, '');

// ---------- login sessions ----------
const sessions = new Map(); // token -> expiry time
const attempts = new Map(); // ip -> { count, until }
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest();
const getToken = (req) => /(?:^|;\s*)sid=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1];
const isAdmin = (req) => (sessions.get(getToken(req)) || 0) > Date.now();
const requireAdmin = (req, res, next) =>
  isAdmin(req) ? next() : res.status(401).json({ error: 'Please log in' });

const app = express();
app.use(express.json({ limit: '20kb' }));
app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); });
const SITE = path.join(__dirname, '..', 'frontend', 'dist'); // the built React app
app.use(express.static(SITE));
app.get('/admin', (req, res) => res.sendFile(path.join(SITE, 'index.html')));
app.use('/uploads', express.static(UPLOAD_DIR));

app.post('/api/login', (req, res) => {
  const ip = req.ip;
  let a = attempts.get(ip);
  if (!a || a.until < Date.now()) a = { count: 0, until: Date.now() + 15 * 60 * 1000 };
  if (a.count >= 5) return res.status(429).json({ error: 'Too many tries. Wait 15 minutes.' });

  if (!crypto.timingSafeEqual(hash(req.body?.password || ''), hash(PASSWORD))) {
    a.count++;
    attempts.set(ip, a);
    return res.status(401).json({ error: 'Wrong password' });
  }
  attempts.delete(ip);
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, Date.now() + 8 * 60 * 60 * 1000);
  const secure = process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';
  res.set('Set-Cookie', `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secure}`);
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => {
  sessions.delete(getToken(req));
  res.set('Set-Cookie', 'sid=; Path=/; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => res.json({ admin: isAdmin(req) }));
app.get('/api/config', (req, res) =>
  res.json({ shopName: process.env.SHOP_NAME || 'PUBG Account Shop', telegram: telegramName(process.env.TELEGRAM_USERNAME) }));
app.get('/api/accounts', (req, res) => res.json(load()));

// ---------- top banner image ----------
const BANNER_FILE = path.join(DATA_DIR, 'banner.txt');
const IMAGES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const bannerName = () => (fs.existsSync(BANNER_FILE) ? fs.readFileSync(BANNER_FILE, 'utf8') : '');
const bannerUpload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, 'banner-' + crypto.randomUUID() + IMAGES[file.mimetype]),
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) =>
    IMAGES[file.mimetype] ? cb(null, true) : cb(new Error('Image must be JPG, PNG or WEBP')),
}).single('banner');

app.get('/api/banner', (req, res) => res.json({ url: bannerName() ? `/uploads/${bannerName()}` : '/banner.jpg' }));
app.post('/api/banner', requireAdmin, (req, res) => {
  bannerUpload(req, res, (err) => {
    if (err || !req.file) return res.status(400).json({ error: err?.message || 'Choose an image' });
    const old = bannerName();
    fs.writeFileSync(BANNER_FILE, req.file.filename);
    if (old) fs.rmSync(path.join(UPLOAD_DIR, path.basename(old)), { force: true });
    res.json({ ok: true });
  });
});

// ---------- video upload ----------
const TYPES = { 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov' };
const MAX_IMAGE_MB = 10;
const MAX_IMAGES = 30;
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) =>
      cb(null, crypto.randomUUID() + (file.fieldname === 'images' ? IMAGES : TYPES)[file.mimetype]),
  }),
  limits: { fileSize: Number(process.env.MAX_VIDEO_MB || 100) * 1024 * 1024, files: MAX_IMAGES + 1 },
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'images') {
      return IMAGES[file.mimetype] ? cb(null, true) : cb(new Error('Image must be JPG, PNG or WEBP'));
    }
    return TYPES[file.mimetype] ? cb(null, true) : cb(new Error('Video must be MP4, WEBM or MOV'));
  },
}).fields([{ name: 'video', maxCount: 1 }, { name: 'images', maxCount: MAX_IMAGES }]);

const uploaded = (req) => Object.values(req.files || {}).flat();
const cleanUploads = (req) => uploaded(req).forEach((f) => removeVideo(f.filename));

const removeVideo = (name) => name && fs.rm(path.join(UPLOAD_DIR, path.basename(name)), { force: true }, () => {});

function readFields(body = {}) {
  const text = (v, max) => String(v ?? '').trim().slice(0, max);
  const item = {
    title: text(body.title, 80),
    price: Number(body.price),
    level: text(body.level, 20),
    rank: text(body.rank, 30),
    description: text(body.description, 1000),
    sold: body.sold === 'true' || body.sold === true,
  };
  if (!item.title) throw new Error('Title is required');
  if (!Number.isFinite(item.price) || item.price <= 0) throw new Error('Price must be more than 0');
  return item;
}

// create and edit share the same logic
function saveAccount(req, res) {
  upload(req, res, (err) => {
    try {
      if (err) {
        if (err.code === 'LIMIT_UNEXPECTED_FILE') throw new Error(`You can upload up to ${MAX_IMAGES} images at a time`);
        throw err;
      }
      const video = req.files?.video?.[0];
      const newImages = req.files?.images || [];
      const tooBig = newImages.find((f) => f.size > MAX_IMAGE_MB * 1024 * 1024);
      if (tooBig) throw new Error(`"${tooBig.originalname}" is over ${MAX_IMAGE_MB} MB`);

      const list = load();
      const old = req.params.id && list.find((x) => x.id === req.params.id);
      if (req.params.id && !old) {
        cleanUploads(req);
        return res.status(404).json({ error: 'Account not found' });
      }
      const fields = readFields(req.body);
      const item = old || { id: crypto.randomUUID(), createdAt: Date.now(), video: '', images: [] };

      let asked = [];
      try { asked = JSON.parse(req.body.removeImages || '[]'); } catch { /* ignore bad input */ }
      if (!Array.isArray(asked)) asked = [];
      const removed = item.images.filter((n) => asked.includes(n));
      const kept = item.images.filter((n) => !removed.includes(n));
      if (kept.length + newImages.length > MAX_IMAGES) {
        throw new Error(`An account can have up to ${MAX_IMAGES} images (it has ${kept.length}, you added ${newImages.length})`);
      }

      const oldVideo = item.video;
      Object.assign(item, fields);
      item.images = [...kept, ...newImages.map((f) => f.filename)];
      if (video) item.video = video.filename;
      if (!old) list.unshift(item);
      save(list);
      removed.forEach(removeVideo);
      if (video) removeVideo(oldVideo);
      res.json(item);
    } catch (e) {
      cleanUploads(req);
      res.status(400).json({ error: e.message });
    }
  });
}

app.post('/api/accounts', requireAdmin, saveAccount);
app.put('/api/accounts/:id', requireAdmin, saveAccount);
app.delete('/api/accounts/:id', requireAdmin, (req, res) => {
  const list = load();
  const item = list.find((x) => x.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Account not found' });
  removeVideo(item.video);
  item.images.forEach(removeVideo);
  save(list.filter((x) => x !== item));
  res.json({ ok: true });
});

app.listen(PORT, () => console.log(`Shop:  http://localhost:${PORT}\nAdmin: http://localhost:${PORT}/admin`));
