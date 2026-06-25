const API_URL = import.meta.env.VITE_API_URL || '';

interface LocalDatabase {
  users: any[];
  childProfiles: any[];
  stories: any[];
  learningProgress: any[];
}

function getLocalDatabase(): LocalDatabase {
  const dbString = localStorage.getItem('taletones_database');
  if (dbString) {
    try {
      return JSON.parse(dbString);
    } catch (error) {
      console.error('Error parsing database:', error);
    }
  }

  return {
    users: [],
    childProfiles: [],
    stories: [],
    learningProgress: []
  };
}



export async function initDatabase(): Promise<void> {
  try {
    // Set a 5-second timeout for backend connection check
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(`${API_URL}/api/auth/check-verification/test`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        console.log('✅ Connected to SQLite backend');
      }
    } catch (fetchError) {
      clearTimeout(timeoutId);
      if (fetchError instanceof Error && fetchError.name !== 'AbortError') {
        throw fetchError;
      }
    }
  } catch (error) {
    console.warn('⚠️ Backend not available. Using local storage only.');
  }

  getLocalDatabase();
}

export async function createUser(email: string, password: string, name: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    const response = await fetch(`${API_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);
    const data = await response.json();

    if (!response.ok || !data.success) {
      console.error('Backend signup error:', data.message);
      return null;
    }

    console.log('✅ User created successfully');
    return data.user.id;
  } catch (error) {
    console.error('Error creating user:', error);
    return null;
  }
}

export async function authenticateUser(email: string, password: string): Promise<any | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    const response = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);
    const data = await response.json();

    if (!response.ok || !data.success) {
      return null;
    }

    return {
      id: data.user.id,
      email: data.user.email,
      name: data.user.name
    };
  } catch (error) {
    console.error('Error authenticating user:', error);
    return null;
  }
}

export async function getUserByEmail(_email: string): Promise<any | null> {
  try {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 10000);

    // Try to login with a dummy password to check if user exists
    // If user exists, we'll get a "Invalid email or password" error
    // If user doesn't exist, we'll also get the same error
    // So instead, we try to authenticate - if it fails with network error, user doesn't exist

    // Better approach: call check-verification but also check if user actually exists by trying signup
    // Actually, let's just try to call a backend endpoint that checks if user exists
    // For now, we'll make a simple check: if we can call check-verification and it returns verified,
    // that means the email went through OTP but user might exist

    // The real fix: we need a dedicated endpoint. But for now, let's assume:
    // If the backend signup returns "User already exists", the user is there
    // Otherwise, we create them.

    // Return null to indicate we don't know - let the signup endpoint handle it
    return null;
  } catch (error) {
    return null;
  }
}

export async function createChildProfile(_userId: string, name: string, age: number, _avatar: string): Promise<string | null> {
  try {
    const user = JSON.parse(localStorage.getItem('taletones_user') || '{}');
    const parentEmail = user.email;

    if (!parentEmail) {
      console.error('No parent email found in localStorage');
      return null;
    }

    console.log('Sending request to create child profile:', { parentEmail, name, age });

    const response = await fetch(`${API_URL}/api/profiles/child/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parentEmail, name, age })
    });

    if (!response.ok) {
      console.error('Failed to create child profile. Status:', response.status);
      const errorData = await response.json().catch(() => ({}));
      console.error('Error response:', errorData);
      return null;
    }

    const data = await response.json();
    console.log('Child profile creation response:', data);

    if (data.success && data.child) {
      console.log('Child profile created successfully:', data.child);
      return data.child.child_id;
    }

    console.error('Child profile creation failed:', data);
    return null;
  } catch (error) {
    console.error('Error creating child profile:', error);
    return null;
  }
}

