import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { useDatabase } from '../contexts/DatabaseContext';
import { toast } from 'sonner';

interface EditChildModalCustomProps {
    isOpen: boolean;
    onClose: () => void;
    onChildUpdated: () => void;
    child: {
        id: string;
        name: string;
        age: number;
        avatar?: string;
    } | null;
}

export function EditChildModalCustom({ isOpen, onClose, onChildUpdated, child }: EditChildModalCustomProps) {
    const [name, setName] = useState('');
    const [age, setAge] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { updateChildProfile } = useDatabase();

    useEffect(() => {
        if (child && isOpen) {
            setName(child.name);
            setAge(child.age.toString());
        }
    }, [child, isOpen]);

    if (!isOpen || !child) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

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
            console.log('Updating child profile:', { childId: child.id, name, age: ageNum });
            const success = await updateChildProfile(child.id, name.trim(), ageNum, child.avatar || '👶');
            if (success) {
                toast.success('Child profile updated successfully!');
                // Refresh the list
                onChildUpdated();
                // Close modal
                onClose();
            } else {
                toast.error('Failed to update child profile. Please try again.');
            }
        } catch (error) {
            console.error('Error updating child profile:', error);
            toast.error('An error occurred while updating the profile.');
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
                    <h2 className="text-2xl font-bold text-gray-800">Edit Child Profile</h2>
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
                        <Label htmlFor="edit-name">Child's Name</Label>
                        <Input
                            id="edit-name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Enter name"
                            required
                            disabled={isLoading}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="edit-age">Age</Label>
                        <Input
                            id="edit-age"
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
                            {isLoading ? 'Updating...' : 'Update Profile'}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
}

