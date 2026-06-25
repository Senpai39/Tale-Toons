import { useState, useEffect, useCallback, useRef } from 'react';
import { X, Lock, ChevronLeft, Loader2, Mail, KeyRound } from 'lucide-react';
import { toast } from 'sonner';

type ModalMode = 'verify_pin' | 'enter_otp' | 'set_new_pin';

interface PinModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    email: string;
}

export function PinModal({ isOpen, onClose, onSuccess, email }: PinModalProps) {
    const [mode, setMode] = useState<ModalMode>('verify_pin');
    const [pin, setPin] = useState('');
    const [otp, setOtp] = useState('');
    const [newPin, setNewPin] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const hasSubmittedRef = useRef(false);

    useEffect(() => {
        if (!isOpen) {
            setMode('verify_pin');
            setPin('');
            setOtp('');
            setNewPin('');
            hasSubmittedRef.current = false;
        }
    }, [isOpen]);

    const handleNumClick = (num: number) => {
        if (mode === 'verify_pin' && pin.length < 4) setPin(prev => prev + num);
        else if (mode === 'enter_otp' && otp.length < 6) setOtp(prev => prev + num);
        else if (mode === 'set_new_pin' && newPin.length < 4) setNewPin(prev => prev + num);
    };

    const handleDelete = () => {
        if (mode === 'verify_pin') setPin(prev => prev.slice(0, -1));
        else if (mode === 'enter_otp') setOtp(prev => prev.slice(0, -1));
        else if (mode === 'set_new_pin') setNewPin(prev => prev.slice(0, -1));
    };

    const handleClear = () => {
        if (mode === 'verify_pin') setPin('');
        else if (mode === 'enter_otp') setOtp('');
        else if (mode === 'set_new_pin') setNewPin('');
    };

    const handleForgotPin = async () => {
        if (isLoading) return;
        setIsLoading(true);
        try {
            const response = await fetch('/api/auth/send-otp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            });
            const data = await response.json();
            if (data.success) {
                toast.success('OTP sent to your email');
                setMode('enter_otp');
                setOtp('');
            } else {
                toast.error(data.message || 'Failed to send OTP');
            }
        } catch (error) {
            console.error('Error sending OTP:', error);
            toast.error('An error occurred. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleSubmit = useCallback(async () => {
        if (pin.length !== 4) return;
        if (hasSubmittedRef.current || isLoading) return;
        hasSubmittedRef.current = true;
        setIsLoading(true);

        try {
            const response = await fetch('/api/auth/verify-pin', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, pin }),
            });

            const data = await response.json();

            if (data.success) {
                toast.success('PIN verified');
                setPin('');
                hasSubmittedRef.current = false;
                onSuccess();
            } else {
                toast.error('Incorrect PIN');
                setPin('');
                hasSubmittedRef.current = false;
            }
        } catch (error) {
            console.error('Error verifying PIN:', error);
            toast.error('An error occurred. Please try again.');
            setPin('');
            hasSubmittedRef.current = false;
        } finally {
            setIsLoading(false);
        }
    }, [pin, email, onSuccess, isLoading]);

    const handleVerifyOtp = useCallback(async () => {
        if (otp.length !== 6 || hasSubmittedRef.current || isLoading) return;
        hasSubmittedRef.current = true;
        setIsLoading(true);

        try {
            const response = await fetch('/api/auth/verify-otp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, otp }),
            });

            const data = await response.json();

            if (data.success) {
                toast.success('OTP verified');
                setMode('set_new_pin');
                setNewPin('');
                hasSubmittedRef.current = false;
            } else {
                toast.error(data.message || 'Invalid OTP');
                setOtp('');
                hasSubmittedRef.current = false;
            }
        } catch (error) {
            console.error('Error verifying OTP:', error);
            toast.error('An error occurred. Please try again.');
            setOtp('');
            hasSubmittedRef.current = false;
        } finally {
            setIsLoading(false);
        }
    }, [otp, email, isLoading]);

    const handleSetNewPin = useCallback(async () => {
        if (newPin.length !== 4 || hasSubmittedRef.current || isLoading) return;
        hasSubmittedRef.current = true;
        setIsLoading(true);

        try {
            const response = await fetch('/api/auth/set-pin', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, pin: newPin }),
            });

            const data = await response.json();

            if (data.success) {
                toast.success('PIN reset successfully');
                onSuccess();
            } else {
                toast.error(data.message || 'Failed to reset PIN');
                setNewPin('');
                hasSubmittedRef.current = false;
            }
        } catch (error) {
            console.error('Error setting PIN:', error);
            toast.error('An error occurred. Please try again.');
            setNewPin('');
            hasSubmittedRef.current = false;
        } finally {
            setIsLoading(false);
        }
    }, [newPin, email, onSuccess, isLoading]);

    // Keyboard input handler
    useEffect(() => {
        if (!isOpen) return;

        const handleKeyPress = (e: KeyboardEvent) => {
            if (e.key >= '0' && e.key <= '9') {
                const num = parseInt(e.key);
                if (mode === 'verify_pin') {
                    setPin(prev => prev.length < 4 ? prev + num : prev);
                } else if (mode === 'enter_otp') {
                    setOtp(prev => prev.length < 6 ? prev + num : prev);
                } else if (mode === 'set_new_pin') {
                    setNewPin(prev => prev.length < 4 ? prev + num : prev);
                }
            }
            else if (e.key === 'Backspace' || e.key === 'Delete') {
                if (mode === 'verify_pin') setPin(prev => prev.slice(0, -1));
                else if (mode === 'enter_otp') setOtp(prev => prev.slice(0, -1));
                else if (mode === 'set_new_pin') setNewPin(prev => prev.slice(0, -1));
            }
            else if (e.key === 'Escape') {
                if (mode === 'verify_pin') setPin('');
                else if (mode === 'enter_otp') setOtp('');
                else if (mode === 'set_new_pin') setNewPin('');
            }
        };

        window.addEventListener('keydown', handleKeyPress);
        return () => window.removeEventListener('keydown', handleKeyPress);
    }, [isOpen, mode]);

    // Auto-submit when PIN reaches required digits
    useEffect(() => {
        if (mode === 'verify_pin' && pin.length === 4 && !isLoading && !hasSubmittedRef.current) {
            handleSubmit();
        } else if (mode === 'enter_otp' && otp.length === 6 && !isLoading && !hasSubmittedRef.current) {
            handleVerifyOtp();
        } else if (mode === 'set_new_pin' && newPin.length === 4 && !isLoading && !hasSubmittedRef.current) {
            handleSetNewPin();
        }
    }, [pin, otp, newPin, mode, handleSubmit, handleVerifyOtp, handleSetNewPin, isLoading]);

    if (!isOpen) return null;

    const getIndicatorCount = () => mode === 'enter_otp' ? 6 : 4;
    const getCurrentInputLength = () => {
        if (mode === 'verify_pin') return pin.length;
        if (mode === 'enter_otp') return otp.length;
        if (mode === 'set_new_pin') return newPin.length;
        return 0;
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md" style={{ minHeight: '100vh' }}>
            <div className="bg-white rounded-2xl shadow-2xl w-[300px] p-6 relative animate-in fade-in zoom-in duration-200" style={{ margin: 'auto' }}>
                <button
                    onClick={onClose}
                    className="absolute top-2 right-2 text-gray-400 hover:text-gray-600 transition-colors z-10"
                >
                    <X className="w-5 h-5" />
                </button>

                <div className="text-center mb-6">
                    <div className="w-14 h-14 bg-cyan-100 rounded-full flex items-center justify-center mx-auto mb-3">
                        {mode === 'verify_pin' && <Lock className="w-6 h-6 text-cyan-600" />}
                        {mode === 'enter_otp' && <Mail className="w-6 h-6 text-cyan-600" />}
                        {mode === 'set_new_pin' && <KeyRound className="w-6 h-6 text-cyan-600" />}
                    </div>
                    <h2 className="text-base font-semibold text-gray-900 mb-1">
                        {mode === 'verify_pin' && 'Enter Parent PIN'}
                        {mode === 'enter_otp' && 'Enter OTP'}
                        {mode === 'set_new_pin' && 'Set New PIN'}
                    </h2>
                    <p className="text-xs text-gray-500">
                        {mode === 'verify_pin' && 'Enter your 4-digit PIN'}
                        {mode === 'enter_otp' && 'Check your email for 6-digit OTP'}
                        {mode === 'set_new_pin' && 'Enter your new 4-digit PIN'}
                    </p>
                </div>

                {/* PIN Display - Colorful bullet indicators */}
                <div className="flex justify-center gap-4 mb-6">
                    {Array.from({ length: getIndicatorCount() }).map((_, i) => (
                        <div
                            key={i}
                            className={`w-5 h-5 rounded-full transition-all duration-200 ${i < getCurrentInputLength()
                                ? 'bg-gradient-to-br from-cyan-500 via-blue-500 to-purple-500 scale-125 shadow-lg ring-2 ring-cyan-300'
                                : 'bg-gray-200 border-2 border-gray-400'
                                }`}
                        />
                    ))}
                </div>

                {/* Number Pad - iPhone style compact */}
                <div className="grid grid-cols-3 gap-4 mb-2">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                        <button
                            key={num}
                            onClick={() => handleNumClick(num)}
                            disabled={isLoading}
                            className="w-14 h-14 rounded-full bg-gray-50 border-0 text-xl font-light text-gray-900 hover:bg-gray-100 active:bg-gray-200 active:scale-95 transition-all flex items-center justify-center disabled:opacity-50 shadow-sm"
                        >
                            {num}
                        </button>
                    ))}
                    <button
                        onClick={handleClear}
                        disabled={isLoading}
                        className="w-14 h-14 rounded-full bg-gray-50 text-gray-600 hover:bg-red-50 hover:text-red-600 active:scale-95 transition-all flex items-center justify-center disabled:opacity-50 text-xs font-medium shadow-sm"
                    >
                        Clear
                    </button>
                    <button
                        onClick={() => handleNumClick(0)}
                        disabled={isLoading}
                        className="w-14 h-14 rounded-full bg-gray-50 border-0 text-xl font-light text-gray-900 hover:bg-gray-100 active:bg-gray-200 active:scale-95 transition-all flex items-center justify-center disabled:opacity-50 shadow-sm"
                    >
                        0
                    </button>
                    <button
                        onClick={handleDelete}
                        disabled={isLoading}
                        className="w-14 h-14 rounded-full bg-gray-50 text-gray-600 hover:bg-orange-50 hover:text-orange-600 active:scale-95 transition-all flex items-center justify-center disabled:opacity-50 shadow-sm"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>
                </div>

                {mode === 'verify_pin' && (
                    <div className="text-center mt-2">
                        <button 
                            onClick={handleForgotPin}
                            disabled={isLoading}
                            className="text-xs text-cyan-600 hover:text-cyan-700 font-medium transition-colors"
                        >
                            Forgot PIN?
                        </button>
                    </div>
                )}

                {isLoading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/50 rounded-2xl">
                        <Loader2 className="w-8 h-8 text-cyan-600 animate-spin" />
                    </div>
                )}
            </div>
        </div>
    );
}
