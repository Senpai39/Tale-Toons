import React from 'react';
import { Heart } from 'lucide-react';
import logo from '../assets/logo-02.png';
import { ImageWithFallback } from './figma/ImageWithFallback';

interface FooterProps {
  onNavigate: (page: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="!bg-purple-900 text-white py-12" style={{ backgroundColor: '#581c87' }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center text-center">
          {/* Logo */}
          <div className="mb-6">
            <ImageWithFallback
              src={logo}
              alt="Tale Toons Logo"
              className="w-auto mx-auto"
              style={{ height: '160px', maxWidth: '100%' }}
            />
          </div>
          
          {/* Description */}
          <p className="text-gray-300 mb-6 max-w-2xl leading-relaxed text-lg">
            Creating magical, educational stories that inspire children's imagination and teach valuable life lessons through AI-powered animated videos.
          </p>
          
          {/* Made with love */}
          <div className="flex items-center justify-center space-x-2 text-purple-300 mb-8">
            <Heart className="h-5 w-5" />
            <span className="text-base">Made with love for children everywhere</span>
          </div>
        </div>

        {/* Copyright */}
        <div className="border-t border-gray-700 mt-8 pt-8">
          <div className="text-gray-400 text-sm text-center">
            © {currentYear} Tale Toons. All rights reserved. Designed for children's safety and education.
          </div>
        </div>
      </div>
    </footer>
  );
}