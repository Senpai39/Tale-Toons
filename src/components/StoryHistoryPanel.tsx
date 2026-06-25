import React, { useState, useEffect } from 'react';
import { History, X, Loader2 } from 'lucide-react';
import { useDatabase } from '../contexts/DatabaseContext';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';

interface StoryHistoryPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectStory: (story: any) => void;
}

export function StoryHistoryPanel({ isOpen, onClose, onSelectStory }: StoryHistoryPanelProps) {
  const [stories, setStories] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { getStories } = useDatabase();
  const { user } = useAuth();

  useEffect(() => {
    if (isOpen && user) {
      loadStories();
    }
  }, [isOpen, user]);

  const loadStories = async () => {
    if (!user) return;
    
    setIsLoading(true);
    try {
      const allStories = await getStories(user.id);
      // Sort by created date, most recent first
      const sorted = allStories.sort((a, b) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        return dateB - dateA;
      });
      setStories(sorted);
    } catch (error) {
      console.error('Error loading stories:', error);
      toast.error('Failed to load story history');
    } finally {
      setIsLoading(false);
    }
  };

  const handleStorySelect = async (storyId: string) => {
    try {
      const { getStoryById } = await import('../utils/database');
      console.log('Loading story with ID:', storyId);
      const story = await getStoryById(storyId);
      console.log('Loaded story:', story);
      
      if (story) {
        console.log('Calling onSelectStory with:', story);
        onSelectStory(story);
        onClose();
      } else {
        toast.error('Story not found');
      }
    } catch (error) {
      console.error('Error loading story:', error);
      toast.error('Failed to load story');
    }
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
      if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
      if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
      if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
      
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
    } catch {
      return 'Unknown date';
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="relative bg-white rounded-lg shadow-xl w-full max-w-md max-h-[80vh] overflow-hidden flex flex-col z-[101]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <div className="flex items-center space-x-2">
            <History className="h-5 w-5 text-cyan-600" />
            <h2 className="text-xl font-bold text-gray-900">Story History</h2>
          </div>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 transition-colors p-1 rounded-full hover:bg-gray-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-cyan-600" />
            </div>
          ) : stories.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <History className="h-12 w-12 mx-auto mb-4 text-gray-300" />
              <p className="text-lg">No stories yet</p>
              <p className="text-sm mt-2">Create your first story to see it here!</p>
            </div>
          ) : (
            <div className="space-y-2">
              {stories.map((story) => (
                <button
                  key={story.id}
                  onClick={() => handleStorySelect(story.id)}
                  className="w-full text-left p-4 rounded-lg border border-gray-200 hover:border-cyan-400 hover:bg-cyan-50 transition-all duration-200 group"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-gray-900 truncate group-hover:text-cyan-700 transition-colors">
                        {story.title || 'Untitled Story'}
                      </h3>
                      {story.prompt && (
                        <p className="text-sm text-gray-600 mt-1 truncate">
                          {story.prompt}
                        </p>
                      )}
                      <p className="text-xs text-gray-500 mt-2">
                        {formatDate(story.createdAt)}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

