import { Routes, Route } from 'react-router-dom'
import Layout from './components/layout/Layout'
import Dashboard from './pages/Dashboard'
import Recipes from './pages/Recipes'
import History from './pages/History'
import Devices from './pages/Devices'
import Support from './pages/Support'
import About from './pages/About'
import Settings from './pages/Settings'

function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/recipes" element={<Recipes />} />
        <Route path="/recipes/:type" element={<Recipes />} />
        <Route path="/history" element={<History />} />
        <Route path="/devices" element={<Devices />} />
        <Route path="/support" element={<Support />} />
        <Route path="/about" element={<About />} />
        <Route path="/settings" element={<Settings />} />
      </Routes>
    </Layout>
  )
}

export default App