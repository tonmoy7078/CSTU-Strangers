# CSTU Strangers

A responsive anonymous stranger-chat starter inspired by the supplied reference screenshot.

## Included
- Dark purple responsive landing page
- Anonymous chat interface, text, emoji and image preview
- Next / End chat controls
- Light/dark theme
- Supabase integration scaffold and SQL schema

## Run the preview
Open `index.html` in a modern browser. Without Supabase credentials it runs in **demo mode**. Demo mode is only a UI preview; messages do not reach other visitors.

## Enable real multi-user chat
1. Create a project at https://supabase.com.
2. In Supabase, open SQL Editor and run all contents of `supabase.sql`.
3. In `app.js`, set `SUPABASE_URL` and `SUPABASE_ANON_KEY` from Project Settings → API.
4. Enable Realtime for the `messages` table if it is not enabled automatically.
5. Deploy this folder to a static host (for example Netlify, Vercel, or Cloudflare Pages).

## Important before public launch
This is a starter, not a production-safe anonymous chat service. The SQL policies are deliberately permissive for a quick prototype. Before opening it publicly, implement server-verified room membership, queue locking/matching hardening, message size limits, image storage (do not send base64 data URLs in production), rate limits, spam prevention, reporting/blocking workflows, moderation, age-appropriate safeguards, privacy notice, and abuse response. Never promise complete anonymity; hosting and network providers may process technical metadata.
