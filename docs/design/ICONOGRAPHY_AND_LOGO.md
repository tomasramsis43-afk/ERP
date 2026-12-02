# Mizan ERP — Iconography & Logo

---

## 1. Icon system

- Source: `apps/web/components/Icon.tsx` — inline SVG registry, `<Icon name="…" size={18} />`.
- Grid: 24×24, stroke 1.7–2, rounded caps/joins, `currentColor`.
- Style: **outline only** (consistent with the existing set). No filled icons mixed in, except tiny status dots.
- Sizes: 16 (inline), 18 (default UI), 20 (nav), 24 (feature), 32 (empty state).
- Color inherits text color; active nav icons are white; muted icons use `--sub`.

### Adding an icon

1. Add a path entry to the registry in `Icon.tsx`.
2. Keep the 24px viewBox and stroke rules.
3. Name semantically (`invoice`, `stock`, `wallet`), not visually.
4. Verify RTL: mark directional icons (arrows, chevrons) as flippable.

### Directional icons

| Flip in RTL | Do not flip |
|---|---|
| arrow-left/right | search |
| chevron-left/right | user |
| back/forward | trash |
| indent/outdent | settings |

Implement with a `.icon-flip` class under `[dir='rtl']`.

---

## 2. Icon usage rules

- One icon per action label; don't stack icons.
- Icon-only buttons must have `aria-label` in Arabic.
- Don't use an icon to replace a clear label for destructive actions.
- Keep optical size consistent within a row.
- No emoji as UI icons.

---

## 3. Logo lockup

- **Mark:** rounded square (`--r-sm`), gradient `--grad`, white glyph.
- **Wordmark:** «ميزان» Cairo 800 + «لإدارة الأعمال» Cairo 500 in `--sub`.
- **Compact:** mark only (collapsed sidebar, favicon, app icon).
- **Full:** mark + wordmark (expanded sidebar, login).

### Clear space & minimum size

- Clear space ≥ height of «م».
- Mark minimum 24px; full lockup minimum 120px wide.
- Favicon: mark only, 32/180/512 exports.

---

## 4. Placement

- Sidebar top, inline-start, with the org/branch context below.
- Login: mark + wordmark on the art panel and/or card.
- Print documents: small mark + document title; never dominate.
- Never place the logo over a photo without a scrim.

---

## 5. Misuse

- Stretching/skewing.
- Recoloring the mark outside the gradient/white.
- Adding drop shadows or outlines.
- Rotating.
- Placing on low-contrast backgrounds.
- Replacing the wordmark with a different typeface.

---

## 6. App icons & PWA

- `manifest.json`: `theme_color #2f6bff`, `background_color #f5f7fd`.
- Maskable icon should keep the mark within the safe zone (80%).
- Dark mode icon may use the dark surface variant.

---

## 7. Checklist

- [ ] Consistent outline style.
- [ ] Correct size per context.
- [ ] Directional icons flip in RTL.
- [ ] Icon-only buttons labeled.
- [ ] Logo clear space respected.
- [ ] No misuse.
