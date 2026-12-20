# iglearn — Instagram UI / Insights Editor (Educational Project)

> **Educational purpose only.** This project was built purely for learning —
> to study how a social-media-style interface, an insights dashboard, and a
> small self-hosted backend work. It is **not** affiliated with, endorsed by,
> or connected to Instagram or Meta in any way.

## What this is

A learning project that recreates an Instagram-like profile and reel-insights
interface so the author can practice:

- Building a mobile-first React-style frontend (profile grid, reels, stories)
- Designing an "insights editor" screen (views, likes, comments, shares,
  saves, reposts, percentage rates, and a views-over-time graph)
- Writing a small self-hosted Node.js backend with a local SQLite database
- Access-key based login, device binding, and admin notifications via a
  Telegram bot
- Deploying behind Nginx with HTTPS on a small VPS

All data shown in the app is sample/demo data entered by the user for
practice. The project does not collect anyone's Instagram password or
credentials, and it must not be used to impersonate any person or brand.

## Important disclaimer

- This is **not a phishing page** and must never be used as one.
- It does not ask for, store, or transmit Instagram/Meta login credentials.
- Do not use this code to deceive, impersonate, or defraud anyone.
- "Instagram" is a trademark of Meta Platforms, Inc. This project is an
  independent educational exercise and is not affiliated with Meta.

## Project structure

```
frontend/   Built web app (HTML/CSS/JS) served as static files
backend/    Node.js API server (SQLite, access keys, Telegram bot webhook)
deploy/     Nginx/systemd templates and overlay scripts
DEPLOY.md   Step-by-step deployment notes
```

## Running it (for learning)

1. Read `DEPLOY.md` for the full setup.
2. Copy the example env file and fill in your own values — never commit
   real secrets.
3. Serve `frontend/` with any static server and run the backend with Node 22.

## License / use

For personal learning and experimentation only. No warranty. If you fork
this, keep the educational disclaimer and do not present it as an official
product.
