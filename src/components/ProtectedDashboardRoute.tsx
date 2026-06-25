import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PinModal } from './PinModal';
import { useAuth } from '../contexts/AuthContext';
import { ParentalDashboard } from './ParentalDashboard';

interface ProtectedDashboardRouteProps {
  onNavigate: (page: string) => void;
}

export function ProtectedDashboardRoute({ onNavigate }: ProtectedDashboardRouteProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  
  // Check PIN verification
  const checkPinVerification = () => {
    return sessionStorage.getItem('taletones_dashboard_pin_verified') === 'true';
  };

  // Check PIN on mount - only show modal if not already verified
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);

  // Check PIN verification on mount and open modal if needed
  useEffect(() => {
    const isAuthorized = checkPinVerification();
    if (!isAuthorized) {
      setIsPinModalOpen(true);
    }
  }, []);

  // Clear PIN verification when component unmounts (user leaves dashboard)
  useEffect(() => {
    return () => {
      // Clear PIN verification when leaving dashboard
      sessionStorage.removeItem('taletones_dashboard_pin_verified');
    };
  }, []);

  const handlePinSuccess = () => {
    // Store PIN verification in sessionStorage (using dashboard-specific key)
    sessionStorage.setItem('taletones_dashboard_pin_verified', 'true');
    setIsPinModalOpen(false);
  };

  const handlePinModalClose = () => {
    // If PIN modal is closed without verification, redirect to profile selection
    setIsPinModalOpen(false);
    navigate('/profiles/select', { replace: true });
  };

  // Don't render dashboard content until authorized
  // Check directly from sessionStorage on every render
  if (!checkPinVerification()) {
    return (
      <>
        <PinModal
          isOpen={isPinModalOpen}
          onClose={handlePinModalClose}
          onSuccess={handlePinSuccess}
          email={user?.email || ''}
        />
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <div className="text-center">
            <div className="w-12 h-12 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600">Verifying access...</p>
          </div>
        </div>
      </>
    );
  }

  // Render dashboard only if authorized
  return (
    <>
      <ParentalDashboard onNavigate={onNavigate} />
      <PinModal
        isOpen={isPinModalOpen}
        onClose={handlePinModalClose}
        onSuccess={handlePinSuccess}
        email={user?.email || ''}
      />
    </>
  );
}

