import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { Button } from './ui/button';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';
import { Checkbox } from './ui/checkbox';
import { useDatabase } from '../contexts/DatabaseContext';
import { toast } from 'sonner';

interface FilterSettingsModalCustomProps {
    isOpen: boolean;
    onClose: () => void;
    childId: string;
    childName: string;
}

export function FilterSettingsModalCustom({ isOpen, onClose, childId, childName }: FilterSettingsModalCustomProps) {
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
            console.log('Loading filters for childId:', childId);
            const filters = await getFilters(childId);
            if (filters) {
                setBlockedWords(filters.blocked_words || '');
                setBlockedCategories(filters.blocked_categories ? filters.blocked_categories.split(',') : []);
            } else {
                setBlockedWords('');
                setBlockedCategories([]);
            }
        } catch (error) {
            console.error('Error loading filters:', error);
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
            console.log('Saving filters for childId:', childId, { blockedWords, blockedCategories });
            const success = await updateFilters(childId, blockedWords, blockedCategories.join(','));
            if (success) {
                toast.success('Filters updated successfully!');
                onClose();
            } else {
                toast.error('Failed to update filters. Please try again.');
            }
        } catch (error) {
            console.error('Error updating filters:', error);
            toast.error('An error occurred while updating filters.');
        } finally {
            setIsLoading(false);
        }
    };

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
                className="relative bg-white rounded-lg shadow-2xl w-full max-w-lg overflow-hidden z-[101] m-4 max-h-[90vh] flex flex-col"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b">
                    <div>
                        <h2 className="text-2xl font-bold text-gray-800">Safety Filters for {childName}</h2>
                        <p className="text-sm text-gray-600 mt-1">
                            Manage content restrictions and blocked words for this profile.
                        </p>
                    </div>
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
                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
                    <div className="space-y-2">
                        <Label htmlFor="blockedWords">Blocked Words (Comma separated)</Label>
                        <Textarea
                            id="blockedWords"
                            value={blockedWords}
                            onChange={(e) => setBlockedWords(e.target.value)}
                            placeholder="e.g. gun, fight, scary"
                            className="h-24"
                            disabled={isLoading}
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
                                        disabled={isLoading}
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

                    <div className="flex justify-end space-x-3 pt-4 border-t">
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
                            {isLoading ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
}

