import { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Header } from './components/Header';
import { HomePage } from './components/HomePage';
import { LandingPage } from './components/LandingPage';
import { StoryGenerator } from './components/StoryGenerator';
import { VideoPreview } from './components/VideoPreview';
import { ProtectedDashboardRoute } from './components/ProtectedDashboardRoute';
import { Footer } from './components/Footer';
import { LoginPage } from './components/LoginPage';
import { AccountProfile } from './components/AccountProfile';
import { ChangePassword } from './components/ChangePassword';
import { Settings } from './components/Settings';
import { ProfileSelection } from './components/ProfileSelection';
import { SetPin } from './components/SetPin';
import { ChildHome } from './components/ChildHome';


import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DatabaseProvider } from './contexts/DatabaseContext';
import { Toaster } from './components/ui/sonner';

function AppContent() {
  const [currentStory, setCurrentStory] = useState<any>(null);
  const { isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Scroll to top and clear dashboard PIN on route change away from dashboard
  useEffect(() => {
    window.scrollTo(0, 0);
    if (location.pathname !== '/dashboard') {
      sessionStorage.removeItem('taletones_dashboard_pin_verified');
    }
  }, [location.pathname]);

  // Show loading state while checking authentication
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-cyan-50 via-orange-50 to-pink-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading Tale Toons...</p>
        </div>
      </div>
    );
  }

  // Show landing page and auth flow pages if not authenticated
  if (!isAuthenticated) {
    return (
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<LoginPage />} />
        <Route path="/forgot-password" element={<LoginPage />} />
        <Route path="/set-pin" element={<SetPin />} />
        <Route path="/profiles/select" element={<ProfileSelection />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  // Get current page from URL path
  const currentPage = location.pathname.slice(1) || 'home';

  const handleNavigate = (page: string) => {
    navigate(`/${page}`);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {isAuthenticated && <Header currentPage={currentPage} onNavigate={handleNavigate} />}

      <main className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage onNavigate={handleNavigate} />} />
          <Route path="/home" element={<Navigate to="/" replace />} />
          <Route path="/login" element={<Navigate to="/profiles/select" replace />} />
          <Route path="/signup" element={<Navigate to="/set-pin" replace />} />
          <Route path="/generator" element={<StoryGenerator onNavigate={handleNavigate} onStoryGenerated={setCurrentStory} />} />
          <Route path="/create-story" element={<StoryGenerator onNavigate={handleNavigate} onStoryGenerated={setCurrentStory} />} />
          <Route path="/video" element={<VideoPreview video={currentStory} onNavigate={handleNavigate} />} />
          <Route path="/dashboard" element={<ProtectedDashboardRoute onNavigate={handleNavigate} />} />
          <Route path="/account/profile" element={<AccountProfile onNavigate={handleNavigate} />} />
          <Route path="/account/change-password" element={<ChangePassword onNavigate={handleNavigate} />} />
          <Route path="/account/settings" element={<Settings onNavigate={handleNavigate} />} />
          <Route path="/profiles/select" element={<ProfileSelection />} />
          <Route path="/child/home" element={<ChildHome />} />
          <Route path="/set-pin" element={<SetPin />} />


          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {isAuthenticated && <Footer onNavigate={handleNavigate} />}
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <AuthProvider>
        <DatabaseProvider>
          <AppContent />
          <Toaster position="top-center" richColors />
        </DatabaseProvider>
      </AuthProvider>
    </Router>
  );
}