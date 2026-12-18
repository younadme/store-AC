# PUBG Account Shop (React + Node.js)

## Run
1. Install Node.js 22.12 or newer.
2. Copy `backend/.env.example` to `backend/.env`. Set ADMIN_PASSWORD and TELEGRAM_USERNAME.
3. In the main folder:

       npm run setup     (first time only)
       npm start

Shop: http://localhost:3000  |  Admin: http://localhost:3000/admin

## Folders
- `frontend/src` : React pages. After changing them, run `npm run build`.
- `backend` : Express API. Listings are in `backend/data`, videos in `backend/uploads`. Back these up.

## Images
Each account can have up to 30 images (JPG, PNG or WEBP, 10 MB each). In the admin page, select many files at once.
On the shop, the first image is the cover, and clicking it opens a gallery.

## Before you sell
KRAFTON does not allow selling PUBG accounts, so they can be banned. Sell only accounts you own,
and never put account passwords in a listing.
