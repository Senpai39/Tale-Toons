import React, { useState, useEffect, useRef } from 'react';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Textarea } from './ui/textarea';
import { Download, RefreshCw, Play, Pause, Volume2, VolumeX, ArrowLeft, Loader2, Plus, PlayCircle, ChevronRight, Maximize, Minimize } from 'lucide-react';
import { Slider } from './ui/slider';
import { motion, AnimatePresence } from 'motion/react';
import { StoryHistorySidebar } from './StoryHistorySidebar';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { useDatabase } from '../contexts/DatabaseContext';
import { getEpisodes } from '../utils/database';

interface VideoPreviewProps {
  onNavigate: (page: string) => void;
  video?: any;
}

const AI_SERVICE_URL = import.meta.env.VITE_AI_SERVICE_URL || '/ai';

export function VideoPreview({ onNavigate, video }: VideoPreviewProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState([0]);
  const [volume, setVolume] = useState([80]);
  const [isDownloading, setIsDownloading] = useState(false);
  const [duration, setDuration] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);

  // Episode continuation state
  const [episodes, setEpisodes] = useState<any[]>([]);
  const [showContinuationModal, setShowContinuationModal] = useState(false);
  const [continuationPrompt, setContinuationPrompt] = useState('');
  const [isGeneratingContinuation, setIsGeneratingContinuation] = useState(false);

  const { user } = useAuth();
  const { createStory } = useDatabase();

  const formatTime = (time: number) => {
    if (isNaN(time)) return '0:00';
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // Mock video data
  const mockVideo = {
    title: "The Flying Cat Adventure",
    duration: "3:24",
    thumbnail: "https://images.unsplash.com/photo-1631426964394-06606872d836?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxjaGlsZHJlbiUyMHJlYWRpbmclMjBjb2xvcmZ1bCUyMGJvb2t8ZW58MXx8fHwxNzU5NzU5MDU3fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
    moralLesson: "Believing in yourself and never giving up on your dreams",
    educationalSummary: "This story teaches children about perseverance, self-confidence, and the importance of trying new things even when they seem impossible."
  };

  const [selectedStory, setSelectedStory] = useState<any>(video || null);
  const [videoExists, setVideoExists] = useState<boolean | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Educational summary states
  const [moralLesson, setMoralLesson] = useState<string>('');
  const [educationalSummary, setEducationalSummary] = useState<string>('');
  const [isLoadingSummary, setIsLoadingSummary] = useState<boolean>(false);

  // Use real data if available, fallback to mock details
  const currentVideo = selectedStory || mockVideo;

  // Extract embedded Python UUID from content for correct video URL
  const getEffectiveId = (story: any) => {
    if (!story) return null;
    const content = story.raw_text || story.content || '';
    const match = content.match(/^STORY_ID:\s*(\S+)/);
    return match ? match[1] : story.id;
  };
  const effectiveVideoId = getEffectiveId(selectedStory);
  const videoSourceUrl = effectiveVideoId ? `${AI_SERVICE_URL}/api/video/story/${effectiveVideoId}` : null;

  useEffect(() => {
    if (video) setSelectedStory(video);
  }, [video]);

  // Check if video file exists when story changes
  useEffect(() => {
    if (videoSourceUrl) {
      setVideoExists(null); // loading
      fetch(videoSourceUrl, { method: 'HEAD' })
        .then(res => setVideoExists(res.ok))
        .catch(() => setVideoExists(false));
    } else {
      setVideoExists(null);
    }
  }, [videoSourceUrl]);

  // Fetch educational summary
  useEffect(() => {
    let textToSummarize = '';

    if (selectedStory) {
      // Intelligently find the raw story text, handling both old and new DB schemas
      if (selectedStory.raw_text && /SCENE\s+\d+:/i.test(selectedStory.raw_text)) {
        textToSummarize = selectedStory.raw_text;
      } else if (selectedStory.content && /SCENE\s+\d+:/i.test(selectedStory.content)) {
        textToSummarize = selectedStory.content;
      } else if (selectedStory.prompt && /SCENE\s+\d+:/i.test(selectedStory.prompt)) {
        textToSummarize = selectedStory.prompt;
      } else {
        textToSummarize = selectedStory.raw_text || selectedStory.content || '';
      }
    }

    if (textToSummarize) {
      setIsLoadingSummary(true);
      fetch(`${AI_SERVICE_URL}/api/stories/summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ story_text: textToSummarize })
      })
        .then(res => res.json())
        .then(data => {
          if (data.success && data.summary) {
            setMoralLesson(data.summary.moralLesson || '');
            setEducationalSummary(data.summary.educationalSummary || '');
          }
        })
        .catch(err => console.error("Error fetching summary:", err))
        .finally(() => setIsLoadingSummary(false));
    } else {
      setMoralLesson('');
      setEducationalSummary('');
    }
  }, [selectedStory]);

  // Fetch episodes for the current story's series
  useEffect(() => {
    if (selectedStory?.id) {
      const seriesId = selectedStory.seriesId || selectedStory.series_id || selectedStory.id;
      getEpisodes(seriesId).then(eps => {
        if (eps.length > 0) setEpisodes(eps);
        else setEpisodes([{ id: selectedStory.id, title: selectedStory.title, episodeNumber: 1, seriesId }]);
      }).catch(() => setEpisodes([]));
    }
  }, [selectedStory]);

  const handleGenerateContinuation = async () => {
    if (!continuationPrompt.trim() || !selectedStory) return;

    setIsGeneratingContinuation(true);
    const rawText = selectedStory.raw_text || selectedStory.content || selectedStory.prompt || '';
    const seriesId = selectedStory.seriesId || selectedStory.series_id || selectedStory.id;
    const nextEp = episodes.length > 0 ? Math.max(...episodes.map(e => e.episodeNumber || 1)) + 1 : 2;

    try {
      // Step 1: Generate story continuation (scenes + images)
      toast.info('Generating story continuation...');
      const res = await fetch(`${AI_SERVICE_URL}/api/story/continue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previousStoryId: selectedStory.id,
          previousRawText: rawText,
          continuationPrompt: continuationPrompt.trim(),
          tone: selectedStory.tone || '',
          ageGroup: selectedStory.ageGroup || '',
          episodeNumber: nextEp,
          characterSeed: selectedStory.characterSeed || selectedStory.character_seed || null
        })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);

      const story = data.story;

      // Step 2: Save to DB
      if (user) {
        const childId = localStorage.getItem('taletones_active_child');
        await createStory(user.id, childId, story.title, continuationPrompt.trim(), story.tone, story.ageGroup, story.raw_text, null, story.id, nextEp, seriesId, story.characterSeed);
      }

      toast.success(`Episode ${nextEp} story & images generated!`);
      setContinuationPrompt('');
      setShowContinuationModal(false);

      // Step 3: Trigger video generation
      if (story.scenes && story.scenes.length > 0) {
        toast.info('Starting video generation for the new episode...');
        try {
          const videoRes = await fetch(`${AI_SERVICE_URL}/api/video/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              storyId: story.id,
              scenes: story.scenes.map((s: any) => ({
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
          const videoData = await videoRes.json();
          if (videoData.success && videoData.jobId) {
            toast.success('Video generation started! It will be ready soon.');
          }
        } catch (videoErr) {
          console.error('Video generation trigger failed:', videoErr);
          toast.warning('Story created but video generation could not be started. You can generate it from the Story Generator.');
        }
      }

      // Refresh episodes and select new one
      setSelectedStory({ ...story, seriesId, series_id: seriesId });
      const updatedEps = await getEpisodes(seriesId);
      setEpisodes(updatedEps.length > 0 ? updatedEps : [...episodes, { id: story.id, title: story.title, episodeNumber: nextEp, seriesId }]);
    } catch (err: any) {
      toast.error(err.message || 'Failed to generate continuation');
    } finally {
      setIsGeneratingContinuation(false);
    }
  };

  const handlePlayPause = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
        setIsPlaying(false);
      } else {
        // Check if enough data is buffered before playing
        if (videoRef.current.readyState < 3) {
          toast.info('Buffering video...');
        }
        const playPromise = videoRef.current.play();
        if (playPromise !== undefined) {
          playPromise.then(() => {
            setIsPlaying(true);
          }).catch(error => {
            console.error("Error playing video:", error);
            setIsPlaying(false);
          });
        } else {
          setIsPlaying(true);
        }
      }
    } else if (!videoSourceUrl) {
      setIsPlaying(!isPlaying); // Mock player
    }
  };

  const handleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      containerRef.current.requestFullscreen();
    }
  };

  // Listen for fullscreen changes
  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  const handleSelectStory = (story: any) => {
    if (story) {
      setSelectedStory(story);
      setIsPlaying(false);
      setProgress([0]);
    }
  };

  const handleDownload = () => {
    if (videoSourceUrl) {
      const a = document.createElement('a');
      a.href = videoSourceUrl;
      a.download = `${currentVideo.title || 'story'}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    toast.info('No video available to download yet.');
  };

  const activeChildId = localStorage.getItem('taletones_active_child');

  return (
    <div className="flex min-h-screen bg-purple-100">
      <StoryHistorySidebar
        onSelectStory={handleSelectStory}
        selectedStoryId={selectedStory?.id}
        filterChildId={activeChildId || undefined}
      />
      <div className="flex-1 py-10 pb-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          {/* Back Button */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3 }}
          >
            <Button
              onClick={() => onNavigate('generator')}
              variant="ghost"
              className="mb-6 text-gray-600 hover:text-gray-800"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Generator
            </Button>
          </motion.div>

          <div className="grid lg:grid-cols-3 gap-8">
            {/* Video Player */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="lg:col-span-2"
            >
              <Card className="shadow-2xl border-none overflow-hidden">
                <CardHeader className="!bg-purple-200 !text-purple-800 p-6" style={{ backgroundColor: '#e9d5ff', color: '#6b21a8' }}>
                  <CardTitle className="text-2xl">{currentVideo.title}</CardTitle>
                  <p className="text-purple-800">Ready to watch your magical story!</p>
                </CardHeader>

                <CardContent className="p-0">
                  {/* Video Preview Area */}
                  <div ref={containerRef} className="relative bg-black aspect-video flex-1 flex items-center justify-center">
                    {videoSourceUrl && videoExists === true ? (
                      <video
                        ref={videoRef}
                        src={videoSourceUrl}
                        preload="auto"
                        playsInline
                        className="w-full h-full object-contain"
                        muted={isMuted}
                        onPlay={() => setIsPlaying(true)}
                        onPause={() => setIsPlaying(false)}
                        onLoadedMetadata={(e) => {
                          const target = e.target as HTMLVideoElement;
                          setDuration(target.duration);
                        }}
                        onTimeUpdate={(e) => {
                          const target = e.target as HTMLVideoElement;
                          setCurrentTime(target.currentTime);
                          setProgress([(target.currentTime / (target.duration || 1)) * 100]);
                        }}
                        onError={(e) => {
                          console.error("Video element error:", e);
                          // If video fails to load/play, fallback to not exists state
                          setVideoExists(false);
                        }}
                      />
                    ) : videoSourceUrl && videoExists === null ? (
                      <div className="flex flex-col items-center justify-center text-white">
                        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-white mb-4"></div>
                        <p className="text-sm opacity-70">Checking for video...</p>
                      </div>
                    ) : videoSourceUrl && videoExists === false ? (
                      <div className="flex flex-col items-center justify-center text-white p-8 text-center">
                        <div className="text-5xl mb-4">🎬</div>
                        <p className="text-lg font-semibold mb-2">No video generated yet</p>
                        <p className="text-sm opacity-70 mb-4">Go to the Story Generator to create a video for this story</p>
                        <Button
                          onClick={() => onNavigate('generator')}
                          className="!bg-purple-600 hover:!bg-purple-700 !text-white rounded-full border-0"
                        >
                          Generate Video
                        </Button>
                      </div>
                    ) : (
                      <img
                        src={currentVideo.thumbnail}
                        alt="Video thumbnail"
                        className="w-full h-full object-cover opacity-80"
                      />
                    )}

                    {/* Play Overlay (Only show if not playing) */}
                    {!isPlaying && (
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center pointer-events-none">
                        <Button
                          onClick={(e) => { e.stopPropagation(); handlePlayPause(); }}
                          className="pointer-events-auto bg-white/20 hover:bg-white/30 text-white border-2 border-white rounded-full w-20 h-20 flex items-center justify-center backdrop-blur-sm transition-all duration-300 hover:scale-110"
                        >
                          <Play className="h-8 w-8 ml-1" />
                        </Button>
                      </div>
                    )}

                    {/* Progress Indicator */}
                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4 opacity-0 hover:opacity-100 transition-opacity duration-300">
                      <div className="flex items-center space-x-4 text-white">
                        <span className="text-sm">{formatTime(currentTime)}</span>
                        <div className="flex-1">
                          <Slider
                            value={progress}
                            onValueChange={(vals) => {
                              setProgress(vals);
                              if (videoRef.current && duration) {
                                const newTime = (vals[0] / 100) * duration;
                                videoRef.current.currentTime = newTime;
                                setCurrentTime(newTime);
                              }
                            }}
                            max={100}
                            step={1}
                            className="w-full"
                          />
                        </div>
                        <span className="text-sm">{formatTime(duration)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Video Controls */}
                  <div className="p-6 bg-gray-50 border-t border-gray-200">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-4">
                        <Button
                          onClick={handlePlayPause}
                          variant="ghost"
                          size="sm"
                          className="rounded-full"
                        >
                          {isPlaying ? (
                            <Pause className="h-5 w-5" />
                          ) : (
                            <Play className="h-5 w-5" />
                          )}
                        </Button>

                        <div className="flex items-center space-x-2">
                          <Button
                            onClick={() => {
                              setIsMuted(!isMuted);
                              if (videoRef.current) videoRef.current.muted = !isMuted;
                            }}
                            variant="ghost"
                            size="sm"
                            className="rounded-full"
                          >
                            {isMuted ? (
                              <VolumeX className="h-5 w-5" />
                            ) : (
                              <Volume2 className="h-5 w-5" />
                            )}
                          </Button>
                          <div className="w-20">
                            <Slider
                              value={volume}
                              onValueChange={(vals) => {
                                setVolume(vals);
                                if (videoRef.current) {
                                  videoRef.current.volume = vals[0] / 100;
                                  if (vals[0] > 0 && isMuted) {
                                    setIsMuted(false);
                                    videoRef.current.muted = false;
                                  }
                                }
                              }}
                              max={100}
                              step={1}
                              disabled={isMuted}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3">
                        <span className="text-sm text-gray-600">
                          {formatTime(duration)}
                        </span>
                        <Button
                          onClick={handleFullscreen}
                          variant="ghost"
                          size="sm"
                          className="rounded-full"
                          title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                        >
                          {isFullscreen ? (
                            <Minimize className="h-5 w-5" />
                          ) : (
                            <Maximize className="h-5 w-5" />
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Episodes Section */}
              {selectedStory?.id && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.3 }}
                  className="mt-6 mb-12"
                >
                  <Card className="shadow-xl border border-purple-100 overflow-hidden" style={{ backgroundColor: '#faf5ff' }}>
                    <CardHeader className="pb-3 pt-5 px-6" style={{ backgroundColor: '#f3e8ff' }}>
                      <CardTitle className="text-lg flex items-center gap-2" style={{ color: '#6b21a8' }}>
                        <PlayCircle className="h-5 w-5" style={{ color: '#9333ea' }} />
                        Episodes
                        <span className="text-sm font-normal ml-1" style={{ color: '#a855f7' }}>
                          ({episodes.length} {episodes.length === 1 ? 'episode' : 'episodes'})
                        </span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="px-6 pb-5 pt-4">
                      <div className="flex gap-4 overflow-x-auto pb-2" style={{ scrollbarWidth: 'thin' }}>
                        {episodes.map((ep, idx) => {
                          const isActive = ep.id === selectedStory?.id;
                          const epThumbUrl = `${AI_SERVICE_URL}/api/scenes/${ep.id}/1/image`;
                          return (
                            <button
                              key={ep.id || idx}
                              onClick={async () => {
                                if (!isActive) {
                                  const { getStoryById } = await import('../utils/database');
                                  const story = await getStoryById(ep.id);
                                  if (story) {
                                    // Resolve seriesId and reload all episodes for the new story
                                    const newSeriesId = ep.seriesId || ep.series_id || story.series_id || story.seriesId || ep.id;
                                    setSelectedStory({ ...story, seriesId: newSeriesId });
                                    const updatedEps = await getEpisodes(newSeriesId);
                                    if (updatedEps.length > 0) setEpisodes(updatedEps);
                                  }
                                }
                              }}
                              className={`flex-shrink-0 group relative rounded-xl overflow-hidden transition-all duration-300 shadow-md ${isActive ? 'ring-2 ring-purple-500 shadow-purple-200 shadow-lg scale-[1.03]' : 'ring-1 ring-purple-200 hover:ring-2 hover:ring-purple-400 hover:shadow-lg'}`}
                              style={{ width: 190 }}
                            >
                              <div className="relative aspect-video" style={{ backgroundColor: '#e9d5ff' }}>
                                <img
                                  src={epThumbUrl}
                                  alt={`Episode ${ep.episodeNumber || idx + 1}`}
                                  className="w-full h-full object-cover"
                                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                />
                                {!isActive && (
                                  <div className="absolute inset-0 bg-purple-900/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Play className="h-8 w-8 text-white drop-shadow-lg" fill="white" />
                                  </div>
                                )}
                                {/* EP badge top-right */}
                                <div className="absolute top-1.5 right-1.5 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(109, 40, 217, 0.85)' }}>
                                  EP {ep.episodeNumber || idx + 1}
                                </div>
                                {/* NOW PLAYING badge bottom-left */}
                                {isActive && (
                                  <div className="absolute bottom-1.5 left-1.5 text-white text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: '#7c3aed' }}>
                                    ▶ Playing
                                  </div>
                                )}
                              </div>
                              <div className="p-2.5" style={{ backgroundColor: isActive ? '#e9d5ff' : '#f5f3ff' }}>
                                <p className={`text-[11px] font-semibold leading-tight ${isActive ? 'text-purple-800' : 'text-gray-700'}`} style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                                  {ep.title || `Episode ${ep.episodeNumber || idx + 1}`}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                        {/* Generate Next Episode Card */}
                        <button
                          onClick={() => setShowContinuationModal(true)}
                          className="flex-shrink-0 rounded-xl overflow-hidden border-2 border-dashed border-purple-300 hover:border-purple-500 transition-all duration-300 group"
                          style={{ width: 170, backgroundColor: '#faf5ff' }}
                          disabled={isGeneratingContinuation}
                        >
                          <div className="aspect-video flex flex-col items-center justify-center transition-colors" style={{ color: '#a855f7' }}>
                            <Plus className="h-8 w-8 mb-1 group-hover:scale-110 transition-transform" />
                            <span className="text-xs font-semibold">New Episode</span>
                          </div>
                          <div className="p-2.5" style={{ backgroundColor: '#f3e8ff' }}>
                            <p className="text-xs text-center font-medium" style={{ color: '#7c3aed' }}>Continue Story</p>
                          </div>
                        </button>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              )}
            </motion.div>

            {/* Continuation Modal */}
            <AnimatePresence>
              {showContinuationModal && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
                  onClick={() => !isGeneratingContinuation && setShowContinuationModal(false)}
                >
                  <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.9, opacity: 0 }}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-lg"
                  >
                    <Card className="shadow-2xl border-none overflow-hidden">
                      <CardHeader className="pb-4" style={{ backgroundColor: '#e9d5ff', color: '#6b21a8' }}>
                        <CardTitle className="text-xl flex items-center gap-2">
                          <ChevronRight className="h-5 w-5" />
                          Generate Next Episode
                        </CardTitle>
                        <p className="text-sm mt-1" style={{ color: '#7c3aed' }}>
                          Same characters &amp; world — new adventure!
                        </p>
                      </CardHeader>
                      <CardContent className="p-6 space-y-4">
                        <div>
                          <p className="text-sm text-gray-600 mb-2 font-medium">
                            Current: <span className="text-purple-700">{currentVideo.title}</span>
                          </p>
                          <p className="text-xs text-gray-500 mb-3">
                            The same characters and setting will be used. Just describe what happens next!
                          </p>
                        </div>
                        <Textarea
                          placeholder="e.g. The characters discover a hidden underwater cave and must work together to find the lost treasure..."
                          value={continuationPrompt}
                          onChange={(e) => setContinuationPrompt(e.target.value)}
                          className="min-h-[100px] resize-none border-purple-200 focus:border-purple-500 focus:ring-purple-500 rounded-xl"
                          disabled={isGeneratingContinuation}
                        />
                        <div className="flex gap-3">
                          <Button
                            onClick={() => { setShowContinuationModal(false); setContinuationPrompt(''); }}
                            variant="ghost"
                            className="flex-1 rounded-xl"
                            disabled={isGeneratingContinuation}
                          >
                            Cancel
                          </Button>
                          <Button
                            onClick={handleGenerateContinuation}
                            disabled={!continuationPrompt.trim() || isGeneratingContinuation}
                            className="flex-1 !bg-gradient-to-r !from-purple-600 !to-pink-600 hover:!from-purple-700 hover:!to-pink-700 !text-white rounded-xl border-0 shadow-lg"
                          >
                            {isGeneratingContinuation ? (
                              <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Generating...</>
                            ) : (
                              <><Plus className="h-4 w-4 mr-2" />Generate Episode</>
                            )}
                          </Button>
                        </div>
                        {isGeneratingContinuation && (
                          <div className="text-center">
                            <div className="flex items-center justify-center gap-2 text-purple-600">
                              <div className="flex gap-1">
                                <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '0s' }} />
                                <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                                <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }} />
                              </div>
                              <span className="text-xs">Generating with same characters... This may take 30-60 seconds</span>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Sidebar */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="space-y-6"
            >
              {/* Actions */}
              <Card className="shadow-lg border-none">
                <CardHeader className="pb-4">
                  <CardTitle className="text-xl text-gray-800">Actions</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Button
                    onClick={handleDownload}
                    disabled={isDownloading}
                    variant={undefined}
                    className="w-full !bg-purple-200 hover:!bg-purple-300 !text-purple-800 py-3 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 border-0"
                    style={{ backgroundColor: '#e9d5ff', color: '#6b21a8' }}
                  >
                    <Download className="mr-2 h-5 w-5" />
                    Download Video
                  </Button>

                  <Button
                    onClick={() => onNavigate('generator')}
                    variant={undefined}
                    className="w-full !bg-purple-200 hover:!bg-purple-300 !text-purple-800 py-3 rounded-xl border-0"
                    style={{ backgroundColor: '#e9d5ff', color: '#6b21a8' }}
                  >
                    <RefreshCw className="mr-2 h-5 w-5" />
                    Create Another Story
                  </Button>
                </CardContent>
              </Card>

              {/* Educational Summary */}
              <Card className="shadow-lg border-none !bg-purple-200 border-2 border-purple-300" style={{ backgroundColor: '#e9d5ff' }}>
                <CardHeader className="pb-4">
                  <CardTitle className="text-xl text-gray-800 flex items-center">
                    <span className="mr-2">📚</span>
                    Educational Summary
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div>
                      <h4 className="font-medium text-gray-800 mb-2">Key Moral Lesson:</h4>
                      {isLoadingSummary ? (
                        <div className="animate-pulse h-4 bg-purple-300/50 rounded w-3/4"></div>
                      ) : (
                        <p className="text-gray-600 text-sm leading-relaxed">
                          {moralLesson || currentVideo.moralLesson}
                        </p>
                      )}
                    </div>

                    <div>
                      <h4 className="font-medium text-gray-800 mb-2">Learning Outcomes:</h4>
                      {isLoadingSummary ? (
                        <div className="animate-pulse space-y-2">
                          <div className="h-4 bg-purple-300/50 rounded w-full"></div>
                          <div className="h-4 bg-purple-300/50 rounded w-5/6"></div>
                        </div>
                      ) : (
                        <p className="text-gray-600 text-sm leading-relaxed">
                          {educationalSummary || currentVideo.educationalSummary}
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}