# UI/UX Craft Guidelines & Building Templates

> **Purpose:** Establish a repeatable, human-crafted visual language for `together-expenses` using **Tailwind CSS 4** and **PrimeVue 5** with zero new custom CSS. Every new view, card, chart, drawer, and settings screen must follow these patterns so the interface feels intentional, calm, and refined rather than generic or auto-generated.

---

## 1. Core Craft Principles ("Human-Built, Not Generic AI")

1. **Visual Restraint Over Decoration**
   - Avoid rainbow gradients, heavy neon glows, pulsing badges, or decorative illustrations that carry no data.
   - Use the emerald accent (`--accent` / `#38e2ab`) sparingly as a signal for primary actions, active selections, and positive financial progress—never paint every icon and border bright green.
   - Let spacing, typography weight, and hairline borders (`border-[var(--border)]`) create hierarchy before adding color.

2. **One Focal Point Per Surface**
   - Every section or modal has **one** primary action (`severity="primary"`) and **one** dominant visual anchor (hero metric, primary chart, or active selection grid).
   - Never place two solid primary buttons side-by-side in the same toolbar or card footer.

3. **Financial Legibility First**
   - Every monetary figure, percentage, date, and count MUST include `tabular-nums` so numbers align vertically and never jitter when values update.
   - Large KPI values use `font-heading` (`Richmond Display`) paired with a calm, uppercase micro-label (`text-[11px] font-semibold uppercase tracking-wider text-muted`).

4. **Surface Discipline (Maximum 2 Nesting Levels)**
   - Never stack card inside card inside card with three concentric borders.
   - Use **Tier 1** (`bg-[var(--surface)]`) for page sections and **Tier 2** (`bg-[var(--surface-card)]`) for items/KPI tiles inside a section. Inside Tier 2, use dividers (`border-t border-white/8`) or whitespace—not another bordered box.

5. **Tactile & Accessible Ergonomics (WCAG 2.2)**
   - Minimum `44×44px` (`min-h-11 min-w-11`) touch target for mobile interactive controls.
   - Every icon-only button requires both `aria-label` and `title`.
   - Prefer crisp `transition-colors duration-150` over bouncy or continuous animations.

---

## 2. Typography & Title Hierarchy

| Role | Element | Utility Recipe | Usage |
| :--- | :--- | :--- | :--- |
| **Page Title** | `<h1>` | `text-xl sm:text-3xl font-bold tracking-tight m-0 truncate` | Sticky header in `App.vue` only |
| **Section Title** | `<h2>` | `text-base sm:text-lg font-bold text-text m-0 leading-snug` | Top of every Tier-1 section |
| **Card / Tile Title** | `<h3>` | `text-sm sm:text-base font-semibold text-text m-0` | Sub-cards, selector cards, drawer headers |
| **Section Subtitle** | `<p>` | `text-xs text-muted m-0 leading-relaxed` | Single concise explanatory sentence under `<h2>` |
| **Micro-Label / Eyebrow** | `<span>` / `<label>` | `text-[11px] font-semibold uppercase tracking-wider text-muted` | Form field labels, KPI eyebrows, section tags |
| **Hero KPI Figure** | `<strong>` | `text-2xl sm:text-3xl font-bold font-heading tabular-nums tracking-tight text-text` | Primary period totals and balances |
| **Secondary KPI Figure** | `<strong>` | `text-lg sm:text-xl font-bold font-heading tabular-nums text-text` | Supporting metrics (averages, deltas, counts) |
| **Metadata / Helper** | `<small>` | `text-xs text-muted` | Transaction counts, hints, timestamps |

---

## 3. Three-Tier Card & Surface System

### Tier 1 — Section Container
Used for logical groups on a page (chart blocks, settings groups, filter toolbars).
```html
<section class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 md:p-6 shadow-sm space-y-4 min-w-0">
  <!-- Header + Content -->
</section>
```

