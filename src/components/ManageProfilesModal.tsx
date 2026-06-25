import React from 'react';
import { X } from 'lucide-react';
import { Button } from './ui/button';
import { ChildManagementPanel } from './ChildManagementPanel';

interface ManageProfilesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ManageProfilesModal({ isOpen, onClose }: ManageProfilesModalProps) {
  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-center justify-center"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      
      {/* Modal Content */}
      <div 
        className="relative bg-white rounded-lg shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col z-[101] m-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b">
          <h2 className="text-2xl font-bold text-gray-800">Manage Child Profiles</h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-8 w-8"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>
        
        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <ChildManagementPanel />
        </div>
      </div>
    </div>
  );
}