export async function getChildProfiles(_userId: string): Promise<any[]> {
  try {
    const user = JSON.parse(localStorage.getItem('taletones_user') || '{}');
    const email = user.email;

    if (!email) return [];

    console.log('Fetching child profiles for email:', email);
    const response = await fetch(`${API_URL}/api/profiles?email=${email}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    });

    if (!response.ok) {
      console.error('Failed to fetch profiles. Status:', response.status);
      return [];
    }

    const data = await response.json();
    console.log('Profiles response:', data);

    if (data.success && data.profiles && data.profiles.children) {
      const children = data.profiles.children.map((child: any) => ({
        id: child.id || child.child_id,
        name: child.name,
        age: child.age,
        avatar: '👶', // Default avatar for now
        createdAt: new Date().toISOString() // Mock date if not returned
      }));
      console.log('Mapped children:', children);
      return children;
    }
    return [];
  } catch (error) {
    console.error('Error fetching child profiles:', error);
    return [];
  }
}

export async function updateChildProfile(childId: string, name: string, age: number, _avatar: string): Promise<boolean> {
  try {
    console.log('Updating child profile:', { childId, name, age });
    const response = await fetch(`${API_URL}/api/profiles/child/${childId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, age })
    });

    if (!response.ok) {
      console.error('Failed to update child profile. Status:', response.status);
      const errorData = await response.json().catch(() => ({}));
      console.error('Error response:', errorData);
      return false;
    }

    const data = await response.json();
    console.log('Child profile update response:', data);
    return data.success;
  } catch (error) {
    console.error('Error updating child profile:', error);
    return false;
  }
}

export async function deleteChildProfile(childId: string): Promise<boolean> {
  try {
    const response = await fetch(`${API_URL}/api/profiles/child/${childId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' }
    });

    const data = await response.json();
    return data.success;
  } catch (error) {
    console.error('Error deleting child profile:', error);
    return false;
  }
}

export async function getFilters(childId: string): Promise<any> {
  try {
    const response = await fetch(`${API_URL}/api/filters/${childId}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    });

    const data = await response.json();
    if (data.success) {
      return data.filters;
    }
    return null;
  } catch (error) {
    console.error('Error fetching filters:', error);
    return null;
  }
}

export async function updateFilters(childId: string, blockedWords: string, blockedCategories: string): Promise<boolean> {
  try {
    console.log('Updating filters:', { childId, blockedWords, blockedCategories });
    const response = await fetch(`${API_URL}/api/filters/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ childId, blockedWords, blockedCategories })
    });

    if (!response.ok) {
      console.error('Failed to update filters. Status:', response.status);
      return false;
    }

    const data = await response.json();
    console.log('Filters update response:', data);
    return data.success;
  } catch (error) {
    console.error('Error updating filters:', error);
    return false;
  }
}

export async function createStory(
  userId: string,
  childId: string | null,
  title: string,
  prompt: string,
  tone: string,
  ageGroup: string,
  content: string,
  _videoUrl: string | null,
  storyId?: string | null,
  episodeNumber?: number,
  seriesId?: string | null,
  characterSeed?: number | null
): Promise<string | null> {
  try {
    const response = await fetch(`${API_URL}/api/stories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        childId,
        title,
        content,
        prompt,
        tone,
        ageGroup,
        status: 'draft',
        storyId: storyId || undefined,
        episodeNumber: episodeNumber || 1,
        seriesId: seriesId || undefined,
        characterSeed: characterSeed || undefined
      })
    });

    const data = await response.json();
    if (data.success && data.storyId) {
      return data.storyId;
    }
    return null;
  } catch (error) {
    console.error('Error creating story:', error);
    return null;
  }
}

export async function getStories(userId: string): Promise<any[]> {
  try {
    const response = await fetch(`${API_URL}/api/stories?userId=${userId}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    });

    const data = await response.json();
    if (data.success && data.stories) {
      return data.stories.map((story: any) => ({
        id: story.story_id,
        title: story.title,
        prompt: story.prompt || '',
        tone: story.tone || '',
        ageGroup: story.ageGroup || '',
        childId: story.child_id,
        content: story.content,
        videoUrl: null,
        createdAt: story.created_at,
        episodeNumber: story.episode_number || 1,
        seriesId: story.series_id || story.story_id
      }));
    }
    return [];
  } catch (error) {
    console.error('Error fetching stories:', error);
    return [];
  }
}

export async function getEpisodes(seriesId: string): Promise<any[]> {
  try {
    const response = await fetch(`${API_URL}/api/episodes/${seriesId}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    });

    const data = await response.json();
    if (data.success && data.episodes) {
      return data.episodes.map((ep: any) => ({
        id: ep.story_id,
        title: ep.title,
        prompt: ep.prompt || '',
        tone: ep.tone || '',
        ageGroup: ep.ageGroup || '',
        content: ep.content,
        episodeNumber: ep.episode_number || 1,
        seriesId: ep.series_id,
        createdAt: ep.created_at
      }));
    }
    return [];
  } catch (error) {
    console.error('Error fetching episodes:', error);
    return [];
  }
}