### Tier 2 — Inner Card / KPI Tile / Interactive Option Card
Used inside Tier 1 containers for individual metrics, settings options, or selectable cards.
```html
<article class="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-3.5 sm:p-4 grid gap-1.5">
  <span class="text-[11px] font-semibold uppercase tracking-wider text-muted">Label</span>
  <strong class="text-xl font-bold font-heading tabular-nums text-text">$1,240.00</strong>
  <small class="text-xs text-muted">Supporting context</small>
</article>
```
- **Selected Interactive Card State:**
  `border-accent bg-[var(--success-bg)]/40 ring-1 ring-accent/40`
- **Highlighted PrimeVue Card (Max 1 per KPI group):**
  `<Card class="highlighted">`

### Tier 3 — Semantic Status Callout / Alert Banner
Used for budget warnings, AI alerts, privacy notices, and connection health results.
- **Success / On Track:** `bg-[var(--success-bg)] border-[var(--success-border)] text-[var(--success-colour)]`
- **Warning / Caution:** `bg-[var(--warning-bg)] border-[var(--warning-border)] text-[var(--warning-colour)]`
- **Danger / Over Budget:** `bg-[var(--danger-bg)] border-[var(--danger-border)] text-[var(--danger-colour)]`
- **Info / Neutral Notice:** `bg-[var(--info-bg)] border-[var(--info-border)] text-[var(--info-colour)]`

---

## 4. Button & Control Hierarchy

Always use PrimeVue `<Button>` (never raw `<button>`).

| Tier | Props | When to Use |
| :--- | :--- | :--- |
| **Primary CTA** | `severity="primary"` | Single most important action in view/form/drawer (Save, Analyze, Add Expense) |
| **Secondary Action** | `severity="secondary" variant="outlined"` | Peer actions (Export CSV, Test Connection, Cancel, Quick Presets) |
| **Subtle / Inline Action** | `severity="secondary" variant="text"` | Toolbar icon buttons, close buttons, refresh, reorder arrows |
| **Segmented Pill Group** | Container `p-1 rounded-xl bg-[var(--input-bg)] border border-[var(--border)]` + active `severity="primary"` / inactive `severity="secondary" variant="text"` | Timeframe selectors, tab switches, mode toggles |
| **Destructive Action** | `severity="danger" variant="outlined"` (or solid `severity="danger"` on confirmation) | Delete, Clear All, Remove Widget |

### Icon Sizing Rules
- **Inline / Tag / Chip icon:** `:size="14"`
- **Button icon:** `:size="16"`
- **Section Header icon (inside `w-9 h-9 rounded-xl bg-black/25 border border-white/8`):** `:size="18"` or `:size="20"`
- **Empty State / Brand Selector icon:** `:size="24"` to `:size="28"`

---

## 5. Copy-Paste Vue 3 SFC Building Templates

All templates follow strict SFC block order (`<template>` -> `<script setup lang="ts">`) and zero custom CSS.

### 5.1 Section Container with Icon Header & Action Slot
```vue
<template>
  <section class="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 md:p-6 shadow-sm space-y-4 min-w-0">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex items-start gap-3 min-w-0">
        <div class="w-9 h-9 rounded-xl bg-black/25 border border-white/8 text-accent flex items-center justify-center shrink-0">
          <Wallet :size="18" />
        </div>
        <div class="min-w-0 space-y-0.5">
          <h2 class="text-base sm:text-lg font-bold text-text m-0 leading-snug">{{ title }}</h2>
          <p class="text-xs text-muted m-0 leading-relaxed">{{ subtitle }}</p>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <Button type="button" size="small" severity="secondary" variant="outlined" @click="$emit('action')">
          <span>Action</span>
        </Button>
      </div>
    </div>

    <slot />
  </section>
</template>
```

