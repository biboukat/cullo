# Project Specification: Cullo — On-Device Photo Swipe Cleaner

## 1. Project Overview & Core Philosophy
**Cullo** is a cross-platform mobile utility (iOS & Android) that turns camera roll cleanup into a fast, tactile card-swiping experience ("Tinder for your gallery").
- **100% Privacy-First:** Zero cloud uploads, zero accounts, zero external servers. All media indexing, state tracking, and ML analysis happen strictly on-device.
- **Anti-Subscription Model:** Freemium with a soft swipe limit, unlocked via a transparent Lifetime purchase ($7.99–$14.99) or optional Annual plan ($9.99/yr) via RevenueCat. No intrusive ads.

## 2. Tech Stack & Architecture
- **Framework:** React Native with **Expo SDK** (TypeScript, strict mode).
- **Navigation:** Expo Router (file-based routing).
- **Animations & Gestures:** `react-native-reanimated` (v3+) and `react-native-gesture-handler` running at 60/120 FPS on the UI thread.
- **Media Access:** `expo-media-library` for reading assets, fetching metadata (file size, creation date, mediaType), managing albums, and executing batch deletions.
- **Local Persistence:** `react-native-mmkv` for ultra-fast key-value storage (swipe history, staged-for-deletion asset IDs, free tier counters, user preferences).
- **Monetization:** `react-native-purchases` (RevenueCat) — stubbed in MVP Stage 1–3, wired in Stage 4.

## 3. Critical Engineering & Performance Rules (STRICT)
1. **Prevent Out-Of-Memory (OOM) Crashes:**
   - NEVER load full-resolution images (`asset.uri` without sizing) into the swipe deck stack.
   - Always render low/medium-resolution cached thumbnails for the card deck (using `expo-image` with `cachePolicy="memory-disk"` and explicit target dimensions). Load full resolution ONLY if the user explicitly pinches to zoom.
2. **Pre-fetching Window:**
   - Keep only **3 cards** mounted in the DOM at any time (Current, Next, Back) to ensure zero frame drops on libraries with 20,000+ photos.
3. **Safe Two-Step Deletion:**
   - Swiping Left NEVER deletes a file immediately. It adds the `asset.id` and `fileSize` to a local `stagedForDeletion` queue in MMKV and removes the card from the active deck.
   - Actual deletion happens ONLY on the Trash Review screen via `MediaLibrary.deleteAssetsAsync(assetIds)`, which triggers the native iOS/Android system confirmation dialog and moves files to the OS "Recently Deleted" album.
4. **Undo Stack:**
   - Maintain an in-memory + MMKV action history stack (`KEEP`, `STAGE_DELETE`, `FAVORITE`) so the user can tap `Undo` to smoothly animate the previous card back onto the top of the deck.

## 4. UI/UX & Gesture Mechanics
- **Home Screen (Decks):**
  - Displays total library size & estimated reclaimable storage.
  - **Smart Decks / Categories:**
    - *By Month/Year* (e.g., "December 2025 — 342 items")
    - *Screenshots* (`mediaSubtypes` / screenshot album)
    - *Large Videos* (sorted by file size descending)
    - *On This Day* (photos from the same month/day in previous years)
- **Swipe Deck Screen:**
  - **Swipe Left:** Stage for deletion (Red tint overlay + Trash icon).
  - **Swipe Right:** Keep photo (Green tint overlay + Check icon; marks asset ID as `reviewed` in MMKV so it doesn't reappear).
  - **Swipe Up:** Add to Favorites (Gold/Yellow tint overlay + Star/Crown icon; calls `MediaLibrary.addAssetsToAlbumAsync` or system favorite toggle).
  - **Top HUD:** Progress bar for current deck, live counter of staged storage (`e.g., "1.2 GB staged"`), and Trash Bin button with badge count.
  - **Bottom Controls:** Accessible tap buttons mirroring gestures (`Delete`, `Undo`, `Favorite`, `Keep`).
- **Trash Review Screen:**
  - 3-column thumbnail grid of all `stagedForDeletion` assets.
  - Tapping a thumbnail restores it (removes from queue).
  - Primary CTA Button: `"Free Up [X.XX] GB ([N] items)"` -> triggers native batch delete.

## 5. Phased Implementation Plan for Antigravity
Execute strictly phase-by-phase. Do not proceed to the next phase until the current phase compiles cleanly and passes verification.

- **Phase 1: Foundation & Media Indexing**
  - Initialize Expo TypeScript project with `expo-router`, `expo-media-library`, `expo-image`, `react-native-mmkv`, `react-native-reanimated`, `react-native-gesture-handler`.
  - Build permission onboarding screen (handling limited vs. full gallery access gracefully).
  - Build a media indexing service that groups user assets into Decks (Months, Screenshots, Large Videos) without blocking the JS thread.
- **Phase 2: 60FPS Swipe Engine & State Management**
  - Build the `SwipeCard` and `CardDeck` components using Reanimated shared values and Gesture Handler Pan gestures.
  - Implement Left / Right / Up thresholds, spring physics, dynamic color overlays, and the `Undo` action stack.
  - Persist `reviewedIds` and `stagedDeleteIds` in MMKV.
- **Phase 3: Safe Trash Review & Freemium Gate**
  - Build the Trash Review grid with live storage calculation (`bytes` -> `MB/GB`).
  - Connect `MediaLibrary.deleteAssetsAsync` and show a celebratory summary screen after deletion ("You reclaimed 2.4 GB!").
  - Implement soft freemium counter (200 free swipes) + clean Paywall UI modal (Lifetime $9.99 vs Annual $9.99/yr).
- **Phase 4: Native On-Device ML Burst Grouping (iOS & Android)**
  - Create a local Expo Native Module (`expo-module`) for burst/duplicate detection.
  - Group photos taken within <5 seconds of each other and score sharpness/blur (Apple Vision on iOS, Laplacian variance / ML Kit on Android) to highlight the "Best Shot".

## 6. Coding Standards
- Functional components with clean custom hooks (`useMediaDecks`, `useSwipeQueue`, `useStorageStats`).
- Strict TypeScript interfaces for all media assets, swipe actions, and deck models.
- Dark-mode-first minimalist aesthetic (high contrast, clean typography, haptic feedback via `expo-haptics` on swipe threshold crossings).
