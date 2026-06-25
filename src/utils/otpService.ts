// OTP Service - Connected to SQLite Backend
// Sends OTP via email and verifies it with the backend

const API_URL = import.meta.env.VITE_API_URL || '';

interface OTPData {
  email: string;
  otp: string;
  expiresAt: number;
}

const OTP_EXPIRY_TIME = 5 * 60 * 1000; // 5 minutes
const OTP_STORAGE_KEY = 'taletones_otp_local';
let otpTimer = 0;

export function generateOTP(): string {
  // Generate a 6-digit OTP
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Check if email is already registered in database
 */
export async function checkEmailExists(email: string): Promise<{ exists: boolean; message: string }> {
  try {
    if (!email) {
      return {
        exists: false,
        message: 'Email is required'
      };
    }

    const response = await fetch(`${API_URL}/api/auth/check-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email })
    });

    const data = await response.json();

    return {
      exists: data.exists || false,
      message: data.message || 'Check completed'
    };
  } catch (error) {
    console.error('Error checking email:', error);
    return {
      exists: false,
      message: 'Unable to check email availability'
    };
  }
}

/**
 * Send OTP to email address via backend
 * The backend will send an email with the OTP
 */
export async function sendOTP(email: string): Promise<{ success: boolean; otp?: string; message: string }> {
  try {
    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return {
        success: false,
        message: 'Invalid email format'
      };
    }

    console.log('📧 Requesting OTP for:', email);

    // Call backend API to send OTP
    const response = await fetch(`${API_URL}/api/auth/send-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      return {
        success: false,
        message: data.message || 'Failed to send OTP'
      };
    }

    // Store expiry time locally for timer
    const expiresAt = Date.now() + OTP_EXPIRY_TIME;
    const otpData: OTPData = {
      email,
      otp: data.otp || '', // For development only
      expiresAt
    };

    localStorage.setItem(OTP_STORAGE_KEY, JSON.stringify(otpData));
    otpTimer = 300; // 5 minutes in seconds

    console.log('✅ OTP sent successfully');

    return {
      success: true,
      otp: data.otp, // Only for demo/development purposes
      message: 'OTP sent to your email'
    };
  } catch (error) {
    console.error('Error sending OTP:', error);
    return {
      success: false,
      message: 'Failed to send OTP. Please try again.'
    };
  }
}

/**
 * Verify OTP with backend
 * The backend will validate the OTP and mark email as verified
 */
export async function verifyOTP(email: string, inputOTP: string): Promise<{ success: boolean; message: string }> {
  try {
    if (!email || !inputOTP || inputOTP.length !== 6) {
      return {
        success: false,
        message: 'Invalid OTP format'
      };
    }

    console.log('🔐 Verifying OTP for:', email);

    // Call backend API to verify OTP
    const response = await fetch(`${API_URL}/api/auth/verify-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, otp: inputOTP })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      return {
        success: false,
        message: data.message || 'Invalid OTP'
      };
    }

    // Clear OTP from local storage
    localStorage.removeItem(OTP_STORAGE_KEY);
    otpTimer = 0;

    console.log('✅ Email verified successfully');

    return {
      success: true,
      message: 'Email verified successfully!'
    };
  } catch (error) {
    console.error('Error verifying OTP:', error);
    return {
      success: false,
      message: 'Failed to verify OTP. Please try again.'
    };
  }
}

/**
 * Get remaining time for OTP expiry (in seconds)
 */
export function getRemainingTime(): number {
  try {
    const storedDataString = localStorage.getItem(OTP_STORAGE_KEY);
    if (!storedDataString) return 0;

    const storedData: OTPData = JSON.parse(storedDataString);
    const remaining = Math.max(0, storedData.expiresAt - Date.now());
    return Math.ceil(remaining / 1000); // Return seconds
  } catch (error) {
    return 0;
  }
}

/**
 * Resend OTP to email
 */
export async function resendOTP(email: string): Promise<{ success: boolean; message: string }> {
  try {
    const response = await fetch(`${API_URL}/api/auth/resend-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      return {
        success: false,
        message: data.message || 'Failed to resend OTP'
      };
    }

    // Reset timer
    const expiresAt = Date.now() + OTP_EXPIRY_TIME;
    const otpData: OTPData = {
      email,
      otp: data.otp || '',
      expiresAt
    };

    localStorage.setItem(OTP_STORAGE_KEY, JSON.stringify(otpData));
    otpTimer = 300;

    return {
      success: true,
      message: 'New OTP sent to your email'
    };
  } catch (error) {
    console.error('Error resending OTP:', error);
    return {
      success: false,
      message: 'Failed to resend OTP'
    };
  }
}
