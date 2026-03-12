# exp-banana Phase 8-9 Mission Prompt

**Created:** 2026-03-12
**Project:** exp-banana (NanoBanana Image Generation Website)
**Current Status:** Phases 0-7 complete (71%) → Phase 8-9 in progress (80%)

---

## Your Mission

Complete the final phases of the NanoBanana image generation website:

### Phase 8: Error Boundaries & Loading States
- Add React error boundaries around key components
- Implement loading skeletons/spinners for async operations
- Handle API failures gracefully with user-friendly messages
- Add retry mechanisms for failed requests

### Phase 9: UI/UX Polish
- Review and refine visual design
- Ensure mobile responsiveness
- Add smooth transitions and animations
- Polish form inputs, buttons, and interactive elements
- Conduct end-to-end testing of the full flow

---

## Important Context

### Project Location
`/home/il/.openclaw/workspace/exp-banana/`

### Tech Stack
- Next.js 14 (App Router)
- TypeScript
- Drizzle ORM + PostgreSQL (Vercel)
- AWS S3 / Vercel Blob for storage
- Gemini/OpenAI image generation APIs

### Key Files
- `app/page.tsx` - Main studio interface
- `components/` - UI components
- `lib/` - Utility functions
- `app/api/` - Backend routes

### Progress Tracker
**Always update** `docs/NANOBANANA_PROGRESS_TRACKER.md` when:
- A phase completes
- Significant progress is made
- blockers or issues arise

### Testing
- Use `npm run dev` to test locally
- Test full user flow: upload → analyze → generate → view history

---

## Warnings & Gotchas

⚠️ **ALWAYS commit progress updates to the MD file** - Don't just report verbally
⚠️ **Test locally before committing** - Run typecheck and verify builds
⚠️ **Don't break existing functionality** - Phases 0-7 work, maintain them
⚠️ **Check env variables** - Some features may need API keys configured
⚠️ **Watch for rate limits** - Image generation APIs have quotas

---

## Definition of Done

**Phase 8:**
- [ ] Error boundaries around upload, analyze, generate components
- [ ] Loading states for all async operations
- [ ] User-friendly error messages
- [ ] Retry buttons for failed operations

**Phase 9:**
- [ ] Mobile responsive design verified
- [ ] Smooth animations/transitions
- [ ] E2E flow works: upload → analyze → generate → history
- [ ] No console errors in production build

---

## Commit Convention

When making progress:
```bash
git add -A
git commit -m "feat: [what you did]"
git push
```

Update progress tracker after each commit.
