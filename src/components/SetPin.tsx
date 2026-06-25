import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';
import { Lock, ArrowRight, ChevronLeft, X, Check, RefreshCcw, Loader2 } from 'lucide-react';

export function SetPin() {
    const [step, setStep] = useState<1 | 2>(1);
    const [pin, setPin] = useState('');
    const [confirmPin, setConfirmPin] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { user } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        if (step === 1 && pin.length === 4) {
            const timer = setTimeout(() => setStep(2), 300);
            return () => clearTimeout(timer);
        }
        if (step === 2 && confirmPin.length === 4) {
            // Auto-submit could go here, but manual is safer for confirmation
        }
    }, [pin, confirmPin, step]);

    const handleNumClick = (num: number) => {
        if (step === 1) {
            if (pin.length < 4) setPin(prev => prev + num);
        } else {
            if (confirmPin.length < 4) setConfirmPin(prev => prev + num);
        }
    };

    const handleDelete = () => {
        if (step === 1) {
            setPin(prev => prev.slice(0, -1));
        } else {
            setConfirmPin(prev => prev.slice(0, -1));
        }
    };

    const handleClear = () => {
        if (step === 1) setPin('');
        else setConfirmPin('');
    };

    const handleReset = () => {
        setStep(1);
        setPin('');
        setConfirmPin('');
    };

    const handleSubmit = async () => {
        if (pin !== confirmPin) {
            toast.error('PINs do not match. Please try again.');
            handleReset();
            return;
        }

        setIsLoading(true);
        try {
            const response = await fetch('/api/auth/set-pin', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: user?.email, pin }),
            });
            const data = await response.json();
            if (data.success) {
                toast.success('PIN set successfully');
                navigate('/profiles/select');
            } else {
                toast.error(data.message || 'Failed to set PIN');
            }
        } catch (error) {
            console.error('Error setting PIN:', error);
            toast.error('An error occurred.');
        } finally {
            setIsLoading(false);
        }
    };

    const activePin = step === 1 ? pin : confirmPin;

    return (
        <div className="min-h-screen bg-gradient-to-br from-cyan-50 via-orange-50 to-pink-50 flex items-center justify-center p-4">
            <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-xl w-full max-w-md p-8 border border-white/50">
                <div className="text-center mb-8">
                    <div className="w-16 h-16 bg-cyan-100 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Lock className="w-8 h-8 text-cyan-600" />
                    </div>
                    <h1 className="text-2xl font-bold text-gray-800 mb-2">
                        {step === 1 ? 'Set Parent PIN' : 'Confirm PIN'}
                    </h1>
                    <p className="text-gray-600">
                        {step === 1
                            ? 'Create a secure 4-digit PIN for your parent profile.'
                            : 'Please re-enter your PIN to confirm.'}
                    </p>
                </div>

                {/* PIN Display */}
                <div className="flex justify-center gap-4 mb-8">
                    {[0, 1, 2, 3].map((i) => (
                        <div
                            key={i}
                            className={`w-4 h-4 rounded-full transition-all duration-300 ${i < activePin.length
                                    ? 'bg-cyan-500 scale-125'
                                    : 'bg-gray-200'
                                }`}
                        />
                    ))}
                </div>

                {/* Number Pad */}
                <div className="grid grid-cols-3 gap-4 max-w-[280px] mx-auto mb-8">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                        <button
                            key={num}
                            onClick={() => handleNumClick(num)}
                            className="w-16 h-16 rounded-full bg-white border border-gray-100 shadow-sm text-2xl font-semibold text-gray-700 hover:bg-cyan-50 hover:border-cyan-200 hover:text-cyan-600 transition-all active:scale-95 flex items-center justify-center"
                        >
                            {num}
                        </button>
                    ))}
                    <button
                        onClick={handleClear}
                        className="w-16 h-16 rounded-full bg-gray-50 text-gray-500 hover:bg-red-50 hover:text-red-500 transition-all active:scale-95 flex items-center justify-center"
                    >
                        <X className="w-6 h-6" />
                    </button>
                    <button
                        onClick={() => handleNumClick(0)}
                        className="w-16 h-16 rounded-full bg-white border border-gray-100 shadow-sm text-2xl font-semibold text-gray-700 hover:bg-cyan-50 hover:border-cyan-200 hover:text-cyan-600 transition-all active:scale-95 flex items-center justify-center"
                    >
                        0
                    </button>
                    <button
                        onClick={handleDelete}
                        className="w-16 h-16 rounded-full bg-gray-50 text-gray-500 hover:bg-orange-50 hover:text-orange-500 transition-all active:scale-95 flex items-center justify-center"
                    >
                        <ChevronLeft className="w-6 h-6" />
                    </button>
                </div>

                {step === 2 && (
                    <div className="flex gap-3">
                        <button
                            onClick={handleReset}
                            className="flex-1 py-3 rounded-xl border border-gray-200 text-gray-600 font-semibold hover:bg-gray-50 transition-colors flex items-center justify-center gap-2"
                        >
                            <RefreshCcw className="w-4 h-4" /> Reset
                        </button>
                        <button
                            onClick={handleSubmit}
                            disabled={isLoading || confirmPin.length !== 4}
                            className="flex-[2] bg-gradient-to-r from-cyan-500 to-blue-500 text-white py-3 rounded-xl font-semibold hover:from-cyan-600 hover:to-blue-600 transition-all transform hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isLoading ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                                <>
                                    Confirm & Save <Check className="w-5 h-5" />
                                </>
                            )}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
