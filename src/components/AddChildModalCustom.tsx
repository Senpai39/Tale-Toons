import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { useDatabase } from '../contexts/DatabaseContext';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';

interface AddChildModalCustomProps {
    isOpen: boolean;
    onClose: () => void;
    onChildAdded: () => void;
}

export function AddChildModalCustom({ isOpen, onClose, onChildAdded }: AddChildModalCustomProps) {
    const [name, setName] = useState('');
    const [age, setAge] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { createChildProfile } = useDatabase();
    const { user } = useAuth();

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) {
            toast.error('User not found. Please log in again.');
            return;
        }

        if (!name.trim()) {
            toast.error('Please enter a name for the child.');
            return;
        }

        const ageNum = parseInt(age);
        if (isNaN(ageNum) || ageNum < 1 || ageNum > 18) {
            toast.error('Please enter a valid age between 1 and 18.');
            return;
        }

        setIsLoading(true);
        try {
            console.log('Creating child profile:', { userId: user.id, name, age: ageNum });
            const result = await createChildProfile(user.id, name.trim(), ageNum, '👶');
            if (result) {
                toast.success('Child profile created successfully!');
                // Reset form
                setName('');
                setAge('');
                // Refresh the list
                onChildAdded();
                // Close modal
                onClose();
            } else {
                toast.error('Failed to create child profile. Please try again.');
            }
        } catch (error) {
            console.error('Error creating child profile:', error);
            toast.error('An error occurred while creating the profile. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div 
            className="fixed inset-0 z-[100] flex items-center justify-center"
            onClick={onClose}
        >
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
            
            {/* Modal Content */}
            <div 
                className="relative bg-white rounded-lg shadow-2xl w-full max-w-md overflow-hidden z-[101] m-4"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b">
                    <h2 className="text-2xl font-bold text-gray-800">Add New Child Profile</h2>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={onClose}
                        className="h-8 w-8"
                        disabled={isLoading}
                    >
                        <X className="h-5 w-5" />
                    </Button>
                </div>
                
                {/* Form Content */}
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="name">Child's Name</Label>
                        <Input
                            id="name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Enter name"
                            required
                            disabled={isLoading}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="age">Age</Label>
                        <Input
                            id="age"
                            type="number"
                            value={age}
                            onChange={(e) => setAge(e.target.value)}
                            placeholder="Enter age"
                            required
                            min="1"
                            max="18"
                            disabled={isLoading}
                        />
                    </div>
                    <div className="flex justify-end space-x-3 pt-4">
                        <Button 
                            type="button" 
                            variant="outline" 
                            onClick={onClose} 
                            disabled={isLoading}
                        >
                            Cancel
                        </Button>
                        <Button 
                            type="submit" 
                            disabled={isLoading}
                            className="bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700"
                        >
                            {isLoading ? 'Creating...' : 'Create Profile'}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
}

