import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from './ui/button';
import { Home, BookOpen, Video, Users, Menu, LogOut, User, Lock, Trash2, Settings, ChevronDown } from 'lucide-react';
import logo from '../assets/logo.png';
import { ImageWithFallback } from './figma/ImageWithFallback';
import { useAuth } from '../contexts/AuthContext';
import { useDatabase } from '../contexts/DatabaseContext';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from './ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { toast } from 'sonner';
import { PinModal } from './PinModal';

interface HeaderProps {
  currentPage: string;
  onNavigate: (page: string) => void;
}

export function Header({ currentPage, onNavigate }: HeaderProps) {
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  const { getChildProfiles } = useDatabase();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = React.useState(false);
  const [isPinModalOpen, setIsPinModalOpen] = React.useState(false);
  const [pendingDashboardNavigation, setPendingDashboardNavigation] = React.useState(false);
  const [activeChildName, setActiveChildName] = React.useState<string | null>(null);

  // Check if a child profile is active
  const activeChildId = localStorage.getItem('taletones_active_child');
  const isChildProfile = !!activeChildId;
  
  // Always show Parent Dashboard on profile selection page
  const isProfileSelectionPage = currentPage === 'profiles/select';
  const isParentDashboardPage = currentPage === 'dashboard';
  
  // Only show child profile dropdown on child profile pages (not on switch profile or parent dashboard)
  const shouldShowChildProfile = isChildProfile && !isProfileSelectionPage && !isParentDashboardPage;

  // Fetch active child's name
  React.useEffect(() => {
    const fetchActiveChildName = async () => {
      if (activeChildId && user) {
        try {
          const children = await getChildProfiles(user.id);
          const activeChild = children.find((child: any) => 
            child.id === activeChildId || child.child_id === activeChildId
          );
          if (activeChild) {
            setActiveChildName(activeChild.name);
          } else {
            setActiveChildName(null);
          }
        } catch (error) {
          console.error('Error fetching child name:', error);
          setActiveChildName(null);
        }
      } else {
        setActiveChildName(null);
      }
    };

    fetchActiveChildName();
  }, [activeChildId, user, getChildProfiles]);

  const allNavItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'generator', label: 'Create Story', icon: BookOpen },
    { id: 'video', label: 'Videos', icon: Video },
    { id: 'dashboard', label: 'Parent Dashboard', icon: Users },
  ];

  // Filter navigation items based on page and profile type
  let navItems = allNavItems;
  
  if (isProfileSelectionPage) {
    // On profile selection page, only show Parent Dashboard
    navItems = allNavItems.filter(item => item.id === 'dashboard');
  } else if (isParentDashboardPage) {
    // On Parent Dashboard, hide Home, Create Story, and Videos links
    navItems = allNavItems.filter(item => item.id !== 'home' && item.id !== 'generator' && item.id !== 'video');
  } else if (isChildProfile) {
    // For child profiles, hide Parent Dashboard
    navItems = allNavItems.filter(item => item.id !== 'dashboard');
  }

  const handleSwitchProfile = () => {
    navigate('/profiles/select');
  };

  const handleDashboardClick = () => {
    // Always require PIN verification - clear any existing verification
    sessionStorage.removeItem('taletones_dashboard_pin_verified');
    // Show PIN modal first
    setPendingDashboardNavigation(true);
    setIsPinModalOpen(true);
  };

  const handlePinSuccess = () => {
    // Store PIN verification in sessionStorage (dashboard-specific key)
    sessionStorage.setItem('taletones_dashboard_pin_verified', 'true');
    setIsPinModalOpen(false);
    
    if (pendingDashboardNavigation) {
      setPendingDashboardNavigation(false);
      onNavigate('dashboard');
    }
  };

  const handlePinModalClose = () => {
    setIsPinModalOpen(false);
    setPendingDashboardNavigation(false);
  };

  const handleDeleteAccount = async () => {
    if (window.confirm('Are you sure you want to delete your account? This action cannot be undone.')) {
      if (window.confirm('This will permanently delete all your data. Are you absolutely sure?')) {
        try {
          const response = await fetch('/api/auth/delete-account', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: user?.email })
          });

          const data = await response.json();
          if (data.success) {
            toast.success('Account deleted successfully');
            logout();
            navigate('/login', { replace: true });
          } else {
            toast.error(data.message || 'Failed to delete account');
          }
        } catch (error) {
          toast.error('Failed to delete account. Please try again.');
        }
      }
    }
  };

  return (
    <header className="bg-white/90 backdrop-blur-md border-b border-gray-100 sticky top-0 z-50 shadow-sm">
      <div className="flex items-center justify-between h-16 w-full">
        {/* Logo */}
        <div className="flex items-center px-4 sm:px-6 lg:px-8">
          <div
            className="flex items-center space-x-2 cursor-pointer hover:scale-105 transition-transform duration-200"
            onClick={() => onNavigate('home')}
          >
            <ImageWithFallback
              src={logo}
              alt="Tale Toons Logo"
              className="h-10 w-auto"
            />
          </div>
        </div>

        {/* Desktop Navigation and Mobile Menu */}
        <div className="flex items-center pr-4 sm:pr-6 lg:pr-8">
          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center space-x-1">
            {navItems.map((item) => {
              const IconComponent = item.icon;
              const isActive = currentPage === item.id;
              const isDashboard = item.id === 'dashboard';

              return (
                <Button
                  key={item.id}
                  variant={isActive ? undefined : "ghost"}
                  className={`flex items-center space-x-2 rounded-full px-4 py-2 transition-all duration-200 ${isActive
                    ? '!bg-purple-200 !text-purple-800 border-0'
                    : 'text-gray-700 hover:bg-purple-100'
                    }`}
                  style={isActive ? { backgroundColor: '#e9d5ff', color: '#6b21a8' } : undefined}
                  onClick={() => isDashboard ? handleDashboardClick() : onNavigate(item.id)}
                >
                  <IconComponent className="h-4 w-4" />
                  <span>{item.label}</span>
                </Button>
              );
            })}

            {/* Only show Switch Profile button when NOT in child profile mode */}
            {!shouldShowChildProfile && (
              <Button
                variant="ghost"
                className="flex items-center space-x-2 rounded-full px-4 py-2 text-cyan-700 hover:bg-cyan-50"
                onClick={handleSwitchProfile}
              >
                <Users className="h-4 w-4" />
                <span>Switch Profile</span>
              </Button>
            )}

            {/* Account/Child Profile Dropdown Menu */}
            <DropdownMenu open={isAccountMenuOpen} onOpenChange={setIsAccountMenuOpen}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="flex items-center space-x-2 rounded-full px-4 py-2 hover:bg-cyan-50 text-gray-700 transition-all duration-200"
                >
                  <User className="h-4 w-4" />
                  <span className="hidden lg:inline text-sm">
                    {shouldShowChildProfile ? (activeChildName || 'Child') : (user?.name || 'Account')}
                  </span>
                  <ChevronDown className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {shouldShowChildProfile ? (
                  // Child Profile Dropdown - Only show Switch Profile
                  <>
                    <DropdownMenuLabel className="flex flex-col space-y-1">
                      <p className="text-sm font-medium text-gray-900">{activeChildName || 'Child'}</p>
                      <p className="text-xs text-gray-500">Child Profile</p>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => {
                        handleSwitchProfile();
                        setIsAccountMenuOpen(false);
                      }}
                      className="cursor-pointer"
                    >
                      <Users className="mr-2 h-4 w-4" />
                      <span>Switch Profile</span>
                    </DropdownMenuItem>
                  </>
                ) : (
                  // Parent Profile Dropdown - Show all options
                  <>
                    <DropdownMenuLabel className="flex flex-col space-y-1">
                      <p className="text-sm font-medium text-gray-900">{user?.name}</p>
                      <p className="text-xs text-gray-500">{user?.email}</p>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />

                    <DropdownMenuItem
                      onClick={() => {
                        navigate('/account/profile');
                        setIsAccountMenuOpen(false);
                      }}
                      className="cursor-pointer"
                    >
                      <User className="mr-2 h-4 w-4" />
                      <span>Edit Profile</span>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => {
                        navigate('/account/change-password');
                        setIsAccountMenuOpen(false);
                      }}
                      className="cursor-pointer"
                    >
                      <Lock className="mr-2 h-4 w-4" />
                      <span>Change Password</span>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => {
                        navigate('/account/settings');
                        setIsAccountMenuOpen(false);
                      }}
                      className="cursor-pointer"
                    >
                      <Settings className="mr-2 h-4 w-4" />
                      <span>Settings</span>
                    </DropdownMenuItem>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem
                      onClick={handleDeleteAccount}
                      className="cursor-pointer text-red-600 focus:text-red-600 focus:bg-red-50"
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      <span>Delete Account</span>
                    </DropdownMenuItem>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem
                      onClick={() => {
                        logout();
                        setIsAccountMenuOpen(false);
                        navigate('/login', { replace: true });
                      }}
                      className="cursor-pointer text-red-600 focus:text-red-600 focus:bg-red-50"
                    >
                      <LogOut className="mr-2 h-4 w-4" />
                      <span>Logout</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>

          {/* Mobile Menu Button */}
          <div className="md:hidden">
            <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="sm">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
            <SheetContent side="right" className="w-[300px] bg-gradient-to-br from-cyan-50 to-pink-50">
              <SheetHeader>
                <SheetTitle>Menu</SheetTitle>
              </SheetHeader>
              <div className="flex flex-col gap-2 mt-6">
                {navItems.map((item) => {
                  const IconComponent = item.icon;
                  const isActive = currentPage === item.id;
                  const isDashboard = item.id === 'dashboard';

                  return (
                    <Button
                      key={item.id}
                      variant={isActive ? undefined : "ghost"}
                      className={`flex items-center justify-start space-x-3 rounded-xl px-4 py-6 transition-all duration-200 ${isActive
                        ? '!bg-purple-200 !text-purple-800 hover:!bg-purple-300 border-0'
                        : 'hover:bg-white/60 text-gray-700'
                        }`}
                      onClick={() => {
                        if (isDashboard) {
                          handleDashboardClick();
                        } else {
                          onNavigate(item.id);
                        }
                        setIsMobileMenuOpen(false);
                      }}
                    >
                      <IconComponent className="h-5 w-5" />
                      <span>{item.label}</span>
                    </Button>
                  );
                })}

                {/* Only show Switch Profile button in mobile menu when NOT in child profile mode */}
                {!shouldShowChildProfile && (
                  <Button
                    variant="outline"
                    className="w-full flex items-center justify-start space-x-3 rounded-xl px-4 py-3 border-cyan-200 text-cyan-700 hover:bg-white/70"
                    onClick={() => {
                      handleSwitchProfile();
                      setIsMobileMenuOpen(false);
                    }}
                  >
                    <Users className="h-4 w-4" />
                    <span>Switch Profile</span>
                  </Button>
                )}

                {shouldShowChildProfile ? (
                  // Child Profile Mobile Menu
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <div className="mb-4 px-4">
                      <p className="text-xs text-gray-500">Active Profile</p>
                      <p className="text-sm font-medium text-gray-900">{activeChildName || 'Child'}</p>
                      <p className="text-xs text-gray-600">Child Profile</p>
                    </div>
                  </div>
                ) : (
                  // Parent Profile Mobile Menu
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <div className="mb-4 px-4">
                      <p className="text-xs text-gray-500">Logged in as</p>
                      <p className="text-sm font-medium text-gray-900">{user?.name}</p>
                      <p className="text-xs text-gray-600">{user?.email}</p>
                    </div>

                    <Button
                      variant="ghost"
                      className="w-full flex items-center justify-start space-x-3 rounded-xl px-4 py-3 hover:bg-cyan-50 text-gray-700 transition-all duration-200 mb-2"
                      onClick={() => {
                        navigate('/account/profile');
                        setIsMobileMenuOpen(false);
                      }}
                    >
                      <User className="h-4 w-4" />
                      <span>Edit Profile</span>
                    </Button>

                    <Button
                      variant="ghost"
                      className="w-full flex items-center justify-start space-x-3 rounded-xl px-4 py-3 hover:bg-cyan-50 text-gray-700 transition-all duration-200 mb-2"
                      onClick={() => {
                        navigate('/account/change-password');
                        setIsMobileMenuOpen(false);
                      }}
                    >
                      <Lock className="h-4 w-4" />
                      <span>Change Password</span>
                    </Button>

                    <Button
                      variant="ghost"
                      className="w-full flex items-center justify-start space-x-3 rounded-xl px-4 py-3 hover:bg-cyan-50 text-gray-700 transition-all duration-200 mb-2"
                      onClick={() => {
                        navigate('/account/settings');
                        setIsMobileMenuOpen(false);
                      }}
                    >
                      <Settings className="h-4 w-4" />
                      <span>Settings</span>
                    </Button>

                    <Button
                      variant="ghost"
                      className="w-full flex items-center justify-start space-x-3 rounded-xl px-4 py-3 hover:bg-red-50 text-red-600 transition-all duration-200 mb-2"
                      onClick={() => {
                        handleDeleteAccount();
                        setIsMobileMenuOpen(false);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Delete Account</span>
                    </Button>

                    <Button
                      variant="ghost"
                      className="w-full flex items-center justify-start space-x-3 rounded-xl px-4 py-3 hover:bg-red-50 text-red-600 transition-all duration-200"
                      onClick={() => {
                        logout();
                        setIsMobileMenuOpen(false);
                        navigate('/login', { replace: true });
                      }}
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Logout</span>
                    </Button>
                  </div>
                )}
              </div>
            </SheetContent>
          </Sheet>
          </div>
        </div>
      </div>

      {/* PIN Modal for Parent Dashboard */}
      <PinModal
        isOpen={isPinModalOpen}
        onClose={handlePinModalClose}
        onSuccess={handlePinSuccess}
        email={user?.email || ''}
      />
    </header>
  );
}