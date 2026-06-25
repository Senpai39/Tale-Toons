import React, { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog';
import { useDatabase } from '../contexts/DatabaseContext';
import { toast } from 'sonner';

interface EditChildModalProps {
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

export function EditChildModal({ isOpen, onClose, onChildUpdated, child }: EditChildModalProps) {
    const [name, setName] = useState('');
    const [age, setAge] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { updateChildProfile } = useDatabase();

    useEffect(() => {
        if (child) {
            setName(child.name);
            setAge(child.age.toString());
        }
    }, [child]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!child) return;

        setIsLoading(true);
        try {
            const success = await updateChildProfile(child.id, name, parseInt(age), child.avatar || '👶');
            if (success) {
                toast.success('Child profile updated successfully!');
                onChildUpdated();
                onClose();
            } else {
                toast.error('Failed to update child profile.');
            }
        } catch (error) {
            toast.error('An error occurred.');
        } finally {
            setIsLoading(false);
        }
    };

    if (!child) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Edit Child Profile</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="edit-name">Child's Name</Label>
                        <Input
                            id="edit-name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Enter name"
                            required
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
                        />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={isLoading}>
                            {isLoading ? 'Updating...' : 'Update Profile'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

