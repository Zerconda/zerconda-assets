# Going live on zerconda.com (Airo hosting, code from this repository)

Airo keeps hosting zerconda.com and the business side. All code lives here; the game and every
image and script load straight from GitHub Pages, so Airo only needs two small files.

## Put the site on Airo

| From this repository | On zerconda.com (Airo) |
|---|---|
| `index.html` | the home page (`/`) |
| `about.html` | `/about.html` (the footer links point here) |

Both files are complete web pages: in Airo, use a custom-code / HTML page and paste each file's
contents as-is. Nothing else needs copying: the background image, account code and the game
itself are fetched from `https://zerconda.github.io/zerconda-assets/`, so game updates
go live as soon as they are pushed. Re-copy the two files only when they change (Claude will say so).

The **Play** and **Log in** buttons open the game on GitHub Pages and hand over the player's name
(and their login, once accounts are on) in the link, because browsers keep each site's saved data
separate.

## Online accounts (Supabase, free tier) — optional

If Airo provides player accounts instead, tell Claude and the site will use those.

1. Go to https://supabase.com, sign up, and click **New project** (name it `zerconda`).
2. **SQL Editor → New query**: paste everything from `supabase/setup.sql` and click **Run**.
3. **Authentication → URL Configuration**: Site URL `https://zerconda.com`; add
   `https://zerconda.com` and `https://zerconda.github.io/zerconda-assets/` under Redirect URLs.
4. **Project Settings → API**: copy the **Project URL** and the **anon public** key and send them to
   Claude (the anon key is designed to be public), or paste them into `site/zerconda-config.js`.

The existing Admin login is separate and unchanged.
