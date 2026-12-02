# PicoBrew Frontend

A modern React + Vite frontend for the PicoBrew brewing server.

## Tech Stack

- **React 18** - UI framework
- **Vite** - Build tool & dev server
- **Tailwind CSS** - Styling
- **Chart.js** - Graphs (via react-chartjs-2)
- **React Query** - Data fetching & caching
- **Socket.IO Client** - Real-time updates
- **React Router v6** - Routing
- **Lucide React** - Icons
- **PWA** - Offline support (optional)

## Getting Started

### Install dependencies

```bash
cd frontend
npm install
```

### Development

```bash
npm run dev
```

The app runs on `http://localhost:3000` and proxies API requests to `http://localhost:80`.

### Build for production

```bash
npm run build
```

Output goes to `../app/static/react/` which Flask serves.

## Pages

- `/` - Dashboard (real-time session monitoring)
- `/recipes` - Recipe management
- `/history` - Session history
- `/devices` - Device management
- `/settings` - App settings

## Features

- Mobile-first responsive design
- Real-time updates via Socket.IO
- Dark theme with amber accent (beer-inspired)
- Touch-friendly UI
- Live graphs with Chart.js
- Toast notifications
- PWA support

## Integration with Flask Backend

The frontend expects the existing Flask backend at port 80. API endpoints and Socket.IO events should work with the existing routes.

### API Endpoints Used

- `GET /` - Dashboard data
- `GET /pico_recipes` - Pico recipes
- `GET /zymatic_recipes` - Zymatic recipes
- `GET /zseries_recipes` - ZSeries recipes
- `GET /brew_history` - Session history
- `PUT /device/{uid}/sessions/{type}` - Start/stop session

### Socket.IO Events

- `brew_session_update` - Brew data update
- `ferm_update` - Fermentation update
- `tilt_update` - Tilt hydrometer update
- `iSpindel_update` - iSpindel update
- `still_update` - Still update

## Customization

### Colors

Edit `tailwind.config.js` to change the color scheme:

```js
colors: {
  primary: '#f59e0b',  // Amber
  // ...etc
}
```

### Theming

CSS variables are defined in `src/styles/index.css`:

```css
:root {
  --background: #0f0f0f;
  --surface: #1a1a1a;
  // ...etc
}
```

## Deployment Options

### Option 1: Embedded (Flask serves React)

Build the React app and Flask will serve it from `/static/react/`. No configuration needed.

### Option 2: Separate Ports

Run React on port 3000, Flask on port 80, with Nginx as reverse proxy.

### Option 3: Docker

Separate containers for frontend and backend, connected via Docker network.

## TODO

- [ ] Connect API endpoints properly
- [ ] Test Socket.IO events
- [ ] Add more pages (login, profile, etc.)
- [ ] Implement actual recipe import/export
- [ ] Add more graph types
- [ ] Push notifications (service worker)
- [ ] Mobile app-like gestures (swipe, pull-to-refresh)
- [ ] Add actual notifications panel UI
- [ ] Implement history page fully (parse HTML response or add JSON endpoint)