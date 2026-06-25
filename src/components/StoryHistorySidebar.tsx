import React, { useState, useEffect } from 'react';
import { History, Loader2, Plus, Search, Menu, BookOpen } from 'lucide-react';
import { useDatabase } from '../contexts/DatabaseContext';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';

interface StoryHistorySidebarProps {
  onSelectStory: (story: any) => void;
  selectedStoryId?: string | null;
  refreshTrigger?: number; // Add refresh trigger prop
  filterChildId?: string | null; // Filter stories for specific child
}

export function StoryHistorySidebar({ onSelectStory, selectedStoryId, refreshTrigger, filterChildId }: StoryHistorySidebarProps) {
  const [stories, setStories] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isCollapsed, setIsCollapsed] = useState(true);
  const { getStories } = useDatabase();
  const { user } = useAuth();

  useEffect(() => {
    if (user) {
      loadStories();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, refreshTrigger]);

  const loadStories = async () => {
    if (!user || !user.id) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      let allStories = await getStories(user.id);

      // Filter by child if filterChildId is explicitly provided (null means general, string means specific child)
      if (filterChildId !== undefined) {
        allStories = allStories.filter(s => s.childId === filterChildId);
      }

      // Hide continuation episodes — only show Episode 1 or stories without episode info
      // Episodes 2, 3, etc. are accessible via the Episodes section on the VideoPreview page
      allStories = allStories.filter(s => !s.episodeNumber || s.episodeNumber <= 1);

      // Sort by created date, most recent first
      const sorted = allStories.sort((a, b) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        return dateB - dateA;
      });
      setStories(sorted);
    } catch (error) {
      console.error('Error loading stories:', error);
      // Don't show toast on initial load if user isn't ready
      if (user && user.id) {
        toast.error('Failed to load story history');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleStorySelect = async (storyId: string) => {
    try {
      const { getStoryById } = await import('../utils/database');
      const story = await getStoryById(storyId);

      if (story) {
        onSelectStory(story);
      } else {
        toast.error('Story not found');
      }
    } catch (error) {
      console.error('Error loading story:', error);
      toast.error('Failed to load story');
    }
  };

  const handleNewStory = () => {
    // Clear selection and trigger new story
    onSelectStory(null);
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return 'Unknown date';
    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMs / 3600000);
      const diffDays = Math.floor(diffMs / 86400000);

      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m`;
      if (diffHours < 24) return `${diffHours}h`;
      if (diffDays < 7) return `${diffDays}d`;

      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } catch {
      return 'Unknown';
    }
  };

  const filteredStories = stories.filter(story => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      (story.title || '').toLowerCase().includes(query) ||
      (story.prompt || '').toLowerCase().includes(query)
    );
  });

  return (
    <div className={`flex flex-col h-screen sticky top-0 transition-all duration-300 ${isCollapsed
        ? 'w-16 border-none bg-transparent'
        : 'w-64 bg-white border-r border-gray-200 shadow-sm overflow-hidden'
      }`}>
      {/* Header */}
      {isCollapsed ? (
        <div className="px-4 sm:px-6 lg:px-8 py-4">
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-2 rounded-lg hover:bg-gray-100 transition-colors text-gray-600 hover:text-gray-900"
            title="Expand sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      ) : (
        <div className="p-4 border-b border-gray-200 bg-gray-50 rounded-t-2xl">
          <div className="flex items-center gap-2 mb-3">
            <button
              onClick={handleNewStory}
              className="flex items-center space-x-2 px-3 py-2 rounded-lg !bg-purple-200 hover:!bg-purple-300 !text-purple-800 transition-all flex-1 text-left shadow-md hover:shadow-lg border-0"
              style={{ backgroundColor: '#e9d5ff', color: '#6b21a8' }}
            >
              <Plus className="h-4 w-4" />
              <span className="text-sm font-semibold">New Story</span>
            </button>
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="p-2 rounded-lg hover:bg-gray-100 transition-colors flex-shrink-0 text-gray-600 hover:text-gray-900"
              title="Collapse sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search stories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-200"
            />
          </div>
        </div>
      )}

      {/* Recent Section - Only show when expanded */}
      {!isCollapsed && (
        <div className="overflow-y-auto bg-gray-50 flex-1">
          <div className="px-4 py-3 border-b border-gray-200 bg-white sticky top-0 z-10">
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Recent</h3>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-purple-500" />
            </div>
          ) : filteredStories.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <History className="h-8 w-8 mx-auto mb-2 text-gray-300" />
              <p className="text-sm text-gray-500">No stories yet</p>
            </div>
          ) : (
            <div className="p-3 space-y-2">
              {filteredStories.map((story) => {
                const isSelected = selectedStoryId === story.id;
                return (
                  <button
                    key={story.id}
                    onClick={() => handleStorySelect(story.id)}
                    className={`w-full text-left px-3 py-3 rounded-lg transition-all duration-200 group border ${isSelected
                        ? '!bg-purple-200 !text-purple-800 border-purple-400 shadow-md'
                        : 'bg-white hover:bg-gray-50 text-gray-700 border-gray-200 hover:border-purple-300 hover:shadow-sm'
                      }`}
                  >
                    <div className="flex flex-col min-w-0 gap-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className={`text-sm font-semibold truncate flex-1 ${isSelected ? '!text-purple-800' : 'text-gray-800'}`}>
                          {story.title || 'Untitled Story'}
                        </h4>
                        <span className={`text-xs flex-shrink-0 ${isSelected ? '!text-purple-700' : 'text-gray-500'}`}>
                          {formatDate(story.createdAt)}
                        </span>
                      </div>
                      {story.prompt && (
                        <p className={`text-xs truncate ${isSelected ? '!text-purple-700' : 'text-gray-500'}`}>
                          {story.prompt}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

