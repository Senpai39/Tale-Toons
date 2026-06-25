import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './ui/card';
import { useAuth } from '../contexts/AuthContext';
import { Sparkles, BookOpen, Lock, Mail, Shield, CheckCircle2, XCircle, Clock, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { validatePassword, getPasswordStrengthColor, getPasswordStrengthBg } from '../utils/passwordValidation';
import { sendOTP, verifyOTP, getRemainingTime, checkEmailExists } from '../utils/otpService';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showOtpStep, setShowOtpStep] = useState(false);
  const [forgotPasswordStep, setForgotPasswordStep] = useState<'email' | 'otp' | 'reset'>('email');
  const [resetPassword, setResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [otpTimer, setOtpTimer] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showConfirmResetPassword, setShowConfirmResetPassword] = useState(false);
  const [errors, setErrors] = useState<{ [key: string]: boolean }>({});
  const { login, signup } = useAuth();

  // Determine current mode from URL
  const isSignUp = location.pathname === '/signup';
  const isForgotPassword = location.pathname === '/forgot-password';

  const passwordValidation = validatePassword(password);
  const resetPasswordValidation = validatePassword(resetPassword);

  // OTP Timer
  useEffect(() => {
    if (showOtpStep && otpTimer > 0 && !isLoading) {
      const interval = setInterval(() => {
        const remaining = getRemainingTime();
        setOtpTimer(remaining);
        if (remaining === 0) {
          toast.error('OTP expired. Please request a new one.');
          setShowOtpStep(false);
        }
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [showOtpStep, otpTimer, isLoading]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: { [key: string]: boolean } = {};

    if (!email) newErrors.email = true;
    if (!password) newErrors.password = true;
    if (isSignUp && !name) newErrors.name = true;

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      toast.error('Please fill in all fields');
      return;
    }

    setErrors({});

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      toast.error('Please enter a valid email address');
      return;
    }

    // Validate password strength
    if (!passwordValidation.isValid) {
      toast.error('Please fix password requirements');
      return;
    }

    setIsLoading(true);

    try {
      // For signup: check if email already exists
      if (isSignUp) {
        const emailCheck = await checkEmailExists(email);
        if (emailCheck.exists) {
          toast.error('Email already registered. Please use a different email or sign in.');
          setIsLoading(false);
          return;
        }
      }

      // For forgot password: check if email exists
      if (isForgotPassword) {
        const emailCheck = await checkEmailExists(email);
        if (!emailCheck.exists) {
          toast.error('Email not registered. Please create an account first.');
          setIsLoading(false);
          return;
        }
      }

      const result = await sendOTP(email);

      if (result.success) {
        setShowOtpStep(true);
        setOtpTimer(300); // 5 minutes
      } else {
        toast.error(result.message);
      }
    } catch (error) {
      toast.error('Failed to send OTP. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!otp || otp.length !== 6) {
      toast.error('Please enter a valid 6-digit OTP');
      return;
    }

    setIsLoading(true);

    try {
      const result = await verifyOTP(email, otp);

      if (result.success) {
        // Now create the account
        const success = await signup(email, password, name);
        if (success) {
          // Account created successfully - only show this message
          toast.success('Account created! Please sign in with your credentials.');

          // Reset form
          setEmail('');
          setPassword('');
          setName('');
          setOtp('');
          setShowOtpStep(false);

          // Navigate to set pin page
          navigate('/set-pin');

        } else {
          toast.error('Failed to create account. Please try again.');
          setShowOtpStep(false);
        }
      } else {
        toast.error(result.message);
      }
    } catch (error) {
      toast.error('An error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: { [key: string]: boolean } = {};

    if (!email) newErrors.email = true;
    if (!password) newErrors.password = true;

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      toast.error('Please fill in all fields');
      return;
    }

    setErrors({});

    setIsLoading(true);

    try {
      const success = await login(email, password);
      if (success) {
        toast.success('Welcome back!');
        navigate('/profiles/select');
      } else {
        toast.error('Invalid email or password');
      }
    } catch (error) {
      toast.error('An error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setOtp('');
    await handleSendOtp(new Event('submit') as any);
  };

  const handleForgotPasswordClick = () => {
    navigate('/forgot-password');
    setForgotPasswordStep('email');
    setEmail('');
    setOtp('');
    setResetPassword('');
    setConfirmResetPassword('');
  };

  const handleSendResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email) {
      toast.error('Please enter your email');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      toast.error('Please enter a valid email address');
      return;
    }

    setIsLoading(true);
    try {
      // Check if email exists in database
      const emailCheck = await checkEmailExists(email);
      if (!emailCheck.exists) {
        toast.error('Email not registered. Please create an account first.');
        setIsLoading(false);
        return;
      }

      const result = await sendOTP(email);
      if (result.success) {
        setForgotPasswordStep('otp');
        setOtpTimer(300);
      } else {
        toast.error(result.message);
      }
    } catch (error) {
      toast.error('Failed to send OTP. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!otp || otp.length !== 6) {
      toast.error('Please enter a valid 6-digit OTP');
      return;
    }

    setIsLoading(true);
    try {
      const result = await verifyOTP(email, otp);
      if (result.success) {
        setForgotPasswordStep('reset');
      } else {
        toast.error(result.message);
      }
    } catch (error) {
      toast.error('An error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!resetPassword || !confirmResetPassword) {
      toast.error('Please fill in all fields');
      return;
    }

    if (resetPassword !== confirmResetPassword) {
      toast.error('Passwords do not match');
      return;
    }

    if (!resetPasswordValidation.isValid) {
      toast.error('Please meet password requirements');
      return;
    }

    setIsLoading(true);
    try {
      console.log('🔐 Resetting password for:', email);
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          newPassword: resetPassword
        })
      });

      console.log('📊 Response status:', response.status);
      const data = await response.json();
      console.log('📊 Response data:', data);

      if (data.success) {
        toast.success('Password reset successful! Please sign in with your new password.');

        // Reset form
        setEmail('');
        setOtp('');
        setResetPassword('');
        setConfirmResetPassword('');
        setForgotPasswordStep('email');

        // Navigate to login page
        navigate('/login');
      } else {
        toast.error(data.message || 'Failed to reset password');
      }
    } catch (error) {
      console.error('❌ Password reset error:', error);
      toast.error('Failed to reset password. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-cyan-50 via-orange-50 to-pink-50 flex items-center justify-center p-4">
      {/* Background decorative elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-64 h-64 bg-cyan-200/30 rounded-full blur-3xl"></div>
        <div className="absolute bottom-20 right-10 w-80 h-80 bg-pink-200/30 rounded-full blur-3xl"></div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-orange-200/20 rounded-full blur-3xl"></div>
      </div>

      <div className="w-full max-w-md relative z-10">
        {/* Logo and Title */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-cyan-400 to-cyan-600 rounded-3xl mb-4 shadow-lg">
            <BookOpen className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-4xl mb-2 bg-gradient-to-r from-cyan-600 to-pink-500 bg-clip-text text-transparent">
            Tale Toons
          </h1>
          <p className="text-gray-600">
            AI-Powered Story Adventures for Kids
          </p>
        </div>

        {/* Login/Signup Card */}
        <Card className="shadow-2xl border-0 bg-white/80 backdrop-blur-sm">
          <CardHeader className="space-y-1">
            <CardTitle className="text-2xl text-center">
              {isForgotPassword
                ? 'Reset Password'
                : (showOtpStep ? 'Verify Email' : (isSignUp ? 'Create Account' : 'Welcome Back'))}
            </CardTitle>
            <CardDescription className="text-center">
              {isForgotPassword
                ? 'Enter your email to reset your password'
                : (showOtpStep
                  ? `Enter the OTP sent to ${email}`
                  : (isSignUp
                    ? 'Sign up to start creating magical stories'
                    : 'Sign in to continue your storytelling journey'))}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* Forgot Password Flow */}
            {isForgotPassword ? (
              <>
                {forgotPasswordStep === 'email' && (
                  <form onSubmit={handleSendResetOtp} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="reset-email">Email</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                        <Input
                          id="reset-email"
                          type="email"
                          placeholder="you@email.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="pl-10 border-2 border-gray-300 focus:border-cyan-400 rounded-xl"
                          disabled={isLoading}
                        />
                      </div>
                    </div>
                    <Button
                      type="submit"
                      className="w-full bg-gradient-to-r from-cyan-500 to-cyan-600 hover:from-cyan-600 hover:to-cyan-700 text-white rounded-xl h-12 shadow-lg"
                      disabled={isLoading || !email}
                    >
                      {isLoading ? 'Sending...' : 'Send Reset OTP'}
                    </Button>
                  </form>
                )}

                {forgotPasswordStep === 'otp' && (
                  <form onSubmit={handleVerifyResetOtp} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="reset-otp">Enter OTP</Label>
                      <div className="relative">
                        <Shield className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                        <Input
                          id="reset-otp"
                          type="text"
                          placeholder="000000"
                          value={otp}
                          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          className="pl-10 border-2 focus:border-cyan-400 rounded-xl text-center tracking-widest"
                          disabled={isLoading}
                          maxLength={6}
                          autoFocus
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <div className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>Expires in: {formatTime(otpTimer)}</span>
                        </div>
                      </div>
                    </div>
                    <Button
                      type="submit"
                      className="w-full bg-gradient-to-r from-cyan-500 to-cyan-600 hover:from-cyan-600 hover:to-cyan-700 text-white rounded-xl h-12 shadow-lg"
                      disabled={isLoading || otp.length !== 6}
                    >
                      {isLoading ? 'Verifying...' : 'Verify OTP'}
                    </Button>
                  </form>
                )}

                {forgotPasswordStep === 'reset' && (
                  <form onSubmit={handleResetPassword} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="new-password">New Password</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
                        <Input
                          id="new-password"
                          type={showResetPassword ? "text" : "password"}
                          placeholder="••••••••"
                          value={resetPassword}
                          onChange={(e) => setResetPassword(e.target.value)}
                          className="pl-10 pr-12 border-2 border-gray-300 focus:border-cyan-400 rounded-xl h-11"
                          disabled={isLoading}
                        />
                        <button
                          type="button"
                          onClick={() => setShowResetPassword(!showResetPassword)}
                          className="absolute right-2 top-1/2 transform -translate-y-1/2 text-gray-500 hover:text-cyan-500 transition-colors"
                          disabled={isLoading}
                        >
                          {showResetPassword ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="confirm-password">Confirm Password</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
                        <Input
                          id="confirm-password"
                          type={showConfirmResetPassword ? "text" : "password"}
                          placeholder="••••••••"
                          value={confirmResetPassword}
                          onChange={(e) => setConfirmResetPassword(e.target.value)}
                          className="pl-10 pr-12 border-2 border-gray-300 focus:border-cyan-400 rounded-xl h-11"
                          disabled={isLoading}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmResetPassword(!showConfirmResetPassword)}
                          className="absolute right-2 top-1/2 transform -translate-y-1/2 text-gray-500 hover:text-cyan-500 transition-colors"
                          disabled={isLoading}
                        >
                          {showConfirmResetPassword ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
                        </button>
                      </div>
                    </div>

                    {resetPassword && (
                      <div className="space-y-2 mt-2">
                        <div className="flex items-center gap-2 text-xs">
                          <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${getPasswordStrengthBg(resetPasswordValidation.strength)}`}
                              style={{
                                width: resetPasswordValidation.strength === 'weak' ? '33%' :
                                  resetPasswordValidation.strength === 'medium' ? '66%' : '100%'
                              }}
                            ></div>
                          </div>
                          <span className={`capitalize ${getPasswordStrengthColor(resetPasswordValidation.strength)}`}>
                            {resetPasswordValidation.strength}
                          </span>
                        </div>
                      </div>
                    )}

                    <Button
                      type="submit"
                      className="w-full bg-gradient-to-r from-cyan-500 to-cyan-600 hover:from-cyan-600 hover:to-cyan-700 text-white rounded-xl h-12 shadow-lg"
                      disabled={isLoading || !resetPasswordValidation.isValid || resetPassword !== confirmResetPassword}
                    >
                      {isLoading ? 'Resetting...' : 'Reset Password'}
                    </Button>
                  </form>
                )}

                <Button
                  type="button"
                  variant="ghost"
                  className="w-full mt-4"
                  onClick={() => {
                    navigate('/login');
                    setEmail('');
                    setOtp('');
                    setResetPassword('');
                    setConfirmResetPassword('');
                    setForgotPasswordStep('email');
                  }}
                  disabled={isLoading}
                >
                  Back to Login
                </Button>
              </>
            ) : showOtpStep ? (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="otp">Enter OTP</Label>
                  <div className="relative">
                    <Shield className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                    <Input
                      id="otp"
                      type="text"
                      placeholder="000000"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="pl-10 border-2 focus:border-cyan-400 rounded-xl text-center tracking-widest"
                      disabled={isLoading}
                      maxLength={6}
                      autoFocus
                    />
                  </div>

                  {/* Timer */}
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <div className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>Expires in: {formatTime(otpTimer)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      className="text-cyan-600 hover:text-cyan-700 hover:underline"
                      disabled={isLoading || otpTimer > 240}
                    >
                      Resend OTP
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full bg-gradient-to-r from-cyan-500 to-cyan-600 hover:from-cyan-600 hover:to-cyan-700 text-white rounded-xl h-12 shadow-lg"
                  disabled={isLoading || otp.length !== 6}
                >
                  {isLoading ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>Verifying...</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4" />
                      <span>Verify & Create Account</span>
                    </div>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={() => {
                    setShowOtpStep(false);
                    setOtp('');
                  }}
                  disabled={isLoading}
                >
                  Back
                </Button>
              </form>
            ) : (
              /* Sign Up or Login Form */
              <form onSubmit={isSignUp ? handleSendOtp : handleLogin} className="space-y-4">
                {isSignUp && (
                  <div className="space-y-2">
                    <Label htmlFor="name">Full Name</Label>
                    <Input
                      id="name"
                      type="text"
                      placeholder=""
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setErrors(prev => ({ ...prev, name: false }));
                      }}
                      className={`border-2 rounded-xl ${errors.name ? 'border-red-500 focus:border-red-500' : 'border-gray-300 focus:border-cyan-400'
                        }`}
                      disabled={isLoading}
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="you@email.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setErrors(prev => ({ ...prev, email: false }));
                      }}
                      className={`pl-10 border-2 rounded-xl ${errors.email ? 'border-red-500 focus:border-red-500' : 'border-gray-300 focus:border-cyan-400'
                        }`}
                      disabled={isLoading}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setErrors(prev => ({ ...prev, password: false }));
                      }}
                      className={`pl-10 pr-12 border-2 rounded-xl h-11 ${errors.password ? 'border-red-500 focus:border-red-500' : 'border-gray-300 focus:border-cyan-400'
                        }`}
                      disabled={isLoading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-1/2 transform -translate-y-1/2 text-gray-500 hover:text-cyan-500 transition-colors flex items-center justify-center w-10 h-10 -mr-1"
                      disabled={isLoading}
                      tabIndex={-1}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <Eye className="h-5 w-5" />
                      ) : (
                        <EyeOff className="h-5 w-5" />
                      )}
                    </button>
                  </div>

                  {/* Password Strength Indicator for Sign Up */}
                  {isSignUp && password && (
                    <div className="space-y-2 mt-2">
                      {/* Strength Bar */}
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${getPasswordStrengthBg(passwordValidation.strength)}`}
                            style={{
                              width: passwordValidation.strength === 'weak' ? '33%' :
                                passwordValidation.strength === 'medium' ? '66%' : '100%'
                            }}
                          ></div>
                        </div>
                        <span className={`text-xs capitalize ${getPasswordStrengthColor(passwordValidation.strength)}`}>
                          {passwordValidation.strength}
                        </span>
                      </div>

                      {/* Requirements Checklist */}
                      <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-1">
                        <p className="text-xs mb-2">Password must contain:</p>
                        <div className="space-y-1">
                          <PasswordRequirement
                            met={password.length >= 8}
                            text="At least 8 characters"
                          />
                          <PasswordRequirement
                            met={/[A-Z]/.test(password)}
                            text="One uppercase letter (A-Z)"
                          />
                          <PasswordRequirement
                            met={/[a-z]/.test(password)}
                            text="One lowercase letter (a-z)"
                          />
                          <PasswordRequirement
                            met={/[0-9]/.test(password)}
                            text="One number (0-9)"
                          />
                          <PasswordRequirement
                            met={/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)}
                            text="One special character (!@#$%...)"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full bg-gradient-to-r from-cyan-500 to-cyan-600 hover:from-cyan-600 hover:to-cyan-700 text-white rounded-xl h-12 shadow-lg"
                  disabled={isLoading || (isSignUp && !passwordValidation.isValid)}
                >
                  {isLoading ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>{isSignUp ? 'Sending OTP...' : 'Signing In...'}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4" />
                      <span>{isSignUp ? 'Send OTP' : 'Sign In'}</span>
                    </div>
                  )}
                </Button>
              </form>
            )}

            {/* Forgot Password Link - Only show on login, not signup */}
            {!isForgotPassword && !showOtpStep && !isSignUp && (
              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={handleForgotPasswordClick}
                  className="text-sm text-cyan-600 hover:text-cyan-700 hover:underline transition-colors"
                  disabled={isLoading}
                >
                  Forgot Password?
                </button>
              </div>
            )}

            {/* Info Box */}
            {!showOtpStep && !isForgotPassword && (
              <div className="mt-4 p-3 bg-cyan-50 rounded-xl border-2 border-cyan-200">
                <p className="text-xs text-cyan-800">
                  {isSignUp ? (
                    <>
                      <strong>Email Verification:</strong> We'll send an OTP to verify your email address
                    </>
                  ) : (
                    <>
                      <strong>Secure Login:</strong> Your login is secure and encrypted
                    </>
                  )}
                </p>
              </div>
            )}
          </CardContent>

          {!showOtpStep && !isForgotPassword && (
            <CardFooter className="flex flex-col space-y-4">
              <div className="text-center text-sm">
                <button
                  type="button"
                  onClick={() => {
                    if (isSignUp) {
                      navigate('/login');
                    } else {
                      navigate('/signup');
                    }
                    setPassword('');
                  }}
                  className="text-cyan-600 hover:text-cyan-700 hover:underline"
                  disabled={isLoading}
                >
                  {isSignUp
                    ? 'Already have an account? Sign in'
                    : "Don't have an account? Sign up"}
                </button>
              </div>
            </CardFooter>
          )}
        </Card>

        {/* Features Preview */}
        {!showOtpStep && !isForgotPassword && (
          <div className="mt-8 grid grid-cols-3 gap-4 text-center">
            <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-4 shadow-lg">
              <div className="text-2xl mb-1">📚</div>
              <p className="text-xs text-gray-700">Unlimited Stories</p>
            </div>
            <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-4 shadow-lg">
              <div className="text-2xl mb-1">🎨</div>
              <p className="text-xs text-gray-700">Custom Characters</p>
            </div>
            <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-4 shadow-lg">
              <div className="text-2xl mb-1">🔊</div>
              <p className="text-xs text-gray-700">Audio Narration</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// Helper component for password requirements
const PasswordRequirement: React.FC<{ met: boolean; text: string }> = ({ met, text }) => (
  <div className="flex items-center gap-2 text-xs">
    {met ? (
      <CheckCircle2 className="w-3 h-3 text-green-500 shrink-0" />
    ) : (
      <XCircle className="w-3 h-3 text-gray-300 shrink-0" />
    )}
    <span className={met ? 'text-green-700' : 'text-gray-500'}>{text}</span>
  </div>
);
