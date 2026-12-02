# PicoBrew Modern UI - Frontend Specification

## Overview

A complete React + Vite frontend modernization of the PicoBrew Pico application. Mobile-first design, real-time updates via existing SocketIO, improved graphs, and push notifications.

**Stack:**
- React 18 + Vite
- React Router v6
- Tailwind CSS v3
- Chart.js (via react-chartjs-2)
- Socket.IO Client
- React Query (data fetching)
- PWA support (vite-plugin-pwa)

---

## Design System

### Color Palette (Dark Theme - Primary)
```
Background:     #0f0f0f (near black)
Surface:       #1a1a1a (cards, panels)
Surface Alt:   #252525 (elevated elements)
Border:        #333333
Primary:       #f59e0b (amber - beer theme)
Primary Hover: #d97706
Secondary:     #3b82f6 (blue - for actions)
Accent:        #10b981 (green - success/active)
Warning:       #ef4444 (red - errors/alerts)
Text Primary:  #ffffff
Text Secondary:#a1a1aa
Text Muted:    #71717a
```

### Typography
- Headings: Inter (700, 600)
- Body: Inter (400, 500)
- Monospace: JetBrains Mono (for data/IDs)

### Spacing System
- Base unit: 4px
- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64

---

## Core Features

### 1. Dashboard (/)
- Real-time session cards with live graphs
- Quick action buttons (start/stop monitoring)
- Device status badges
- Mobile-friendly accordion layout
- Pull-to-refresh gesture

### 2. Session Monitoring
- Live graph updates via SocketIO
- Temperature/Gravity dual-axis charts
- Event markers on graphs
- Push notifications on session events
- Time remaining estimates

### 3. Recipe Management (/recipes)
- Grid view with recipe cards
- Search/filter functionality
- Import from RFID
- Archive/sync toggle
- Drag-and-drop reordering

### 4. Session History (/history)
- Paginated session list
- Filter by device type
- Advanced search by date/recipe
- Export functionality

### 5. Device Management (/devices)
- Device registration
- Alias configuration
- Firmware status
- Calibration tools

### 6. Notifications
- In-app toast notifications
- Browser push notifications (optional)
- Notification center with history
- Priority levels (info, warning, error)

---

## Pages & Components

### Layout
- **Sidebar** (desktop): Fixed 240px navigation
- **Bottom Nav** (mobile): Fixed bottom navigation
- **Top Bar**: Logo, search, notification bell, settings

### Routes
```
/                   - Dashboard (active sessions)
/recipes            - All recipes
/recipes/pico       - Pico recipes
/recipes/zymatic    - Zymatic recipes
/recipes/zseries    - ZSeries recipes
/history            - Session history
/devices            - Device management
/settings           - App settings
```

### Component Inventory

| Component | States | Notes |
|-----------|--------|-------|
| SessionCard | active, inactive, loading, error | Collapsible on mobile |
| LiveGraph | streaming, paused, no-data | Chart.js with real-time |
| RecipeCard | synced, archived, loading | Image + metadata |
| DeviceTile | online, offline, error | Status indicator |
| NotificationToast | info, success, warning, error | Auto-dismiss 5s |
| BottomNav | - | Mobile only |
| Sidebar | expanded, collapsed | Desktop only |
| SearchBar | idle, focused, loading | Debounced input |
| ActionButton | default, hover, loading, disabled | Primary/secondary |

---

## Data Flow

### Real-time Updates
- SocketIO connection on app mount
- Events: `brew_session_update`, `ferm_update`, `tilt_update`, `iSpindel_update`, `still_update`
- React Query for REST API calls with auto-refetch
- Optimistic updates for user actions

### State Management
- React Query for server state
- React Context for UI state (theme, sidebar)
- Local state for component-specific data

---

## Mobile-First Considerations

1. Touch-friendly targets (min 44px)
2. Swipe gestures for card actions
3. Bottom sheet modals on mobile
4. Responsive graphs (full width)
5. Collapsible sections by default
6. Pull-to-refresh on lists
7. Haptic feedback on actions

---

## Performance Targets

- First Contentful Paint: < 1.5s
- Time to Interactive: < 3s
- Lighthouse Performance: > 90
- Bundle size: < 200KB (initial)
- Lazy load routes
- Image optimization (WebP)

---

## API Integration

### REST Endpoints (existing)
- `GET /api/active_sessions` - Current sessions
- `GET /api/brew_history` - Brew history
- `GET /api/recipes` - All recipes
- `PUT /device/{uid}/sessions/{type}` - Start/stop monitoring
- `POST /recipes/{machine_type}` - Upload recipe
- etc.

### SocketIO Events (to emit)
- `brew_session_update` - Session data
- `ferm_update` - Fermentation data
- etc.

---

## Implementation Phases

### Phase 1: Foundation
- Vite + React setup
- Tailwind CSS configuration
- Layout components (Sidebar, BottomNav)
- Routing setup
- Theme system

### Phase 2: Core Pages
- Dashboard with session cards
- Recipe list pages
- Device management page

### Phase 3: Real-time Features
- SocketIO integration
- Live graphs
- Toast notifications

### Phase 4: Polish
- PWA setup
- Animations/transitions
- Mobile optimizations
- Performance tuning

---

## Technical Notes

### Backend Compatibility
- Flask + Flask-SocketIO remains unchanged
- React app can be served by Flask or run separately
- CORS configured for both origins
- Session/auth handled via existing mechanisms

### Deployment Options
1. **Embedded**: Flask serves React build from `/static`
2. **Separate**: React on port 3000, Flask on port 80, Nginx proxy
3. **Docker**: Separate containers with Docker Compose

---

## File Structure

```
frontend/
├── public/
├── src/
│   ├── components/
│   │   ├── layout/
│   │   │   ├── Sidebar.jsx
│   │   │   ├── BottomNav.jsx
│   │   │   ├── TopBar.jsx
│   │   │   └── Layout.jsx
│   │   ├── dashboard/
│   │   │   ├── SessionCard.jsx
│   │   │   ├── LiveGraph.jsx
│   │   │   └── QuickActions.jsx
│   │   ├── recipes/
│   │   │   ├── RecipeCard.jsx
│   │   │   └── RecipeGrid.jsx
│   │   ├── common/
│   │   │   ├── Button.jsx
│   │   │   ├── Card.jsx
│   │   │   ├── Toast.jsx
│   │   │   └── Badge.jsx
│   │   └── graphs/
│   │       └── ChartConfig.jsx
│   ├── pages/
│   │   ├── Dashboard.jsx
│   │   ├── Recipes.jsx
│   │   ├── History.jsx
│   │   ├── Devices.jsx
│   │   └── Settings.jsx
│   ├── hooks/
│   │   ├── useSocket.js
│   │   ├── useSessions.js
│   │   └── useNotifications.js
│   ├── services/
│   │   ├── api.js
│   │   └── socket.js
│   ├── context/
│   │   └── ThemeContext.jsx
│   ├── styles/
│   │   └── index.css
│   ├── App.jsx
│   └── main.jsx
├── index.html
├── vite.config.js
├── tailwind.config.js
└── package.json
```