### 5.2 Visual Option / Provider Selector Card Grid
Use for visual configuration choices (AI providers, presets, storage modes). Use `<Button>` or accessible `role="radio"` interactive containers with PrimeVue buttons so keyboard & screen readers work seamlessly.
```vue
<template>
  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" role="radiogroup" aria-label="Provider options">
    <Button
      v-for="option in options"
      :key="option.id"
      type="button"
      variant="text"
      severity="secondary"
      :aria-pressed="selected === option.id"
      class="flex! flex-col! items-start! justify-between! gap-3! p-4! rounded-2xl! border! text-left! transition-all! duration-150! min-h-[124px]!"
      :class="
        selected === option.id
          ? 'border-accent! bg-[var(--success-bg)]/40! ring-1! ring-accent/40!'
          : 'border-[var(--border)]! bg-[var(--surface-card)]! hover:border-white/20!'
      "
      @click="selected = option.id"
    >
      <div class="flex items-center justify-between gap-2 w-full">
        <div class="w-10 h-10 rounded-xl bg-black/30 border border-white/10 flex items-center justify-center shrink-0">
          <!-- Brand / Category Icon -->
        </div>
        <Tag v-if="option.badge" :value="option.badge" :severity="option.badgeSeverity" />
      </div>

      <div class="space-y-0.5 w-full">
        <span class="block text-sm font-bold text-text">{{ option.name }}</span>
        <span class="block text-xs text-muted leading-snug font-normal">{{ option.summary }}</span>
      </div>
    </Button>
  </div>
</template>
```

### 5.3 KPI Summary Strip
```vue
<template>
  <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
    <Card class="highlighted col-span-2 lg:col-span-1">
      <template #subtitle>Primary Metric</template>
      <template #content>
        <div class="grid gap-1">
          <strong class="text-2xl sm:text-3xl font-bold font-heading tabular-nums">$1,420.00</strong>
          <small class="text-xs opacity-80">18 transactions · -6% vs prior</small>
        </div>
      </template>
    </Card>

    <Card>
      <template #subtitle>Secondary Metric</template>
      <template #content>
        <div class="grid gap-1">
          <strong class="text-xl sm:text-2xl font-bold font-heading tabular-nums text-accent">+$650.00</strong>
          <small class="text-xs text-muted">31% savings rate</small>
        </div>
      </template>
    </Card>
  </div>
</template>
```

### 5.4 Drawer / Modal Anatomy (PrimeVue `<Drawer>`)
```vue
<template>
  <Drawer
    v-model:visible="visible"
    position="right"
    class="w-full! sm:w-[480px]! max-w-full!"
  >
    <template #header>
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="w-9 h-9 rounded-xl bg-[var(--success-bg)] text-accent flex items-center justify-center shrink-0">
          <SlidersHorizontal :size="18" />
        </div>
        <div class="min-w-0">
          <h3 class="text-base sm:text-lg font-bold text-text m-0 truncate">{{ title }}</h3>
          <p class="text-xs text-muted m-0 truncate">{{ subtitle }}</p>
        </div>
      </div>
    </template>

    <div class="space-y-5 pt-2 pb-6">
      <!-- Structured body -->
    </div>

    <template #footer>
      <div class="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border)]">
        <Button type="button" severity="secondary" variant="text" size="small" @click="reset">
          Reset
        </Button>
        <Button type="button" severity="primary" size="small" @click="visible = false">
          Done
        </Button>
      </div>
    </template>
  </Drawer>
</template>
```

### 5.5 Standard Empty, Loading & Error States
- **Empty State:** Dashed subtle border, muted icon (`24–28px`), 1 concise explanation line, optional single action button.
  `rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)]/50 p-6 text-center flex flex-col items-center gap-2`
- **Loading State:** Inline spinner (`animate-spin text-accent`) with honest status text describing the active operation.
- **Error State:** Tier-3 danger callout with `role="alert"`, clear cause, and an immediate `Retry` button (`severity="secondary" size="small"`).
