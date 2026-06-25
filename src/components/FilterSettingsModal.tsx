import React, { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';
import { Checkbox } from './ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from './ui/dialog';
import { useDatabase } from '../contexts/DatabaseContext';
import { toast } from 'sonner';

interface FilterSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    childId: string;
    childName: string;
}

export function FilterSettingsModal({ isOpen, onClose, childId, childName }: FilterSettingsModalProps) {
    const [blockedWords, setBlockedWords] = useState('');
    const [blockedCategories, setBlockedCategories] = useState<string[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const { getFilters, updateFilters } = useDatabase();

    const categories = [
        { id: 'violence', label: 'Violence' },
        { id: 'scary', label: 'Scary Content' },
        { id: 'adult', label: 'Adult Themes' },
        { id: 'politics', label: 'Politics' },
    ];

    useEffect(() => {
        if (isOpen && childId) {
            loadFilters();
        }
    }, [isOpen, childId]);

    const loadFilters = async () => {
        setIsLoading(true);
        try {
            const filters = await getFilters(childId);
            if (filters) {
                setBlockedWords(filters.blocked_words || '');
                setBlockedCategories(filters.blocked_categories ? filters.blocked_categories.split(',') : []);
            } else {
                setBlockedWords('');
                setBlockedCategories([]);
            }
        } catch (error) {
            toast.error('Failed to load filters');
        } finally {
            setIsLoading(false);
        }
    };

    const handleCategoryChange = (categoryId: string, checked: boolean) => {
        if (checked) {
            setBlockedCategories([...blockedCategories, categoryId]);
        } else {
            setBlockedCategories(blockedCategories.filter(id => id !== categoryId));
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        try {
            const success = await updateFilters(childId, blockedWords, blockedCategories.join(','));
            if (success) {
                toast.success('Filters updated successfully!');
                onClose();
            } else {
                toast.error('Failed to update filters.');
            }
        } catch (error) {
            toast.error('An error occurred.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle>Safety Filters for {childName}</DialogTitle>
                    <DialogDescription>
                        Manage content restrictions and blocked words for this profile.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="space-y-2">
                        <Label htmlFor="blockedWords">Blocked Words (Comma separated)</Label>
                        <Textarea
                            id="blockedWords"
                            value={blockedWords}
                            onChange={(e) => setBlockedWords(e.target.value)}
                            placeholder="e.g. gun, fight, scary"
                            className="h-24"
                        />
                        <p className="text-xs text-gray-500">
                            Stories containing these words will be blocked or flagged.
                        </p>
                    </div>

                    <div className="space-y-3">
                        <Label>Blocked Categories</Label>
                        <div className="grid grid-cols-2 gap-4">
                            {categories.map((category) => (
                                <div key={category.id} className="flex items-center space-x-2">
                                    <Checkbox
                                        id={category.id}
                                        checked={blockedCategories.includes(category.id)}
                                        onCheckedChange={(checked: boolean) => handleCategoryChange(category.id, checked)}
                                    />
                                    <label
                                        htmlFor={category.id}
                                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                    >
                                        {category.label}
                                    </label>
                                </div>
                            ))}
                        </div>
                    </div>

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={isLoading}>
                            {isLoading ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
