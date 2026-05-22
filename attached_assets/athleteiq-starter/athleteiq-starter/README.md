# AthleteIQ Starter App

This is a real React/Vite starter version of your athlete performance tracking app. It keeps the look and intent of your prototype, but restructures it into a scalable app foundation.

## What is included

- Mobile-first React app
- Athlete profile
- Performance session logging
- Best-ever tracking
- Latest vs previous comparison
- Trend charts using Recharts
- AthleteIQ composite score
- Demo rankings with verified/unverified badges
- Print/export report button
- Local demo storage so it works immediately
- Supabase-ready schema for future cloud accounts, coach access, proof uploads, and verified rankings

## Run locally

```bash
npm install
npm run dev
```

Then open the local Vite URL.

## Recommended next steps

1. Create a Supabase project.
2. Run `supabase/schema.sql` in Supabase SQL Editor.
3. Create a `.env` file from `.env.example`.
4. Add real auth screens.
5. Replace localStorage with Supabase reads/writes.
6. Add Supabase Storage for Freelap screenshots, camp results, and testing videos.
7. Replace demo ranking data with verified database records.

## Environment variables

```bash
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

## Product direction

The core concept should be positioned as verified athlete development and rankings, not just a workout tracker. The app should become a place where athletes, parents, and coaches can track performance, verify results, compare against peers, and generate clean recruiting reports.
