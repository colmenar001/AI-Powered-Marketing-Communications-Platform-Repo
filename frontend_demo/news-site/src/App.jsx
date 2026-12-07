import { Navigate, Route, Routes } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import Home from './pages/Home';
import Section from './pages/Section';
import Article from './pages/Article';
import KnowledgeBase from './pages/KnowledgeBase';
import ChatWidget from './components/ChatWidget';
import AcademicCalendar from './pages/AcademicCalendar';
import Clubs from './pages/Clubs';
import { USE_MOCK } from './api';

export default function App() {
  return (
    <>
      <Header />
      {USE_MOCK && <div className="notice"><div className="wrap">Sample stories shown. Set VITE_USE_MOCK=false to read published posts from the API.</div></div>}
      <main id="main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/news/:slug" element={<Article />} />
          <Route path="/knowledge-base" element={<KnowledgeBase />} />
          <Route path="/advisor" element={<Navigate to="/" replace />} />
          <Route path="/academic-calendar" element={<AcademicCalendar />} />
          <Route path="/clubs" element={<Clubs />} />
          <Route path="/:section" element={<Section />} />
        </Routes>
      </main>
      <Footer />
      <ChatWidget />
    </>
  );
}
