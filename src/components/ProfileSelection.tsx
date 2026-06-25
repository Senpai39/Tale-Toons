import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Smile } from 'lucide-react';
import { toast } from 'sonner';

interface Profile {
    id: string;
    name: string;
    type: 'parent' | 'child';
    age?: number;
}

export function ProfileSelection() {
    const [profiles, setProfiles] = useState<{ parent: Profile | null; children: Profile[] }>({
        parent: null,
        children: [],
    });
    const [isLoading, setIsLoading] = useState(true);

    const { user } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        fetchProfiles();
    }, [user]);

    const fetchProfiles = async () => {
        if (!user?.email) return;

        try {
            const response = await fetch(`/api/profiles?email=${user.email}`);
            const data = await response.json();

            if (data.success) {
                setProfiles(data.profiles);
            }
        } catch (error) {
            console.error('Error fetching profiles:', error);
            toast.error('Failed to load profiles');
        } finally {
            setIsLoading(false);
        }
    };

    const handleChildClick = (childId: string) => {
        localStorage.setItem('taletones_active_child', childId);
        // Clear PIN verification when switching to child profile
        sessionStorage.removeItem('taletones_dashboard_pin_verified');
        navigate('/');
    };

    if (isLoading) {
        return (
            <div className="min-h-screen bg-purple-100 flex items-center justify-center">
                <div className="w-12 h-12 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-purple-100 flex flex-col items-center justify-center p-8">
            <h1 className="text-4xl md:text-5xl font-bold mb-12 tracking-tight text-purple-700">
                Who's watching?
            </h1>

            <div className="flex flex-wrap justify-center gap-8 max-w-5xl">
                {/* Child Profiles Only */}
                {profiles.children.length > 0 ? (
                    profiles.children.map((child) => (
                        <div
                            key={child.id}
                            className="group flex flex-col items-center gap-4 cursor-pointer"
                            onClick={() => handleChildClick(child.id)}
                        >
                            <div 
                                className="rounded-xl !bg-purple-200 flex items-center justify-center shadow-lg transform transition-all duration-300 group-hover:scale-110 group-hover:shadow-xl group-hover:ring-4 group-hover:ring-purple-300 flex-shrink-0"
                                style={{ 
                                    width: '128px', 
                                    height: '128px',
                                    aspectRatio: '1 / 1',
                                    backgroundColor: '#e9d5ff'
                                }}
                            >
                                <Smile className="w-16 h-16 text-purple-700" />
                            </div>
                            <span className="text-gray-700 text-xl font-semibold group-hover:text-purple-700 transition-colors">
                                {child.name}
                            </span>
                        </div>
                    ))
                ) : (
                    <div className="text-center text-gray-600 bg-white/60 backdrop-blur-sm rounded-2xl p-8 shadow-lg border border-gray-200">
                        <Smile className="w-16 h-16 mx-auto mb-4 text-gray-400" />
                        <p className="text-lg font-semibold mb-2">No child profiles found.</p>
                        <p className="text-sm">Add a child profile from the Parent Dashboard.</p>
                    </div>
                )}
            </div>

        </div>
    );
}
