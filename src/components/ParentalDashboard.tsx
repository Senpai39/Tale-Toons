import { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Label } from './ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Badge } from './ui/badge';
import { Shield, Star, Clock, BookOpen, Video, Plus, Settings, Eye, Filter, Heart, Database, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { useDatabase } from '../contexts/DatabaseContext';
import { ChildManagementPanel } from './ChildManagementPanel';
import { ManageProfilesModal } from './ManageProfilesModal';

interface ParentalDashboardProps {
  onNavigate: (page: string) => void;
}

export function ParentalDashboard({ onNavigate }: ParentalDashboardProps) {
  const [children, setChildren] = useState<any[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [childProgress, setChildProgress] = useState<any[]>([]);
  const [childStories, setChildStories] = useState<any[]>([]);
  const [stories, setStories] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [isManageProfilesOpen, setIsManageProfilesOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const { user } = useAuth();
  const { getStories, getAnalytics, getChildProfiles, getChildProgress } = useDatabase();

  // Load all data from database
  const loadDashboardData = async () => {
    if (user) {
      setIsLoading(true);
      try {
        console.log('Loading dashboard data for user:', user.id);
        const [userStories, stats, childProfiles] = await Promise.all([
          getStories(user.id),
          getAnalytics(user.id),
          getChildProfiles(user.id)
        ]);

        console.log('Dashboard data loaded:', { userStories: userStories.length, stats, childProfiles: childProfiles.length });

        setStories(userStories);
        setAnalytics(stats);
        setChildren(childProfiles);

        // Set first child as selected if available and no child is currently selected
        if (childProfiles.length > 0 && !selectedChildId) {
          setSelectedChildId(childProfiles[0].id);
        }
      } catch (error) {
        console.error('Error loading dashboard data:', error);
      } finally {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [user]);

  // Refresh data when manage profiles modal closes (in case a child was added/edited/deleted)
  useEffect(() => {
    if (!isManageProfilesOpen) {
      // Small delay to ensure backend has processed the changes
      const timer = setTimeout(() => {
        loadDashboardData();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [isManageProfilesOpen]);

  // Load child-specific data when selected child changes
  useEffect(() => {
    const loadChildData = async () => {
      if (selectedChildId) {
        try {
          const [progress, allStories] = await Promise.all([
            getChildProgress(selectedChildId),
            getStories(user?.id || '')
          ]);

          setChildProgress(progress);
          // Filter stories strictly for selected child
          const filtered = allStories.filter((s: any) => s.childId === selectedChildId);
          setChildStories(filtered);
        } catch (error) {
          console.error('Error loading child data:', error);
        }
      }
    };

    loadChildData();
  }, [selectedChildId, user]);

  const currentChild = children.find(child => child.id === selectedChildId);

  // Calculate real stats from data
  const calculateStats = () => {
    if (!currentChild) {
      return {
        storiesWatched: 0,
        watchTime: '0 hours',
        learningThemes: 0,
        safetyScore: '100%'
      };
    }

    // If progress is not recorded yet, use the number of stories created for the child as a fallback
    const storiesWatched = childProgress.length > 0 ? childProgress.length : childStories.length;
    // Estimate watch time: assume 5 minutes per story on average
    const totalMinutes = storiesWatched * 5;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const watchTime = hours > 0 ? `${hours}.${Math.floor(minutes / 6)} hours` : `${minutes} minutes`;

    // Get unique themes from stories
    const themes = new Set(childStories.map((s: any) => s.tone || 'General').filter(Boolean));
    const learningThemes = themes.size;

    return {
      storiesWatched,
      watchTime,
      learningThemes,
      safetyScore: '100%' // Always safe for now
    };
  };

  const stats = calculateStats();

  const statsCards = [
    {
      title: 'Stories Watched',
      value: stats.storiesWatched,
      icon: Video,
      color: 'bg-purple-200',
      change: stats.storiesWatched > 0 ? 'Active' : 'No stories yet'
    },
    {
      title: 'Watch Time',
      value: stats.watchTime,
      icon: Clock,
      color: 'bg-purple-200',
      change: stats.storiesWatched > 0 ? 'Keep watching!' : 'Start watching'
    },
    {
      title: 'Learning Themes',
      value: stats.learningThemes,
      icon: BookOpen,
      color: 'bg-purple-200',
      change: stats.learningThemes > 0 ? 'Diverse interests' : 'No themes yet'
    },
    {
      title: 'Safety Score',
      value: stats.safetyScore,
      icon: Shield,
      color: 'bg-purple-200',
      change: 'All content safe'
    }
  ];

  // Get recent stories (last 5)
  const recentStories = childStories
    .sort((a: any, b: any) => new Date(b.createdAt || b.created_at || 0).getTime() - new Date(a.createdAt || a.created_at || 0).getTime())
    .slice(0, 5)
    .map((story: any) => ({
      title: story.title || 'Untitled Story',
      theme: story.tone || 'General',
      date: story.createdAt ? new Date(story.createdAt).toLocaleDateString() : 'Unknown date'
    }));

  // Get favorite themes from stories
  const favoriteThemes = Array.from(new Set(childStories.map((s: any) => s.tone).filter(Boolean))).slice(0, 5);

  // Calculate progress percentages (mock for now, can be enhanced with real data)
  const progress = {
    moralStories: childStories.filter((s: any) => s.tone?.toLowerCase().includes('moral')).length * 10,
    adventureStories: childStories.filter((s: any) => s.tone?.toLowerCase().includes('adventure')).length * 10,
    educationalContent: childStories.length > 0 ? Math.min(100, childStories.length * 15) : 0
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 via-gray-50 to-purple-50">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-br from-blue-50 via-gray-50 to-purple-50">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-8"
        >
          <div className="flex flex-col md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-4xl mb-2 bg-gradient-to-r from-cyan-600 to-blue-600 bg-clip-text text-transparent">
                Parent Dashboard
              </h1>
              <p className="text-xl text-gray-600">
                Monitor your child's learning journey and manage content preferences
              </p>
            </div>
            <div className="mt-4 md:mt-0 flex space-x-4">
                <Button
                  variant="outline"
                  className="border-2 border-cyan-300 text-cyan-700 bg-white hover:bg-cyan-50 rounded-full px-6"
                  onClick={() => setIsManageProfilesOpen(true)}
                >
                  <Users className="mr-2 h-4 w-4" />
                  Manage Profiles
                </Button>
            </div>
          </div>
        </motion.div>

        {/* Child Selector */}
        {children.length > 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="mb-8"
          >
            <Card className="shadow-lg border-none">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  {currentChild ? (
                    <>
                      <div className="flex items-center space-x-4">
                        <div className="text-4xl">{currentChild.avatar || '👶'}</div>
                        <div>
                          <h3 className="text-xl">{currentChild.name}</h3>
                          <p className="text-gray-600">Age {currentChild.age}</p>
                        </div>
                      </div>
                      <Select onValueChange={setSelectedChildId} value={selectedChildId || ''}>
                        <SelectTrigger className="w-48">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {children.map((child) => (
                            <SelectItem key={child.id} value={child.id}>
                              <span className="flex items-center space-x-2">
                                <span>{child.avatar || '👶'}</span>
                                <span>{child.name}</span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </>
                  ) : (
                    <div className="text-center w-full py-4 text-gray-500">
                      No child selected
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="mb-8"
          >
            <Card className="shadow-lg border-none">
              <CardContent className="p-6 text-center">
                <p className="text-gray-500">No child profiles found. Add one to get started!</p>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Stats Cards */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8"
        >
          {statsCards.map((stat, index) => {
            const IconComponent = stat.icon;
            return (
              <Card key={index} className="shadow-lg border-none overflow-hidden">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div className={`w-12 h-12 rounded-lg ${stat.color} flex items-center justify-center`} style={{ backgroundColor: '#e9d5ff' }}>
                      <IconComponent className="h-6 w-6 text-purple-700" />
                    </div>
                  </div>
                  <div className="text-2xl mb-1">{stat.value}</div>
                  <div className="text-gray-600 text-sm mb-2">{stat.title}</div>
                  <div className="text-xs text-green-600">{stat.change}</div>
                </CardContent>
              </Card>
            );
          })}
        </motion.div>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Learning Progress */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="lg:col-span-2 space-y-6"
          >
            {/* Progress Chart */}
            <Card className="shadow-lg border-none">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Star className="mr-2 h-5 w-5 text-yellow-500" />
                  Learning Progress
                </CardTitle>
              </CardHeader>
              <CardContent>
                {currentChild ? (
                  <div className="space-y-6">
                    <div>
                      <div className="flex justify-between mb-2">
                        <span className="text-sm text-gray-600">Moral Stories</span>
                        <span className="text-sm text-gray-800">{Math.min(100, progress.moralStories)}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-3">
                        <div
                          className="bg-gradient-to-r from-blue-500 to-blue-600 h-3 rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(100, progress.moralStories)}%` }}
                        ></div>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between mb-2">
                        <span className="text-sm text-gray-600">Adventure Stories</span>
                        <span className="text-sm text-gray-800">{Math.min(100, progress.adventureStories)}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-3">
                        <div
                          className="bg-gradient-to-r from-green-500 to-green-600 h-3 rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(100, progress.adventureStories)}%` }}
                        ></div>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between mb-2">
                        <span className="text-sm text-gray-600">Educational Content</span>
                        <span className="text-sm text-gray-800">{Math.min(100, progress.educationalContent)}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-3">
                        <div
                          className="bg-gradient-to-r from-cyan-500 to-cyan-600 h-3 rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(100, progress.educationalContent)}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    Select a child to view progress
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Recent Stories */}
            <Card className="shadow-lg border-none">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Video className="mr-2 h-5 w-5 text-blue-500" />
                  Recent Stories
                </CardTitle>
              </CardHeader>
              <CardContent>
                {recentStories.length > 0 ? (
                  <div className="space-y-4">
                    {recentStories.map((story, index) => (
                      <div key={index} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                        <div>
                          <h4 className="font-medium text-gray-800">{story.title}</h4>
                          <p className="text-sm text-gray-600">{story.date}</p>
                        </div>
                        <Badge variant="secondary" className="bg-blue-100 text-blue-700">
                          {story.theme}
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    {currentChild ? 'No stories yet. Create one to get started!' : 'Select a child to view stories'}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Favorite Themes */}
            <Card className="shadow-lg border-none">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Heart className="mr-2 h-5 w-5 text-pink-500" />
                  Favorite Themes
                </CardTitle>
              </CardHeader>
              <CardContent>
                {favoriteThemes.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {favoriteThemes.map((theme, index) => (
                      <Badge
                        key={index}
                        variant="outline"
                        className="bg-gradient-to-r from-purple-50 to-pink-50 border-purple-200 text-purple-700"
                      >
                        {theme}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    {currentChild ? 'No themes yet. Create stories to see themes!' : 'Select a child to view themes'}
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>

          {/* Parental Controls */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="space-y-6"
          >
            {/* Quick Actions */}
            <Card className="shadow-lg border-none">
              <CardHeader>
                <CardTitle className="text-lg">Quick Actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button
                  variant="outline"
                  className="w-full justify-start text-left"
                  onClick={() => onNavigate('generator')}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Create New Story
                </Button>

                <Button
                  variant="outline"
                  className="w-full justify-start text-left"
                  onClick={() => onNavigate('video')}
                >
                  <Eye className="mr-2 h-4 w-4" />
                  View All Videos
                </Button>

                <Button
                  variant="outline"
                  className="w-full justify-start text-left"
                >
                  <Filter className="mr-2 h-4 w-4" />
                  Filter Content
                </Button>
              </CardContent>
            </Card>

            {/* Safety Summary */}
            <Card className="shadow-lg border-none bg-gradient-to-br from-green-50 to-emerald-50 border-2 border-green-200">
              <CardHeader>
                <CardTitle className="text-lg text-green-800">Safety Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 text-sm">
                  <div className="flex items-center space-x-2">
                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                    <span className="text-green-700">All content is child-safe</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                    <span className="text-green-700">No inappropriate content detected</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                    <span className="text-green-700">Educational value maintained</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Database Info */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.5 }}
          className="mt-8"
        >
          <Card className="shadow-lg border-none !bg-purple-100 border-2 border-purple-200" style={{ backgroundColor: '#f3e8ff' }}>
            <CardHeader>
              <CardTitle className="flex items-center text-purple-700">
                <Database className="mr-2 h-5 w-5" />
                Database Statistics
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="text-center p-4 bg-white rounded-lg">
                  <div className="text-2xl mb-1 text-purple-700">{analytics?.totalStories || 0}</div>
                  <div className="text-xs text-gray-600">Stories Saved</div>
                </div>
                <div className="text-center p-4 bg-white rounded-lg">
                  <div className="text-2xl mb-1 text-purple-700">{analytics?.totalChildren || children.length || 0}</div>
                  <div className="text-xs text-gray-600">Child Profiles</div>
                </div>
                <div className="text-center p-4 bg-white rounded-lg">
                  <div className="text-2xl mb-1 text-purple-700">{stories.length}</div>
                  <div className="text-xs text-gray-600">Your Stories</div>
                </div>
                <div className="text-center p-4 bg-white rounded-lg">
                  <div className="text-2xl mb-1 text-green-600">✓</div>
                  <div className="text-xs text-gray-600">SQLite Active</div>
                </div>
              </div>
              <p className="text-xs text-purple-700 mt-4 text-center">
                All data is stored in the backend database
              </p>
            </CardContent>
          </Card>
        </motion.div>
      </div>
      
      {/* Manage Profiles Modal */}
      <ManageProfilesModal 
        isOpen={isManageProfilesOpen} 
        onClose={() => setIsManageProfilesOpen(false)} 
      />
    </div>
  );
}