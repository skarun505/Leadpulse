// src/App.tsx
// Authenticated shell: shows Login (via AuthGuard) until signed in, then the Dashboard.
import AuthGuard from './components/AuthGuard';
import Dashboard from './pages/Dashboard';

export default function App() {
  return (
    <AuthGuard>
      <Dashboard />
    </AuthGuard>
  );
}
