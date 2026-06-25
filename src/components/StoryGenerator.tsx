import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Sparkles, BookOpen, Wand2, Loader2, ArrowRight, ArrowLeft, RefreshCw, Video, History, Edit, ChevronLeft, ChevronRight, Download, Play, Pause } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { useDatabase } from '../contexts/DatabaseContext';
import { toast } from 'sonner';
import { StoryHistorySidebar } from './StoryHistorySidebar';

const AI_SERVICE_URL = import.meta.env.VITE_AI_SERVICE_URL || '/ai';
const API_URL = import.meta.env.VITE_API_URL || '';

interface Scene {
  scene_num: number;
  story_text: string;
  image_prompt: string;
  video_prompt: string;
  image_url: string | null;
  has_image: boolean;
  audio_prompt?: string;
  audio_prompts?: any[];
}

interface GeneratedStory {
  id: string;
  title: string;
  raw_text: string;
  prompt: string;
  tone: string;
  ageGroup: string;
  scenes: Scene[];
}

interface StoryGeneratorProps {
  onNavigate: (page: string) => void;
  onStoryGenerated: (story: any) => void;
}

export function StoryGenerator({ onNavigate, onStoryGenerated }: StoryGeneratorProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [storyPrompt, setStoryPrompt] = useState('');
  const [selectedTone, setSelectedTone] = useState('');
  const [selectedAge, setSelectedAge] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedStory, setGeneratedStory] = useState<GeneratedStory | null>(null);
  const [currentScene, setCurrentScene] = useState(0);
  const [sidebarRefreshTrigger, setSidebarRefreshTrigger] = useState(0);

  // Video generation state
  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);
  const [videoJobId, setVideoJobId] = useState<string | null>(null);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoStatus, setVideoStatus] = useState<string>('');
  const videoPollingRef = useRef<NodeJS.Timeout | null>(null);

  const { user } = useAuth();
  const { createStory, getStories, getChildProfiles } = useDatabase();
  const activeChildId = localStorage.getItem('taletones_active_child');
  const [children, setChildren] = useState<any[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>(activeChildId || 'none');

  useEffect(() => {
    if (user) {
      getChildProfiles(user.id).then(setChildren);
    }
  }, [user, getChildProfiles]);

  const tones = [
    { value: 'happy', label: 'Happy & Joyful', emoji: '😊' },
    { value: 'adventure', label: 'Adventure & Excitement', emoji: '🚀' },
    { value: 'moral', label: 'Moral & Educational', emoji: '📚' },
    { value: 'funny', label: 'Funny & Silly', emoji: '😂' }
  ];

  const ageGroups = [
    { value: '3-5', label: '3-5 years (Preschool)' },
    { value: '6-8', label: '6-8 years (Early Elementary)' },
    { value: '9-12', label: '9-12 years (Elementary)' }
  ];

  // ==================== PARSE RAW STORY TEXT INTO SCENES ====================

  function parseRawStoryText(rawText: string, storyId: string): Scene[] {
    const scenes: Scene[] = [];

    // Extract embedded STORY_ID from raw text (Python embeds this for history loading)
    const storyIdMatch = rawText.match(/^STORY_ID:\s*(\S+)/);
    const effectiveStoryId = storyIdMatch ? storyIdMatch[1] : storyId;

    // Find all scene numbers (case insensitive)
    const sceneNumbers = Array.from(
      new Set(
        Array.from(rawText.matchAll(/SCENE\s+(\d+):/gi), m => parseInt(m[1]))
      )
    ).sort((a, b) => a - b);

    for (const num of sceneNumbers) {
      let storyText = '';
      let imagePrompt = '';
      let videoPrompt = '';

      // Extract SCENE text
      const sceneMatch = rawText.match(
        new RegExp(`SCENE\\s+${num}:\\s*([\\s\\S]*?)(?=PROMPT\\s+${num}:)`, 'i')
      );
      if (sceneMatch) storyText = sceneMatch[1].trim();

      // Extract PROMPT (image prompt)
      const promptMatch = rawText.match(
        new RegExp(`PROMPT\\s+${num}:\\s*([\\s\\S]*?)(?=VIDEO_PROMPT\\s+${num}:)`, 'i')
      );
      if (promptMatch) imagePrompt = promptMatch[1].trim();

      // Extract VIDEO_PROMPT
      const videoMatch = rawText.match(
        new RegExp(`VIDEO_PROMPT\\s+${num}:\\s*([\\s\\S]*?)(?=SCENE\\s+\\d+:|$)`, 'i')
      );
      if (videoMatch) videoPrompt = videoMatch[1].trim();

      scenes.push({
        scene_num: num,
        story_text: storyText,
        image_prompt: imagePrompt,
        video_prompt: videoPrompt,
        image_url: `/api/scenes/${effectiveStoryId}/${num}/image`,
        has_image: true, // Assume images exist; the <img> will show fallback if 404
        audio_prompt: '', // Populated by backend during generation, empty for history reconstruction
        audio_prompts: [] // Populated by backend during generation
      });
    }

    return scenes;
  }

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (videoPollingRef.current) {
        clearInterval(videoPollingRef.current);
      }
    };
  }, []);

  // ==================== STORY GENERATION ====================

  const handleGenerateStory = async () => {
    if (!storyPrompt || !selectedTone || !selectedAge) {
      toast.error('Please fill in all fields');
      return;
    }

    // Determine the active child ID (either from child profile login or manual selection)
    const effectiveChildId = activeChildId || (selectedChildId !== 'none' ? selectedChildId : null);

    // ==================== PARENTAL FILTER CHECK ====================
    if (effectiveChildId) {
      try {
        toast.info('Checking content filters...');
        const filterRes = await fetch(`${API_URL}/api/story/validate-prompt`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ childId: effectiveChildId, prompt: storyPrompt })
        });
        const filterData = await filterRes.json();
        if (filterData.valid === false) {
          toast.error(filterData.message || 'This story idea was blocked by parental filters.');
          return;
        }
      } catch (filterError) {
        console.warn('Filter validation unavailable, proceeding:', filterError);
      }
    }

    setIsGenerating(true);
    setGeneratedStory(null);
    setCurrentScene(0);
    setVideoUrl(null);
    setVideoJobId(null);

    try {
      const response = await fetch(`${AI_SERVICE_URL}/api/story/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: storyPrompt,
          tone: selectedTone,
          ageGroup: selectedAge
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Server error: ${response.status}`);
      }

      const data = await response.json();

      if (!data.success || !data.story) {
        throw new Error(data.message || 'Failed to generate story');
      }

      const story: GeneratedStory = data.story;
      setGeneratedStory(story);
      onStoryGenerated(story);

      // Save to database — pass the Python-generated story.id so both
      // backends share the same ID. This lets the Videos page load the
      // video file from assets/videos/{id}.mp4 later.
      if (user) {
        const dbStoryId = await createStory(
          user.id, selectedChildId === 'none' ? null : selectedChildId, story.title,
          storyPrompt, selectedTone, selectedAge, story.raw_text, null, story.id,
          1, null, story.characterSeed
        );
        if (dbStoryId) {
          setSidebarRefreshTrigger(prev => prev + 1);
        }
      }

      toast.success(`Story generated with ${story.scenes.length} scenes!`);
    } catch (error) {
      console.error('Error generating story:', error);
      let msg = 'Failed to generate story';
      if (error instanceof TypeError && error.message.includes('fetch')) {
        msg = 'Cannot connect to AI service. Please ensure the Python server is running on port 8000.';
      } else if (error instanceof Error) {
        msg = error.message;
      }
      toast.error(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  // ==================== VIDEO GENERATION ====================

  const handleGenerateVideo = async () => {
    if (!generatedStory) return;

    setIsGeneratingVideo(true);
    setVideoProgress(0);
    setVideoStatus('Starting video generation...');
    setVideoUrl(null);

    try {
      const response = await fetch(`${AI_SERVICE_URL}/api/video/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storyId: generatedStory.id,
          scenes: generatedStory.scenes.map(s => ({
            scene_num: s.scene_num,
            video_prompt: s.video_prompt,
            image_prompt: s.image_prompt,
            audio_prompt: s.audio_prompt,
            audio_prompts: s.audio_prompts
          })),
          duration: 10.0,
          fps: 60
        })
      });

      const data = await response.json();
      if (!data.success) throw new Error(data.message || 'Failed to start video generation');

      setVideoJobId(data.jobId);
      toast.success('Video generation started!');

      // Start polling for progress
      videoPollingRef.current = setInterval(async () => {
        try {
          const statusRes = await fetch(`${AI_SERVICE_URL}/api/video/status/${data.jobId}`);

          // If job not found (e.g. server restarted), stop polling and reset
          if (statusRes.status === 404) {
            clearInterval(videoPollingRef.current!);
            videoPollingRef.current = null;
            setIsGeneratingVideo(false);
            setVideoJobId(null);
            setVideoProgress(0);
            setVideoStatus('');
            toast.error('Video generation session lost. Please try again.');
            return;
          }

          const statusData = await statusRes.json();

          if (statusData.status === 'complete') {
            clearInterval(videoPollingRef.current!);
            videoPollingRef.current = null;
            setVideoProgress(100);
            setVideoStatus('Video ready!');
            setIsGeneratingVideo(false);
            toast.success('Video generated! Redirecting to Videos page...');
            // Navigate to the dedicated Videos page with the current story
            if (generatedStory) {
              onStoryGenerated(generatedStory);
            }
            setTimeout(() => onNavigate('video'), 1000);
          } else if (statusData.status === 'failed') {
            clearInterval(videoPollingRef.current!);
            videoPollingRef.current = null;
            setIsGeneratingVideo(false);
            setVideoStatus('Generation failed');
            toast.error(statusData.error || 'Video generation failed');
          } else {
            setVideoProgress(statusData.progress || 0);
            setVideoStatus(`Generating scene ${statusData.completedScenes || 0}/${statusData.totalScenes || 0}...`);
          }
        } catch {
          // Silent retry on network errors
        }
      }, 5000);
    } catch (error) {
      setIsGeneratingVideo(false);
      toast.error(error instanceof Error ? error.message : 'Failed to generate video');
    }
  };

  // ==================== NAVIGATION ====================

  const handleNewStory = () => {
    // Stop any active video polling
    if (videoPollingRef.current) {
      clearInterval(videoPollingRef.current);
      videoPollingRef.current = null;
    }
    setGeneratedStory(null);
    setStoryPrompt('');
    setSelectedTone('');
    setSelectedAge('');
    setCurrentScene(0);
    setVideoUrl(null);
    setVideoJobId(null);
    setVideoProgress(0);
    setIsGeneratingVideo(false);
    setVideoStatus('');
  };

  const handleLoadStory = (story: any) => {
    if (!story) {
      handleNewStory();
      return;
    }

    // Detect which field contains the raw AI output (has SCENE markers)
    // Old buggy saves: raw_text in `prompt`, user prompt in `tone`, tone in `ageGroup`, age in `content`
    // New correct saves: raw_text in `content`, user prompt in `prompt`, tone in `tone`, age in `ageGroup`
    const hasSceneMarkers = (text: string) => /SCENE\s+\d+:/i.test(text || '');

    let rawText = '';
    let userPrompt = '';
    let userTone = '';
    let userAge = '';

    if (hasSceneMarkers(story.content)) {
      // New correct mapping
      rawText = story.content;
      userPrompt = story.prompt || '';
      userTone = story.tone || '';
      userAge = story.ageGroup || '';
    } else if (hasSceneMarkers(story.prompt)) {
      // Old buggy mapping: prompt=rawText, tone=userPrompt, ageGroup=tone, content=age
      rawText = story.prompt;
      userPrompt = story.tone || '';
      userTone = story.ageGroup || '';
      userAge = story.content || '';
    } else {
      // No scene markers found anywhere — just fill the form
      rawText = '';
      userPrompt = story.prompt || story.tone || '';
      userTone = story.tone || '';
      userAge = story.ageGroup || '';
    }

    // Fill the form fields with user's original inputs
    setStoryPrompt(userPrompt);
    setSelectedTone(userTone);
    setSelectedAge(userAge);
    setCurrentScene(0);
    setVideoUrl(null);
    setVideoJobId(null);
    setIsGeneratingVideo(false);
    setVideoStatus('');

    const storyId = story.id || '';

    if (rawText && storyId) {
      const scenes = parseRawStoryText(rawText, storyId);

      // Extract the Python UUID from embedded STORY_ID tag for video URLs
      const embeddedIdMatch = rawText.match(/^STORY_ID:\s*(\S+)/);
      const effectiveId = embeddedIdMatch ? embeddedIdMatch[1] : storyId;

      if (scenes.length > 0) {
        // Build a GeneratedStory object from history
        const reconstructed: GeneratedStory = {
          id: effectiveId,
          title: story.title || 'Untitled Story',
          raw_text: rawText,
          prompt: userPrompt,
          tone: userTone,
          ageGroup: userAge,
          scenes: scenes
        };
        setGeneratedStory(reconstructed);
        onStoryGenerated(reconstructed);

        toast.success(`Loaded story with ${scenes.length} scenes`);
        return;
      }
    }

    // Fallback: if no scenes could be parsed, just fill the form
    setGeneratedStory(null);
    toast.info('Story loaded — click Generate to recreate scenes');
  };

  const nextScene = () => {
    if (generatedStory && currentScene < generatedStory.scenes.length - 1) {
      setCurrentScene(prev => prev + 1);
    }
  };

  const prevScene = () => {
    if (currentScene > 0) {
      setCurrentScene(prev => prev - 1);
    }
  };

  // ==================== RENDER: SCENE VIEWER ====================

  if (generatedStory && generatedStory.scenes.length > 0) {
    const scene = generatedStory.scenes[currentScene];
    const totalScenes = generatedStory.scenes.length;

    return (
      <>
        <div className="flex min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50">
          {/* Sidebar */}
          <StoryHistorySidebar
            onSelectStory={handleLoadStory}
            refreshTrigger={sidebarRefreshTrigger}
          />

          <div className="flex-1 flex flex-col">
            {/* Top Bar */}
            <div className="px-6 pt-6 pb-2 flex items-center justify-between">
              <Button
                onClick={handleNewStory}
                variant="ghost"
                className="text-purple-700 hover:text-purple-900 hover:bg-purple-100"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                New Story
              </Button>
              <h2 className="text-lg font-semibold text-purple-800 truncate max-w-md">
                {generatedStory.title}
              </h2>
              <div className="text-sm text-purple-600 font-medium">
                Scene {currentScene + 1} of {totalScenes}
              </div>
            </div>

            {/* Scene Viewer */}
            <div className="flex-1 px-6 pb-6">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="h-full flex flex-col"
              >
                <Card className="flex-1 shadow-2xl border-none overflow-hidden bg-white/80 backdrop-blur-sm">
                  <CardContent className="p-0 h-full flex flex-col">
                    {/* Scene Image */}
                    <div className="relative flex-1 min-h-[400px] bg-gradient-to-b from-gray-900 to-gray-800 overflow-hidden">
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={currentScene}
                          initial={{ opacity: 0, scale: 1.05 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.95 }}
                          transition={{ duration: 0.5 }}
                          className="absolute inset-0"
                        >
                          {scene.has_image && scene.image_url ? (
                            <img
                              src={`${AI_SERVICE_URL}${scene.image_url}`}
                              alt={`Scene ${scene.scene_num}`}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                // Image not found (404) — hide img and show fallback
                                (e.target as HTMLImageElement).style.display = 'none';
                                const fallback = (e.target as HTMLImageElement).nextElementSibling as HTMLElement;
                                if (fallback) fallback.style.display = 'flex';
                              }}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <div className="text-center text-gray-400">
                                <BookOpen className="h-16 w-16 mx-auto mb-4 opacity-50" />
                                <p>Scene {scene.scene_num}</p>
                              </div>
                            </div>
                          )}
                        </motion.div>
                      </AnimatePresence>

                      {/* Narration Overlay */}
                      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 via-black/50 to-transparent p-8">
                        <AnimatePresence mode="wait">
                          <motion.p
                            key={currentScene}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -20 }}
                            transition={{ duration: 0.4, delay: 0.2 }}
                            className="text-white text-lg md:text-xl leading-relaxed font-medium max-w-3xl"
                          >
                            {scene.story_text}
                          </motion.p>
                        </AnimatePresence>
                      </div>

                      {/* Navigation Arrows */}
                      {currentScene > 0 && (
                        <button
                          onClick={prevScene}
                          className="absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/20 hover:bg-white/40 backdrop-blur-sm flex items-center justify-center text-white transition-all duration-200"
                        >
                          <ChevronLeft className="h-6 w-6" />
                        </button>
                      )}
                      {currentScene < totalScenes - 1 && (
                        <button
                          onClick={nextScene}
                          className="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/20 hover:bg-white/40 backdrop-blur-sm flex items-center justify-center text-white transition-all duration-200"
                        >
                          <ChevronRight className="h-6 w-6" />
                        </button>
                      )}

                      {/* Scene Counter Badge */}
                      <div className="absolute top-4 right-4 bg-black/40 backdrop-blur-sm text-white text-sm px-3 py-1 rounded-full">
                        {currentScene + 1} / {totalScenes}
                      </div>
                    </div>

                    {/* Scene Dots + Actions */}
                    <div className="p-6 bg-white">
                      {/* Scene Progress Dots */}
                      <div className="flex items-center justify-center gap-2 mb-6">
                        {generatedStory.scenes.map((_, idx) => (
                          <button
                            key={idx}
                            onClick={() => setCurrentScene(idx)}
                            className={`w-3 h-3 rounded-full transition-all duration-300 ${idx === currentScene
                              ? 'bg-purple-600 scale-125'
                              : idx < currentScene
                                ? 'bg-purple-300'
                                : 'bg-gray-300'
                              }`}
                          />
                        ))}
                      </div>

                      {/* Video Section */}
                      {videoUrl ? (
                        <div className="mb-4">
                          <video
                            controls
                            className="w-full rounded-xl shadow-lg max-h-[400px]"
                            src={videoUrl}
                          />
                          <div className="flex gap-3 mt-4">
                            <a
                              href={videoUrl}
                              download={`${generatedStory.title}.mp4`}
                              className="flex-1"
                            >
                              <Button className="w-full !bg-purple-600 hover:!bg-purple-700 !text-white rounded-full">
                                <Download className="mr-2 h-4 w-4" />
                                Download Video
                              </Button>
                            </a>
                            <Button
                              onClick={handleNewStory}
                              variant={undefined}
                              className="flex-1 !bg-purple-100 hover:!bg-purple-200 !text-purple-700 rounded-full border-0"
                              style={{ backgroundColor: '#f3e8ff', color: '#6b21a8' }}
                            >
                              <RefreshCw className="mr-2 h-4 w-4" />
                              Create New Story
                            </Button>
                          </div>
                        </div>
                      ) : isGeneratingVideo ? (
                        <div className="mb-4">
                          <div className="bg-purple-50 rounded-xl p-6">
                            <div className="flex items-center justify-between mb-3">
                              <span className="text-purple-700 font-medium">{videoStatus}</span>
                              <span className="text-purple-600 text-sm font-bold">{videoProgress}%</span>
                            </div>
                            <div className="w-full bg-purple-200 rounded-full h-3 overflow-hidden">
                              <motion.div
                                className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full"
                                initial={{ width: 0 }}
                                animate={{ width: `${videoProgress}%` }}
                                transition={{ duration: 0.5 }}
                              />
                            </div>
                            <p className="text-purple-500 text-xs mt-2">
                              This may take several minutes depending on scene count...
                            </p>
                          </div>
                        </div>
                      ) : (
                        /* Action Buttons */
                        <div className="flex flex-wrap gap-3">
                          <Button
                            onClick={handleGenerateVideo}
                            variant={undefined}
                            className="flex-1 !bg-gradient-to-r !from-purple-600 !to-pink-600 hover:!from-purple-700 hover:!to-pink-700 !text-white px-4 py-3 text-sm rounded-full shadow-lg hover:shadow-xl transition-all duration-300 border-0"
                          >
                            <Video className="mr-2 h-4 w-4" />
                            Generate Video
                          </Button>

                          <Button
                            onClick={handleNewStory}
                            variant={undefined}
                            className="!bg-purple-100 hover:!bg-purple-200 !text-purple-700 px-4 py-3 text-sm rounded-full border-0"
                            style={{ backgroundColor: '#f3e8ff', color: '#6b21a8' }}
                          >
                            <RefreshCw className="mr-2 h-4 w-4" />
                            New Story
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ==================== RENDER: GENERATION FORM ====================

  return (
    <>
      <div className="flex min-h-screen bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50">
        {/* Sidebar */}
        <StoryHistorySidebar
          onSelectStory={handleLoadStory}
          refreshTrigger={sidebarRefreshTrigger}
          filterChildId={selectedChildId === 'none' ? null : selectedChildId}
        />

        <div className="flex-1 flex items-center justify-center py-8 px-4 sm:px-6 lg:px-8">
          <div className="w-full max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              <Card className="shadow-2xl border-none overflow-hidden bg-white/90 backdrop-blur-sm">
                <CardHeader
                  className="text-center pb-6 p-8"
                  style={{ backgroundColor: '#e9d5ff', color: '#6b21a8' }}
                >
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', delay: 0.2 }}
                  >
                    <Sparkles className="h-12 w-12 mx-auto mb-3 text-yellow-300" />
                  </motion.div>
                  <CardTitle className="text-3xl font-bold" style={{ color: '#6b21a8' }}>Create Your Story</CardTitle>
                  <p className="mt-2" style={{ color: '#6b21a8' }}>
                    Describe your story idea and we'll bring it to life with AI-generated scenes and video
                  </p>
                </CardHeader>

                <CardContent className="p-8 space-y-6">
                  {/* Story Prompt */}
                  <div className="space-y-2">
                    <Label htmlFor="story-prompt" className="text-gray-700 font-medium flex items-center">
                      <BookOpen className="h-4 w-4 mr-2 text-purple-500" />
                      Story Idea
                    </Label>
                    <Textarea
                      id="story-prompt"
                      placeholder="A brave little astronaut exploring a candy planet with her robot friend..."
                      value={storyPrompt}
                      onChange={(e) => setStoryPrompt(e.target.value)}
                      className="min-h-[120px] resize-none border-purple-200 focus:border-purple-500 focus:ring-purple-500 rounded-xl"
                    />
                  </div>

                  {/* Tone, Age Group & Child Profile */}
                  <div className={`grid grid-cols-1 ${!activeChildId ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4`}>
                    <div className="space-y-2">
                      <Label className="text-gray-700 font-medium">Story Tone</Label>
                      <Select value={selectedTone} onValueChange={setSelectedTone}>
                        <SelectTrigger className="border-purple-200 focus:ring-purple-500 rounded-xl">
                          <SelectValue placeholder="Select tone" />
                        </SelectTrigger>
                        <SelectContent>
                          {tones.map(tone => (
                            <SelectItem key={tone.value} value={tone.value}>
                              {tone.emoji} {tone.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-gray-700 font-medium">Age Group</Label>
                      <Select value={selectedAge} onValueChange={setSelectedAge}>
                        <SelectTrigger className="border-purple-200 focus:ring-purple-500 rounded-xl">
                          <SelectValue placeholder="Select age" />
                        </SelectTrigger>
                        <SelectContent>
                          {ageGroups.map(age => (
                            <SelectItem key={age.value} value={age.value}>
                              {age.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {!activeChildId && (
                      <div className="space-y-2">
                        <Label className="text-gray-700 font-medium">For Child (Optional)</Label>
                        <Select value={selectedChildId} onValueChange={setSelectedChildId}>
                          <SelectTrigger className="border-purple-200 focus:ring-purple-500 rounded-xl">
                            <SelectValue placeholder="Select child" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">General (No Child)</SelectItem>
                            {children.map(child => (
                              <SelectItem key={child.id} value={child.id}>
                                {child.avatar || '👶'} {child.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>

                  {/* Generate Button */}
                  <Button
                    onClick={handleGenerateStory}
                    disabled={isGenerating || !storyPrompt || !selectedTone || !selectedAge}
                    className="w-full !bg-purple-900 !text-white py-4 text-lg rounded-full shadow-md hover:shadow-lg transition-all duration-300 disabled:opacity-100 border-0"
                    style={{ backgroundColor: '#581c87', color: '#ffffff' }}
                  >
                    {isGenerating ? (
                      <div className="flex items-center">
                        <Loader2 className="mr-3 h-5 w-5 animate-spin" />
                        <div className="text-left">
                          <div>Creating your story...</div>
                          <div className="text-xs text-purple-200 font-normal">Generating scenes & images with AI</div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <Wand2 className="mr-2 h-5 w-5" />
                        Generate Story
                      </>
                    )}
                  </Button>

                  {isGenerating && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="text-center"
                    >
                      <div className="flex items-center justify-center gap-2 text-purple-600">
                        <div className="flex gap-1">
                          <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce [animation-delay:0s]" />
                          <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce [animation-delay:0.2s]" />
                          <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce [animation-delay:0.4s]" />
                        </div>
                        <span className="text-sm">This may take 30-60 seconds</span>
                      </div>
                    </motion.div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </div>
      </div>
    </>
  );
}