export async function getStoryById(storyId: string): Promise<any | null> {
  try {
    const response = await fetch(`${API_URL}/api/stories/${storyId}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    });

    const data = await response.json();
    if (data.success && data.story) {
      const story = data.story;
      console.log('Raw story from backend:', story);

      // Handle case-insensitive column names from SQLite
      const prompt = story.prompt || story.Prompt || '';
      const tone = story.tone || story.Tone || '';
      const ageGroup = story.ageGroup || story.ageGroup || story.AgeGroup || '';

      const mappedStory = {
        id: story.story_id || story.story_id,
        title: story.title || story.Title || '',
        prompt: prompt,
        tone: tone,
        ageGroup: ageGroup,
        content: story.content || story.Content || '',
        videoUrl: null,
        createdAt: story.created_at || story.created_at
      };

      console.log('Mapped story:', mappedStory);
      return mappedStory;
    }
    return null;
  } catch (error) {
    console.error('Error fetching story:', error);
    return null;
  }
}

export async function recordProgress(childId: string, storyId: string, completionPercentage: number): Promise<boolean> {
  try {
    const response = await fetch(`${API_URL}/api/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ childId, storyId, completionPercentage })
    });

    const data = await response.json();
    return data.success;
  } catch (error) {
    console.error('Error recording progress:', error);
    return false;
  }
}

export async function getChildProgress(childId: string): Promise<any[]> {
  try {
    const response = await fetch(`${API_URL}/api/progress/${childId}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    });

    const data = await response.json();
    if (data.success && data.progress) {
      return data.progress.map((p: any) => ({
        id: p.progress_id,
        completionPercentage: p.completion_percentage,
        watchedAt: p.watched_at,
        storyTitle: p.story_title || 'Unknown Story'
      }));
    }
    return [];
  } catch (error) {
    console.error('Error fetching progress:', error);
    return [];
  }
}

export async function getAnalytics(userId: string): Promise<any> {
  try {
    const response = await fetch(`${API_URL}/api/analytics?userId=${userId}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    });

    const data = await response.json();
    if (data.success && data.analytics) {
      return data.analytics;
    }
    return {
      totalStories: 0,
      totalChildren: 0,
      storiesByTone: {},
      storiesByAge: {},
      recentActivity: []
    };
  } catch (error) {
    console.error('Error fetching analytics:', error);
    return {
      totalStories: 0,
      totalChildren: 0,
      storiesByTone: {},
      storiesByAge: {},
      recentActivity: []
    };
  }
}

export function exportDatabase(): string {
  return localStorage.getItem('taletones_database') || '{}';
}

export function importDatabase(data: string): boolean {
  try {
    JSON.parse(data);
    localStorage.setItem('taletones_database', data);
    return true;
  } catch (error) {
    console.error('Error importing database:', error);
    return false;
  }
}

export function clearDatabase(): void {
  localStorage.removeItem('taletones_database');
}

export async function getAllUsers(): Promise<any[]> {
  try {
    const response = await fetch(`${API_URL}/api/debug/users`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    });

    if (response.ok) {
      const data = await response.json();
      return data.users || [];
    }
    return [];
  } catch (error) {
    return [];
  }
}

export async function clearBackendDatabase(): Promise<boolean> {
  try {
    const response = await fetch(`${API_URL}/api/debug/clear-database`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });

    return response.ok;
  } catch (error) {
    return false;
  }
}
