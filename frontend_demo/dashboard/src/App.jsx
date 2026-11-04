import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import Layout from './components/Layout';
import Login from './pages/Login';
import Home from './pages/Home';
import NewRequest from './pages/NewRequest';
import Request from './pages/Request';
import TechStack from './pages/TechStack';

function Protected({ children, role }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Navigate to="/requests" replace />} />
        <Route path="/requests" element={<Home />} />
        <Route path="/requests/new" element={<NewRequest />} />
        <Route path="/requests/:id" element={<Request />} />
        {/* The /approvals Review queue is hidden: the Website channel has no Approver step. */}
        <Route path="/tech" element={<TechStack />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
