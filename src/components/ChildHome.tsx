import { useNavigate } from 'react-router-dom';
import { Sparkles, BookOpen, Star, Play, Music, Palette } from 'lucide-react';
import { Header } from './Header';
import { Footer } from './Footer';

export function ChildHome() {
    const navigate = useNavigate();

    const handleNavigate = (page: string) => {
        navigate(`/${page}`);
    };

    return (
        <div className="min-h-screen flex flex-col bg-gradient-to-br from-cyan-50 via-orange-50 to-pink-50">
            <Header currentPage="child-home" onNavigate={handleNavigate} />

            <main className="flex-1 container mx-auto px-4 py-8">
                <div className="flex justify-end mb-6">
                    <button
                        onClick={() => navigate('/profiles/select')}
                        className="px-4 py-2 rounded-full border border-cyan-200 text-cyan-700 bg-white/80 hover:bg-white shadow-sm transition-colors"
                    >
                        Switch Profile
                    </button>
                </div>
                <div className="text-center mb-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
                    <h1 className="text-4xl md:text-6xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-500 to-pink-500 mb-4">
                        Welcome to Tale Toons!
                    </h1>
                    <p className="text-xl text-gray-600">Where magic stories come to life!</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
                    {/* Create Story Card */}
                    <div
                        onClick={() => navigate('/create-story')}
                        className="group relative bg-white rounded-3xl shadow-xl overflow-hidden cursor-pointer transform transition-all duration-300 hover:scale-105 hover:shadow-2xl"
                    >
                        <div className="absolute inset-0 bg-gradient-to-br from-cyan-400 to-blue-500 opacity-0 group-hover:opacity-10 transition-opacity" />
                        <div className="p-8 flex flex-col items-center text-center">
                            <div className="w-20 h-20 bg-cyan-100 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
                                <Sparkles className="w-10 h-10 text-cyan-600" />
                            </div>
                            <h3 className="text-2xl font-bold text-gray-800 mb-2">Create Magic</h3>
                            <p className="text-gray-600">Make your own amazing stories with magic!</p>
                        </div>
                    </div>

                    {/* My Stories Card */}
                    <div className="group relative bg-white rounded-3xl shadow-xl overflow-hidden cursor-pointer transform transition-all duration-300 hover:scale-105 hover:shadow-2xl">
                        <div className="absolute inset-0 bg-gradient-to-br from-pink-400 to-orange-500 opacity-0 group-hover:opacity-10 transition-opacity" />
                        <div className="p-8 flex flex-col items-center text-center">
                            <div className="w-20 h-20 bg-pink-100 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
                                <BookOpen className="w-10 h-10 text-pink-600" />
                            </div>
                            <h3 className="text-2xl font-bold text-gray-800 mb-2">My Stories</h3>
                            <p className="text-gray-600">Read and watch your favorite adventures!</p>
                        </div>
                    </div>

                    {/* Explore Card */}
                    <div className="group relative bg-white rounded-3xl shadow-xl overflow-hidden cursor-pointer transform transition-all duration-300 hover:scale-105 hover:shadow-2xl">
                        <div className="absolute inset-0 bg-gradient-to-br from-purple-400 to-indigo-500 opacity-0 group-hover:opacity-10 transition-opacity" />
                        <div className="p-8 flex flex-col items-center text-center">
                            <div className="w-20 h-20 bg-purple-100 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
                                <Star className="w-10 h-10 text-purple-600" />
                            </div>
                            <h3 className="text-2xl font-bold text-gray-800 mb-2">Explore</h3>
                            <p className="text-gray-600">Discover new stories from other kids!</p>
                        </div>
                    </div>
                </div>

                {/* Recent Activity / Fun Section */}
                <div className="mt-16">
                    <h2 className="text-3xl font-bold text-gray-800 mb-8 text-center">Fun Activities</h2>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {['Draw', 'Sing', 'Watch', 'Play'].map((activity, index) => (
                            <div key={index} className="bg-white/60 backdrop-blur-sm p-6 rounded-2xl text-center hover:bg-white transition-colors cursor-pointer">
                                <div className="w-12 h-12 mx-auto mb-3 bg-orange-100 rounded-full flex items-center justify-center">
                                    {index === 0 && <Palette className="w-6 h-6 text-orange-500" />}
                                    {index === 1 && <Music className="w-6 h-6 text-orange-500" />}
                                    {index === 2 && <Play className="w-6 h-6 text-orange-500" />}
                                    {index === 3 && <Star className="w-6 h-6 text-orange-500" />}
                                </div>
                                <span className="font-semibold text-gray-700">{activity}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </main>

            <Footer onNavigate={handleNavigate} />
        </div>
    );
}
