import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from './ui/button';
import { ImageWithFallback } from './figma/ImageWithFallback';
import logo from '../assets/logo.png';

export function LandingPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex items-center justify-center">
      {/* Background gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-cyan-50 via-blue-50 to-pink-50"></div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
        {/* Logo */}
        <div className="flex justify-center mb-8">
          <div className="relative">
            <ImageWithFallback
              src={logo}
              alt="Tale Toons Logo"
              className="h-32 w-auto"
            />
          </div>
        </div>

        {/* Main Title */}
        <h1 className="text-5xl md:text-6xl lg:text-7xl mb-6 bg-gradient-to-r from-cyan-500 via-blue-500 to-pink-500 bg-clip-text text-transparent font-bold">
          Turn Tales into Toons
        </h1>

        {/* Subtitle */}
        <p className="text-xl md:text-2xl text-gray-600 mb-8 max-w-3xl mx-auto">
          Magical Stories for Every Child!
        </p>

        {/* Description */}
        <p className="text-lg text-gray-500 mb-12 max-w-2xl mx-auto">
          Create personalized animated story videos with AI-powered narration that brings your child's imagination to life
        </p>

        {/* CTA Button */}
        <Button
          onClick={() => navigate('/signup')}
          variant={undefined}
          className="!bg-purple-100 hover:!bg-purple-200 !text-purple-700 px-8 py-4 text-lg rounded-full shadow-md hover:shadow-lg transition-all duration-300 border-0"
          style={{ backgroundColor: '#f3e8ff', color: '#6b21a8' }}
        >
          Get Started
        </Button>
      </div>
    </div>
  );
}

