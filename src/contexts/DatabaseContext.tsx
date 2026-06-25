import React, { createContext, useContext } from 'react';
import * as db from '../utils/database';

interface DatabaseContextType {
  // Child profiles
  createChildProfile: typeof db.createChildProfile;
  getChildProfiles: typeof db.getChildProfiles;
  updateChildProfile: typeof db.updateChildProfile;
  deleteChildProfile: typeof db.deleteChildProfile;
  getFilters: typeof db.getFilters;
  updateFilters: typeof db.updateFilters;

  // Stories
  createStory: typeof db.createStory;
  getStories: typeof db.getStories;

  // Learning progress
  recordProgress: typeof db.recordProgress;
  getChildProgress: typeof db.getChildProgress;

  // Analytics
  getAnalytics: typeof db.getAnalytics;
}

const DatabaseContext = createContext<DatabaseContextType | undefined>(undefined);

export const useDatabase = () => {
  const context = useContext(DatabaseContext);
  if (!context) {
    throw new Error('useDatabase must be used within a DatabaseProvider');
  }
  return context;
};

export const DatabaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const value: DatabaseContextType = {
    createChildProfile: db.createChildProfile,
    getChildProfiles: db.getChildProfiles,
    updateChildProfile: db.updateChildProfile,
    deleteChildProfile: db.deleteChildProfile,
    getFilters: db.getFilters,
    updateFilters: db.updateFilters,
    createStory: db.createStory,
    getStories: db.getStories,
    recordProgress: db.recordProgress,
    getChildProgress: db.getChildProgress,
    getAnalytics: db.getAnalytics,
  };

  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
};
