import React from 'react';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Sparkles, BookOpen, Video, Download, Shield, Heart, Users, Star, Wand2, PlayCircle } from 'lucide-react';
import { ImageWithFallback } from './figma/ImageWithFallback';
import logo from '../assets/logo.png';

interface HomePageProps {
  onNavigate: (page: string) => void;
}

export function HomePage({ onNavigate }: HomePageProps) {
  // Check if a child profile is active
  const activeChildId = localStorage.getItem('taletones_active_child');
  const isChildProfile = !!activeChildId;
  const howItWorksSteps = [
    {
      number: 1,
      title: "Write",
      description: "Tell us about your story idea",
      icon: BookOpen,
      color: "from-blue-400 to-blue-600"
    },
    {
      number: 2,
      title: "Generate",
      description: "AI creates your magical tale",
      icon: Wand2,
      color: "from-cyan-400 to-cyan-600"
    },
    {
      number: 3,
      title: "Watch & Download",
      description: "Enjoy your animated story video",
      icon: PlayCircle,
      color: "from-pink-400 to-pink-600"
    }
  ];

  const whyTaleTones = [
    {
      title: "Safe & Secure",
      description: "Child-friendly content with parental controls",
      icon: Shield,
      color: "bg-green-50 border-green-200"
    },
    {
      title: "Educational",
      description: "Stories that teach values and life lessons",
      icon: Star,
      color: "bg-yellow-50 border-yellow-200"
    },
    {
      title: "Personalized",
      description: "Unique stories tailored to your child's interests",
      icon: Heart,
      color: "bg-pink-50 border-pink-200"
    }
  ];

  return (
    <div className="w-full">
      {/* Hero Section */}
      <section className="relative py-20 px-4 sm:px-6 lg:px-8 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-cyan-50 via-blue-50 to-pink-50"></div>

        <div className="max-w-7xl mx-auto relative z-10">
          <div className="text-center">
            {/* Logo and Title */}
            <div className="flex justify-center mb-8">
              <div className="relative">
                <ImageWithFallback
                  src={logo}
                  alt="Tale Toons Logo"
                  className="h-32 w-auto"
                />
              </div>
            </div>

            <h1 className="text-5xl md:text-6xl lg:text-7xl mb-6 bg-gradient-to-r from-cyan-500 via-blue-500 to-pink-500 bg-clip-text text-transparent">
              Turn Tales into Toons
            </h1>

            <p className="text-xl md:text-2xl text-gray-600 mb-8 max-w-3xl mx-auto">
              Magical Stories for Every Child!
            </p>

            <p className="text-lg text-gray-500 mb-12 max-w-2xl mx-auto">
              Create personalized animated story videos with AI-powered narration that brings your child's imagination to life
            </p>

            {/* CTA Button */}
            <Button
              onClick={() => onNavigate('create-story')}
              variant={undefined}
              className="!bg-purple-900 !text-white px-8 py-4 text-lg rounded-full shadow-md hover:shadow-lg transition-all duration-300 border-0"
              style={{ backgroundColor: '#581c87', color: '#ffffff' }}
            >
              Generate a Story
            </Button>
          </div>
        </div>
      </section>

      {/* Show only landing page for child profiles, show full page for parent */}
      {!isChildProfile && (
        <>
      {/* How It Works */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl mb-4 bg-gradient-to-r from-cyan-600 to-blue-600 bg-clip-text text-transparent">
              How It Works
            </h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              Creating magical stories is as easy as 1, 2, 3!
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {howItWorksSteps.map((step, index) => {
              const IconComponent = step.icon;
              return (
                <Card key={index} className="relative overflow-hidden border-none shadow-xl hover:shadow-2xl transition-all duration-300 hover:scale-105">
                  <CardContent className="p-8 text-center">
                    <div className={`w-16 h-16 mx-auto mb-6 rounded-full bg-gradient-to-r ${step.color} flex items-center justify-center shadow-lg`}>
                      <IconComponent className="h-8 w-8 text-white" />
                    </div>
                    <div className="text-3xl mb-4 bg-gradient-to-r from-gray-600 to-gray-800 bg-clip-text text-transparent">
                      {step.number}
                    </div>
                    <h3 className="text-2xl mb-4 text-gray-800">{step.title}</h3>
                    <p className="text-gray-600 text-lg">{step.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Why Tale Toons */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-br from-blue-50 to-purple-50">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl mb-4 bg-gradient-to-r from-cyan-600 to-pink-600 bg-clip-text text-transparent">
              Why Tale Toons?
            </h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              More than just stories - we create meaningful experiences
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {whyTaleTones.map((feature, index) => {
              const IconComponent = feature.icon;
              return (
                <Card key={index} className={`${feature.color} border-2 hover:shadow-xl transition-all duration-300 hover:scale-105`}>
                  <CardContent className="p-8 text-center">
                    <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-white shadow-lg flex items-center justify-center">
                      <IconComponent className="h-8 w-8 text-gray-700" />
                    </div>
                    <h3 className="text-2xl mb-4 text-gray-800">{feature.title}</h3>
                    <p className="text-gray-600 text-lg">{feature.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Parent Dashboard Preview */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <h2 className="text-4xl md:text-5xl mb-6 bg-gradient-to-r from-blue-600 to-green-600 bg-clip-text text-transparent">
                Parent Dashboard
              </h2>
              <p className="text-xl text-gray-600 mb-8">
                Keep track of your child's learning journey with detailed insights and parental controls
              </p>
              <ul className="space-y-4 mb-8">
                <li className="flex items-center space-x-3">
                  <Users className="h-6 w-6 text-blue-500" />
                  <span className="text-lg text-gray-700">Monitor story preferences and learning progress</span>
                </li>
                <li className="flex items-center space-x-3">
                  <Shield className="h-6 w-6 text-green-500" />
                  <span className="text-lg text-gray-700">Content approval and safety controls</span>
                </li>
                <li className="flex items-center space-x-3">
                  <Star className="h-6 w-6 text-yellow-500" />
                  <span className="text-lg text-gray-700">Educational insights and moral themes</span>
                </li>
              </ul>
              <Button
                onClick={() => onNavigate('dashboard')}
                variant={undefined}
                className="!bg-purple-100 hover:!bg-purple-200 !text-purple-700 px-6 py-3 text-lg rounded-full border-0"
                style={{ backgroundColor: '#f3e8ff', color: '#6b21a8' }}
              >
                View Dashboard
              </Button>
            </div>
            <div className="relative">
              <Card className="shadow-2xl border-none overflow-hidden">
                <CardContent className="p-8">
                  <div className="space-y-6">
                    <div className="flex items-center space-x-4">
                      <div className="w-12 h-12 rounded-full bg-gradient-to-r from-pink-400 to-purple-500"></div>
                      <div>
                        <h4 className="text-lg">Emma's Progress</h4>
                        <p className="text-gray-500">Age 6 • 15 stories watched</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-blue-50 p-4 rounded-lg">
                        <div className="text-2xl text-blue-600">85%</div>
                        <div className="text-sm text-gray-600">Moral Stories</div>
                      </div>
                      <div className="bg-green-50 p-4 rounded-lg">
                        <div className="text-2xl text-green-600">12</div>
                        <div className="text-sm text-gray-600">Hours Watched</div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Download CTA */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-r from-cyan-500 to-pink-500">
        <div className="max-w-4xl mx-auto text-center">
          <Download className="h-16 w-16 text-white mx-auto mb-6 bounce-gentle" />
          <h2 className="text-4xl md:text-5xl text-white mb-6">
            Download Your Stories in MP4
          </h2>
          <p className="text-xl text-purple-100 mb-8">
            Keep your magical stories forever! Download high-quality video files to watch anytime, anywhere.
          </p>
          <Button
            onClick={() => onNavigate('create-story')}
            variant={undefined}
            className="!bg-purple-100 hover:!bg-purple-200 !text-purple-700 px-8 py-4 text-lg rounded-full shadow-lg hover:shadow-xl transition-all duration-300 border-0"
            style={{ backgroundColor: '#f3e8ff', color: '#6b21a8' }}
          >
            <Video className="mr-2 h-5 w-5" />
            Start Creating
          </Button>
        </div>
      </section>
        </>
      )}
    </div>
  );
}