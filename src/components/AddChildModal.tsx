import React, { useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog';
import { useDatabase } from '../contexts/DatabaseContext';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';

interface AddChildModalProps {
    isOpen: boolean;
    onClose: () => void;
    onChildAdded: () => void;
}

export function AddChildModal({ isOpen, onClose, onChildAdded }: AddChildModalProps) {
    const [name, setName] = useState('');
    const [age, setAge] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { createChildProfile } = useDatabase();
    const { user } = useAuth();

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
                onChildAdded();
                onClose();
                setName('');
                setAge('');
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
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Add New Child Profile</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="name">Child's Name</Label>
                        <Input
                            id="name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Enter name"
                            required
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
                        />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={isLoading}>
                            {isLoading ? 'Creating...' : 'Create Profile'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
