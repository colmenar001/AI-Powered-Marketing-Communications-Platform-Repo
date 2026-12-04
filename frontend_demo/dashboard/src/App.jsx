import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import Layout from './components/Layout';
import Login from './pages/Login';
import Home from './pages/Home';
import NewRequest from './pages/NewRequest';
import Request from './pages/Request';
import Approvals from './pages/Approvals';
import TechStack from './pages/TechStack';
import KnowledgeBase from './pages/KnowledgeBase';
import Admin from './pages/Admin';
import Reports from './pages/Reports';
import Advisor from './pages/Advisor';
import Calendar from './pages/Calendar';

function Protected({ children, role }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (role && ![].concat(role).includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Navigate to={user?.role === 'ADMIN' ? '/admin' : user?.role === 'APPROVER' ? '/approvals' : '/requests'} replace />} />
        <Route path="/requests" element={<Home />} />
        <Route path="/requests/new" element={<NewRequest />} />
        <Route path="/requests/:id" element={<Request />} />
        <Route path="/approvals" element={<Protected role="APPROVER"><Approvals /></Protected>} />
        <Route path="/calendar" element={<Calendar />} />
        <Route path="/advisor" element={<Advisor />} />
        <Route path="/kb" element={<KnowledgeBase />} />
        <Route path="/reports" element={<Protected role={['APPROVER', 'ADMIN']}><Reports /></Protected>} />
        <Route path="/admin" element={<Protected role="ADMIN"><Admin /></Protected>} />
        <Route path="/tech" element={<TechStack />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
