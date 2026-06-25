const express = require('express');
const cors = require('cors');
const path = require('path');
const nodemailer = require('nodemailer');
const https = require('https');
const http = require('http');
require('dotenv').config();
const db = require('./database');
const crypto = require('crypto');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Initialize Gemini for prompt validation
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const app = express();
app.use(cors());
app.use(express.json());

// Serve static files from the build directory (for production)
app.use(express.static(path.join(__dirname, '../build')));

// Serve assets directory (character and scene images, audio files)
app.use('/assets', express.static(path.join(__dirname, '../assets')));

// ==================== EMAIL CONFIGURATION ====================
// Using Brevo HTTP API (DigitalOcean blocks SMTP ports)

// Send email function (via Brevo HTTP API)
const sendEmail = async (to, subject, html) => {
  try {
    console.log(`\n📧 Sending email via Brevo API`);
    console.log(`To: ${to}`);
    console.log(`Subject: ${subject}`);

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY,
        'Content-Type': 'application/json',
        'accept': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: 'Tale Toons', email: process.env.EMAIL_FROM || 'anadeem6301@gmail.com' },
        to: [{ email: to }],
        subject: subject,
        htmlContent: html
      })
    });

    const data = await response.json();

    if (response.ok) {
      console.log('✅ Email sent via Brevo:', data.messageId);
      return true;
    } else {
      console.error('❌ Brevo API error:', JSON.stringify(data));
      return false;
    }
  } catch (error) {
    console.error('❌ Email send error:', error.message);
    return false;
  }
};

// ==================== OTP GENERATION & MANAGEMENT ====================
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

const generateUniqueOTP = async (email) => {
  let otp = generateOTP();
  let isUnique = false;

  // Ensure OTP is unique (not recently sent to this email)
  while (!isUnique) {
    const existing = db.getOTPByEmail(email);
    if (!existing || existing.otp !== otp) {
      isUnique = true;
    } else {
      otp = generateOTP();
    }
  }

  return otp;
};

// ==================== AUTHENTICATION ROUTES ====================

// ==================== AUTHENTICATION ROUTES ====================

// 0. CHECK EMAIL EXISTENCE
app.post('/api/auth/check-email', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const user = await db.getParentByEmail(email);

    res.status(200).json({
      success: true,
      exists: !!user,
      message: user ? 'Email already registered' : 'Email is available'
    });
  } catch (error) {
    console.error('Error checking email:', error);
    res.status(500).json({ success: false, message: 'Failed to check email' });
  }
});

// 1. SEND OTP
app.post('/api/auth/send-otp', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ success: false, message: 'Invalid email format' });
    }

    // Generate unique OTP
    const otp = await generateUniqueOTP(email);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    console.log(`\n📤 Sending OTP to ${email}`);
    console.log(`   OTP: ${otp}`);
    console.log(`   Expires At: ${expiresAt.toISOString()}`);

    // Save OTP to database
    const saved = await db.saveOTP(email, otp, expiresAt);
    if (!saved) {
      return res.status(500).json({ success: false, message: 'Failed to generate OTP' });
    }

    // Send email with OTP
    const emailSent = await sendEmail(
      email,
      'Tale Toons - Email Verification OTP',
      `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #0891b2;">Welcome to Tale Toons!</h2>
          <p>Your One-Time Password (OTP) for email verification is:</p>
          <div style="background: #f0f9ff; border: 2px solid #0891b2; padding: 20px; border-radius: 10px; text-align: center; margin: 20px 0;">
            <h1 style="color: #0891b2; letter-spacing: 5px; margin: 0;">${otp}</h1>
          </div>
          <p style="color: #666;">This OTP will expire in 5 minutes.</p>
          <p style="color: #999; font-size: 12px;">If you didn't request this, please ignore this email.</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
          <p style="text-align: center; color: #999; font-size: 12px;">© 2025 Tale Toons. All rights reserved.</p>
        </div>
      `
    );

    if (!emailSent) {
      return res.status(500).json({ success: false, message: 'Failed to send OTP email' });
    }

    res.status(200).json({
      success: true,
      message: 'OTP sent successfully',
      // For development only - remove in production
      otp: process.env.NODE_ENV === 'development' ? otp : undefined
    });
  } catch (error) {
    console.error('Error sending OTP:', error);
    res.status(500).json({ success: false, message: 'Failed to send OTP' });
  }
});

// 2. VERIFY OTP
app.post('/api/auth/verify-otp', async (req, res) => {
  try {
    const { email, otp } = req.body;

    console.log(`\n🔐 OTP Verification Request:`);
    console.log(`   Email: ${email}`);
    console.log(`   OTP Input: ${otp}`);

    if (!email || !otp) {
      return res.status(400).json({ success: false, message: 'Email and OTP are required' });
    }

    // Get OTP from database
    const otpRecord = await db.getOTPByEmail(email);

    if (!otpRecord) {
      console.log(`   ❌ No OTP found in database`);
      return res.status(400).json({ success: false, message: 'No OTP found for this email' });
    }

    console.log(`   OTP in DB: ${otpRecord.otp}`);
    console.log(`   OTP Verified: ${otpRecord.verified}`);

    // Check if OTP matches
    if (otpRecord.otp !== otp) {
      console.log(`   ❌ OTP mismatch`);
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }

    // Check if OTP has expired
    const now = new Date();
    const expiryTime = new Date(otpRecord.expiresAt);

    console.log(`⏰ OTP Expiry Check:`);
    console.log(`   Current Time: ${now.toISOString()}`);
    console.log(`   Expiry Time:  ${expiryTime.toISOString()}`);
    console.log(`   Time Left:    ${Math.round((expiryTime - now) / 1000)} seconds`);

    if (now > expiryTime) {
      console.log(`   ❌ OTP expired`);
      await db.deleteOTP(email);
      return res.status(400).json({ success: false, message: 'OTP has expired' });
    }

    // Mark OTP as verified
    const verified = await db.markOTPAsVerified(email);
    console.log(`   ✅ OTP marked as verified: ${verified}`);

    res.status(200).json({
      success: true,
      message: 'OTP verified successfully'
    });
  } catch (error) {
    console.error('Error verifying OTP:', error);
    res.status(500).json({ success: false, message: 'Failed to verify OTP' });
  }
});

// 3. SIGN UP
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { email, password, name } = req.body;

    console.log(`\n👤 Signup Request:`);
    console.log(`   Email: ${email}`);
    console.log(`   Name: ${name}`);
    console.log(`   Password Length: ${password ? password.length : 0}`);

    if (!email || !password || !name) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }

    // Check if email is verified
    const otpRecord = await db.getOTPByEmail(email);
    console.log(`   OTP Verified: ${otpRecord?.verified}`);
    if (!otpRecord || !otpRecord.verified) {
      return res.status(400).json({ success: false, message: 'Email not verified' });
    }

    // Check if user already exists
    const existingUser = await db.getParentByEmail(email);
    console.log(`   User Already Exists: ${!!existingUser}`);
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'User already exists' });
    }

    // Create new user (parent)
    const user = await db.createParent(email, password, name);
    console.log(`   User Created: ${user ? 'YES' : 'NO'}`);
    if (!user) {
      return res.status(500).json({ success: false, message: 'Failed to create user' });
    }

    // Delete OTP after successful signup
    await db.deleteOTP(email);

    // Send welcome email
    await sendEmail(
      email,
      'Welcome to Tale Toons!',
      `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #0891b2;">Welcome to Tale Toons, ${name}!</h2>
          <p>Your account has been successfully created.</p>
          <p>You can now log in and start creating magical AI-powered stories for kids.</p>
          <p style="color: #999; font-size: 12px;">© 2025 Tale Toons. All rights reserved.</p>
        </div>
      `
    );

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      user: {
        id: user.user_id,
        email: user.email,
        name: user.name
      }
    });
  } catch (error) {
    console.error('Error during signup:', error);
    res.status(500).json({ success: false, message: 'Failed to create account' });
  }
});

// 4. LOGIN
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    console.log(`\n🔐 Login Request:`);
    console.log(`   Email: ${email}`);
    console.log(`   Password Length: ${password ? password.length : 0}`);

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    // Authenticate user
    const user = await db.authenticateParent(email, password);
    console.log(`   User Found: ${user ? 'YES' : 'NO'}`);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    // Get Children
    const children = await db.getChildren(user.user_id);

    console.log(`   Login Success for: ${user.email}`);
    res.status(200).json({
      success: true,
      message: 'Logged in successfully',
      user: {
        id: user.user_id,
        email: user.email,
        name: user.name,
      },
      profiles: {
        parent: {
          id: user.user_id,
          name: user.name,
          type: 'parent'
        },
        children: children.map(child => ({
          id: child.child_id,
          name: child.name,
          age: child.age,
          type: 'child'
        }))
      },
      redirectTo: '/profiles/select'
    });
  } catch (error) {
    console.error('Error during login:', error);
    res.status(500).json({ success: false, message: 'Login failed' });
  }
});

// 4.1 SET PARENT PIN
app.post('/api/auth/set-pin', async (req, res) => {
  try {
    const { email, pin } = req.body;

    console.log(`\n🔐 Set PIN Request:`);
    console.log(`   Email: ${email}`);

    if (!email || !pin) {
      return res.status(400).json({ success: false, message: 'Email and PIN are required' });
    }

    if (pin.length !== 4 || isNaN(pin)) {
      return res.status(400).json({ success: false, message: 'PIN must be a 4-digit number' });
    }

    const success = await db.setParentPin(email, pin);

    if (success) {
      console.log(`   PIN Set Success for: ${email}`);
      res.status(200).json({ success: true, message: 'PIN set successfully' });
    } else {
      res.status(500).json({ success: false, message: 'Failed to set PIN' });
    }
  } catch (error) {
    console.error('Error setting PIN:', error);
    res.status(500).json({ success: false, message: 'Failed to set PIN' });
  }
});

// 4.2 VERIFY PARENT PIN
app.post('/api/auth/verify-pin', async (req, res) => {
  try {
    const { email, pin } = req.body;

    console.log(`\n🔐 Verify PIN Request:`);
    console.log(`   Email: ${email}`);

    if (!email || !pin) {
      return res.status(400).json({ success: false, message: 'Email and PIN are required' });
    }

    const isValid = await db.verifyParentPin(email, pin);

    if (isValid) {
      console.log(`   PIN Verified: YES`);
      res.status(200).json({ success: true, message: 'PIN verified' });
    } else {
      console.log(`   PIN Verified: NO`);
      res.status(401).json({ success: false, message: 'Incorrect PIN' });
    }
  } catch (error) {
    console.error('Error verifying PIN:', error);
    res.status(500).json({ success: false, message: 'Failed to verify PIN' });
  }
});

// 4.3 GET PROFILES
app.get('/api/profiles', async (req, res) => {
  try {
    const { email } = req.query;

    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    // Get Parent
    const parent = await db.getParentByEmail(email);
    if (!parent) {
      return res.status(404).json({ success: false, message: 'Parent not found' });
    }

    // Get Children
    const children = await db.getChildren(parent.user_id);

    res.status(200).json({
      success: true,
      profiles: {
        parent: {
          id: parent.user_id,
          name: parent.name,
          type: 'parent'
        },
        children: children.map(child => ({
          id: child.child_id,
          name: child.name,
          age: child.age,
          type: 'child'
        }))
      }
    });
  } catch (error) {
    console.error('Error fetching profiles:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch profiles' });
  }
});

// 4.4 CREATE CHILD PROFILE (Helper)
async function handleChildProfileCreation(req, res) {
  try {
    const { parentEmail, name, age } = req.body;

    if (!parentEmail || !name) {
      return res.status(400).json({ success: false, message: 'Parent email and child name are required' });
    }

    const parent = await db.getParentByEmail(parentEmail);
    if (!parent) {
      return res.status(404).json({ success: false, message: 'Parent not found' });
    }

    const sanitizedName = name.trim();
    const normalizedAge = typeof age === 'number' ? age : (age ? parseInt(age, 10) : null);

    const child = await db.createChild(parent.user_id, sanitizedName, isNaN(normalizedAge) ? null : normalizedAge);

    if (child) {
      return res.status(201).json({ success: true, message: 'Child profile created', child });
    }

    return res.status(500).json({ success: false, message: 'Failed to create child profile' });
  } catch (error) {
    console.error('Error creating child profile:', error);
    return res.status(500).json({ success: false, message: 'Failed to create child profile' });
  }
}

app.post('/api/profiles/child/create', handleChildProfileCreation);
app.post('/api/profiles/child', handleChildProfileCreation);

// 4.5 UPDATE CHILD PROFILE
app.put('/api/profiles/child/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, age } = req.body;

    if (!name) {
      return res.status(400).json({ success: false, message: 'Child name is required' });
    }

    const success = await db.updateChild(id, name, age);

    if (success) {
      res.status(200).json({ success: true, message: 'Child profile updated' });
    } else {
      res.status(500).json({ success: false, message: 'Failed to update child profile' });
    }
  } catch (error) {
    console.error('Error updating child profile:', error);
    res.status(500).json({ success: false, message: 'Failed to update child profile' });
  }
});

// 4.6 DELETE CHILD PROFILE
app.delete('/api/profiles/child/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const success = await db.deleteChild(id);

    if (success) {
      res.status(200).json({ success: true, message: 'Child profile deleted' });
    } else {
      res.status(500).json({ success: false, message: 'Failed to delete child profile' });
    }
  } catch (error) {
    console.error('Error deleting child profile:', error);
    res.status(500).json({ success: false, message: 'Failed to delete child profile' });
  }
});

// 4.7 GET FILTERS
app.get('/api/filters/:childId', async (req, res) => {
  try {
    const { childId } = req.params;
    const filters = await db.getFiltersByChild(childId);

    res.status(200).json({
      success: true,
      filters: filters || { blocked_words: '', blocked_categories: '' }
    });
  } catch (error) {
    console.error('Error fetching filters:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch filters' });
  }
});

// 4.8 UPDATE FILTERS
app.post('/api/filters/update', async (req, res) => {
  try {
    const { childId, blockedWords, blockedCategories } = req.body;

    if (!childId) {
      return res.status(400).json({ success: false, message: 'Child ID is required' });
    }

    const success = await db.updateFilters(childId, blockedWords, blockedCategories);

    if (success) {
      res.status(200).json({ success: true, message: 'Filters updated successfully' });
    } else {
      res.status(500).json({ success: false, message: 'Failed to update filters' });
    }
  } catch (error) {
    console.error('Error updating filters:', error);
    res.status(500).json({ success: false, message: 'Failed to update filters' });
  }
});

// 4.9 VALIDATE PROMPT AGAINST CHILD FILTERS (Gemini-powered)
app.post('/api/story/validate-prompt', async (req, res) => {
  try {
    const { childId, prompt } = req.body;

    if (!childId || !prompt) {
      return res.status(400).json({ success: false, valid: true, message: 'Missing childId or prompt' });
    }

    console.log(`\n🛡️ Prompt Validation Request:`);
    console.log(`   Child ID: ${childId}`);
    console.log(`   Prompt: ${prompt}`);

    // Fetch child-specific filters
    const filters = await db.getFiltersByChild(childId);
    const blockedWords = filters && filters.blocked_words ? filters.blocked_words : '';
    const blockedCategories = filters && filters.blocked_categories ? filters.blocked_categories : '';

    console.log(`   Blocked Words: ${blockedWords || '(none)'}`);
    console.log(`   Blocked Categories: ${blockedCategories || '(none)'}`);

    // If no filters are set, allow the prompt through
    if (!blockedWords && !blockedCategories) {
      console.log(`   ✅ No filters set, prompt allowed`);
      return res.status(200).json({ success: true, valid: true });
    }

    // Use Gemini to evaluate the prompt against the filters
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const validationPrompt = `You are a content safety filter for a children's storytelling app called "Tale Toons".

A parent has set the following content restrictions for their child:
- Blocked words/topics: ${blockedWords || 'none'}
- Blocked categories: ${blockedCategories || 'none'}

The child has submitted the following story prompt:
"${prompt}"

Analyze whether this prompt violates or attempts to circumvent the parent's content restrictions.
Consider:
1. Direct mentions of blocked words/topics
2. Synonyms, related concepts, or euphemisms for blocked content
3. Attempts to describe blocked content indirectly
4. Context and intent — does the prompt try to create content related to blocked categories?

Respond with EXACTLY one of these two formats:
SAFE: [brief explanation]
BLOCKED: [brief explanation of which filter was violated and why]

Do NOT add any other text.`;

    const result = await model.generateContent(validationPrompt);
    const responseText = result.response.text().trim();

    console.log(`   Gemini response: ${responseText}`);

    if (responseText.startsWith('BLOCKED')) {
      const reason = responseText.replace('BLOCKED:', '').trim();
      console.log(`   ❌ Prompt BLOCKED: ${reason}`);

      // Get parent email to send notification
      const getChild = (id) => new Promise((resolve) => {
        db.db.get('SELECT parent_id, name FROM children WHERE child_id = ?', [id], (err, row) => resolve(row));
      });
      const child = await getChild(childId);

      if (child) {
        const getParent = (id) => new Promise((resolve) => {
          db.db.get('SELECT email, name FROM parents WHERE user_id = ?', [id], (err, row) => resolve(row));
        });
        const parent = await getParent(child.parent_id);

        if (parent && parent.email) {
          // Send alert email to parent
          await sendEmail(
            parent.email,
            'Tale Toons - Content Filter Alert ⚠️',
            `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <h2 style="color: #dc2626;">⚠️ Content Filter Alert</h2>
                <p>Dear ${parent.name || 'Parent'},</p>
                <p>Your child <strong>${child.name}</strong> attempted to generate a story that was blocked by your parental filters.</p>
                <div style="background: #fef2f2; border: 2px solid #dc2626; padding: 20px; border-radius: 10px; margin: 20px 0;">
                  <p style="margin: 0 0 10px 0;"><strong>Prompt submitted:</strong></p>
                  <p style="margin: 0 0 10px 0; color: #333; font-style: italic;">&quot;${prompt}&quot;</p>
                  <p style="margin: 0;"><strong>Reason blocked:</strong> ${reason}</p>
                </div>
                <p style="color: #666;">You can review and update your child's content filters in the Parent Dashboard.</p>
                <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
                <p style="text-align: center; color: #999; font-size: 12px;">© 2025 Tale Toons. All rights reserved.</p>
              </div>
            `
          );
          console.log(`   📧 Alert email sent to ${parent.email}`);
        }
      }

      return res.status(200).json({
        success: true,
        valid: false,
        message: `This story idea was blocked by your parental filters. ${reason}`,
        reason
      });
    }

    console.log(`   ✅ Prompt is SAFE`);
    return res.status(200).json({ success: true, valid: true });

  } catch (error) {
    console.error('Error validating prompt:', error);
    // On error, allow the prompt through (fail-open) to not block the user
    return res.status(200).json({ success: true, valid: true, message: 'Validation service unavailable, prompt allowed' });
  }
});

// 4B. RESET PASSWORD
app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const { email, newPassword } = req.body;

    console.log(`\n🔐 Password Reset Request:`);
    console.log(`   Email: ${email}`);
    console.log(`   New Password Length: ${newPassword ? newPassword.length : 0}`);

    if (!email || !newPassword) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    // Check if user exists
    const user = await db.getParentByEmail(email);
    if (!user) {
      console.log(`   User Found: NO`);
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    console.log(`   User Found: YES`);

    // Check if OTP was verified for this email
    const otpRecord = await db.getOTPByEmail(email);
    if (!otpRecord || !otpRecord.verified) {
      console.log(`   OTP Verified: NO`);
      return res.status(400).json({ success: false, message: 'Email not verified. Please verify your email with OTP first.' });
    }

    console.log(`   OTP Verified: YES`);

    // Hash the new password
    const hashedPassword = crypto.createHash('sha256').update(newPassword).digest('hex');

    // Update password using the exported updatePassword function
    const updated = await db.updatePassword(email, hashedPassword);
    if (updated) {
      console.log(`   Password Reset Success for: ${user.email}`);
      // Delete OTP after successful password reset
      db.deleteOTP(email);
      res.status(200).json({ success: true, message: 'Password reset successfully' });
    } else {
      res.status(500).json({ success: false, message: 'Failed to reset password' });
    }
  } catch (error) {
    console.error('Error during password reset:', error);
    res.status(500).json({ success: false, message: 'Password reset failed' });
  }
});

// 5. CHECK EMAIL VERIFICATION STATUS
app.get('/api/auth/check-verification/:email', async (req, res) => {
  try {
    const { email } = req.params;
    const otpRecord = await db.getOTPByEmail(email);

    if (!otpRecord) {
      return res.status(200).json({ verified: false, message: 'No verification found' });
    }

    res.status(200).json({
      verified: otpRecord.verified || false,
      expiresAt: otpRecord.expiresAt
    });
  } catch (error) {
    console.error('Error checking verification:', error);
    res.status(500).json({ success: false, message: 'Check failed' });
  }
});

// 6. RESEND OTP
app.post('/api/auth/resend-otp', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    // Delete old OTP
    await db.deleteOTP(email);

    // Generate new OTP
    const otp = generateOTP();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    const saved = await db.saveOTP(email, otp, expiresAt);
    if (!saved) {
      return res.status(500).json({ success: false, message: 'Failed to generate OTP' });
    }

    // Send email
    await sendEmail(
      email,
      'Tale Tones - New OTP Code',
      `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #0891b2;">New OTP Code</h2>
          <p>Your new One-Time Password (OTP) is:</p>
          <div style="background: #f0f9ff; border: 2px solid #0891b2; padding: 20px; border-radius: 10px; text-align: center; margin: 20px 0;">
            <h1 style="color: #0891b2; letter-spacing: 5px; margin: 0;">${otp}</h1>
          </div>
          <p style="color: #666;">This OTP will expire in 5 minutes.</p>
        </div>
      `
    );

    res.status(200).json({
      success: true,
      message: 'New OTP sent',
      otp: process.env.NODE_ENV === 'development' ? otp : undefined
    });
  } catch (error) {
    console.error('Error resending OTP:', error);
    res.status(500).json({ success: false, message: 'Failed to resend OTP' });
  }
});

// 7. DELETE ACCOUNT
app.delete('/api/auth/delete-account', async (req, res) => {
  try {
    const { email } = req.body;

    console.log(`\n🗑️ Delete Account Request:`);
    console.log(`   Email: ${email}`);

    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    // Check if user exists
    const user = await db.getParentByEmail(email);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    console.log(`   User Found: YES`);

    // Delete user from database
    db.db.run(
      'DELETE FROM parents WHERE email = ?',
      [email],
      (err) => {
        if (err) {
          console.error('Error deleting user:', err);
          return res.status(500).json({ success: false, message: 'Failed to delete account' });
        }

        // Also delete associated OTPs
        db.deleteOTP(email);

        console.log(`   Account Deleted: ${email}`);
        res.status(200).json({ success: true, message: 'Account deleted successfully' });
      }
    );
  } catch (error) {
    console.error('Error during account deletion:', error);
    res.status(500).json({ success: false, message: 'Account deletion failed' });
  }
});

// 8. UPDATE PROFILE
app.post('/api/auth/update-profile', async (req, res) => {
  try {
    const { email, name } = req.body;

    console.log(`\n👤 Update Profile Request:`);
    console.log(`   Email: ${email}`);
    console.log(`   Name: ${name}`);

    if (!email || !name) {
      return res.status(400).json({ success: false, message: 'Email and name are required' });
    }

    // Check if user exists
    const user = await db.getParentByEmail(email);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Update user name
    db.db.run(
      'UPDATE parents SET name = ?, updated_at = ? WHERE email = ?',
      [name, new Date().toISOString(), email],
      (err) => {
        if (err) {
          console.error('Error updating profile:', err);
          return res.status(500).json({ success: false, message: 'Failed to update profile' });
        }

        console.log(`   Profile Updated: ${email}`);
        res.status(200).json({ success: true, message: 'Profile updated successfully' });
      }
    );
  } catch (error) {
    console.error('Error during profile update:', error);
    res.status(500).json({ success: false, message: 'Profile update failed' });
  }
});

// 9. CHANGE PASSWORD
app.post('/api/auth/change-password', async (req, res) => {
  try {
    const { email, currentPassword, newPassword } = req.body;

    console.log(`\n🔑 Change Password Request:`);
    console.log(`   Email: ${email}`);

    if (!email || !currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }

    // Authenticate user with current password
    const user = await db.authenticateParent(email, currentPassword);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }

    console.log(`   Current Password: VERIFIED`);

    // Hash new password
    const crypto = require('crypto');
    const hashedPassword = crypto.createHash('sha256').update(newPassword).digest('hex');

    // Update password
    db.db.run(
      'UPDATE parents SET password = ?, updated_at = ? WHERE email = ?',
      [hashedPassword, new Date().toISOString(), email],
      (err) => {
        if (err) {
          console.error('Error changing password:', err);
          return res.status(500).json({ success: false, message: 'Failed to change password' });
        }

        console.log(`   Password Changed: ${email}`);
        res.status(200).json({ success: true, message: 'Password changed successfully' });
      }
    );
  } catch (error) {
    console.error('Error during password change:', error);
    res.status(500).json({ success: false, message: 'Password change failed' });
  }
});

// 10. UPDATE SETTINGS
app.post('/api/auth/update-settings', async (req, res) => {
  try {
    const { emailNotifications, storyNotifications } = req.body;

    console.log(`\n⚙️ Update Settings Request:`);
    console.log(`   Email Notifications: ${emailNotifications}`);
    console.log(`   Story Notifications: ${storyNotifications}`);

    // For now, just return success (settings can be stored in database later)
    res.status(200).json({ success: true, message: 'Settings updated successfully' });
  } catch (error) {
    console.error('Error during settings update:', error);
    res.status(500).json({ success: false, message: 'Settings update failed' });
  }
});

// 11. GENERATE STORY
app.post('/api/stories/generate', async (req, res) => {
  try {
    const { child_id, description, preferences } = req.body;

    console.log(`\n📖 Generate Story Request:`);
    console.log(`   Child ID: ${child_id}`);
    console.log(`   Description: ${description}`);

    if (!child_id || !description) {
      return res.status(400).json({ success: false, message: 'Child ID and description are required' });
    }

    // 1. Get Parent ID from Child ID (to fetch filters)
    // We need a helper to get parent from child, or we can just query the child table
    // For now, let's assume we can get the child details
    const getChild = (id) => {
      return new Promise((resolve) => {
        db.db.get('SELECT parent_id, name FROM children WHERE child_id = ?', [id], (err, row) => resolve(row));
      });
    };

    const child = await getChild(child_id);
    if (!child) {
      return res.status(404).json({ success: false, message: 'Child not found' });
    }

    // 2. Fetch Filters
    // 2. Fetch Filters
    const filters = await db.getFiltersByChild(child_id);
    const blockedWords = filters && filters.blocked_words ? filters.blocked_words.split(',').map(w => w.trim().toLowerCase()) : [];

    console.log(`   Filters: ${blockedWords.join(', ')}`);

    // 3. Pre-Filter Check
    const descriptionLower = description.toLowerCase();
    const foundBlockedWords = blockedWords.filter(word => descriptionLower.includes(word));

    if (foundBlockedWords.length > 0) {
      console.log(`   ❌ Blocked words found in description: ${foundBlockedWords.join(', ')}`);
      // User said "pass through the filter to the api calling". 
      // If it fails here, maybe we shouldn't generate?
      // "it should first pass through the filters table... then... to the api calling"
      // I'll block it here to save API costs/time.
      return res.status(400).json({
        success: false,
        message: 'Story description contains blocked content',
        blockedWords: foundBlockedWords
      });
    }

    // 4. Generate Story (Mock AI)
    console.log(`   🤖 Generating story...`);
    // Mocking AI generation
    const generatedTitle = `The Adventure of ${child.name} and the ${description.split(' ')[0] || 'Magic'}`;
    const generatedContent = `Once upon a time, ${child.name} went on a journey. ${description}. They had a great time! The End.`;

    // 5. Post-Filter Check
    const contentLower = generatedContent.toLowerCase();
    const foundBlockedWordsInContent = blockedWords.filter(word => contentLower.includes(word));

    let status = 'auto approved';
    if (foundBlockedWordsInContent.length > 0) {
      console.log(`   ⚠️ Blocked words found in generated content: ${foundBlockedWordsInContent.join(', ')}`);
      status = 'pending'; // or 'rejected'
    }

    // 6. Save Story
    // Note: createStory now requires parent_id
    const story = await db.createStory(child.parent_id, child_id, generatedTitle, generatedContent, status);

    if (!story) {
      return res.status(500).json({ success: false, message: 'Failed to save story' });
    }

    console.log(`   ✅ Story created: ${story.story_id} (${status})`);




    res.status(201).json({
      success: true,
      message: 'Story generated successfully',
      story
    });

  } catch (error) {
    console.error('Error generating story:', error);
    res.status(500).json({ success: false, message: 'Failed to generate story' });
  }
});



// 12. GET STORIES (BY PARENT)
app.get('/api/stories', async (req, res) => {
  try {
    const { userId } = req.query;

    if (!userId) {
      return res.status(400).json({ success: false, message: 'User ID is required' });
    }

    const stories = await db.getStories(userId);
    res.status(200).json({ success: true, stories });
  } catch (error) {
    console.error('Error fetching stories:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch stories' });
  }
});

// 12.5 CREATE STORY (MANUAL SAVE)
app.post('/api/stories', async (req, res) => {
  try {
    const { userId, childId, title, content, status, prompt, tone, ageGroup, characterSeed, storyId, episodeNumber, seriesId } = req.body;

    console.log(`\n💾 Save Story Request:`);
    console.log(`   User ID: ${userId}`);
    console.log(`   Child ID: ${childId || 'null'}`);
    console.log(`   Story ID (from AI): ${storyId || '(auto-generate)'}`);
    console.log(`   Title: ${title}`);
    console.log(`   Prompt: ${prompt || 'null'}`);
    console.log(`   Tone: ${tone || 'null'}`);
    console.log(`   Age Group: ${ageGroup || 'null'}`);
    console.log(`   Episode Number: ${episodeNumber || '1'}`);
    console.log(`   Series ID: ${seriesId || '(new series)'}`);
    console.log(`   Content Length: ${content ? content.length : 0}`);

    if (!userId || !title) {
      return res.status(400).json({ success: false, message: 'User ID and Title are required' });
    }

    const story = await db.createStory(userId, childId || null, title, content, status || 'draft', prompt, tone, ageGroup, characterSeed || null, storyId || null);

    if (story) {
      // Update episode_number and series_id if provided
      const effectiveSeriesId = seriesId || story.story_id; // If no series, use own ID as series root
      const effectiveEpisodeNumber = episodeNumber || 1;

      db.db.run(
        'UPDATE stories SET episode_number = ?, series_id = ? WHERE story_id = ?',
        [effectiveEpisodeNumber, effectiveSeriesId, story.story_id],
        (err) => {
          if (err) {
            console.error('Error updating episode info:', err);
          } else {
            console.log(`   📺 Episode ${effectiveEpisodeNumber} of series ${effectiveSeriesId}`);
          }
        }
      );

      console.log(`   ✅ Story saved: ${story.story_id}`);
      res.status(201).json({ success: true, story: { ...story, episode_number: effectiveEpisodeNumber, series_id: effectiveSeriesId }, storyId: story.story_id });
    } else {
      res.status(500).json({ success: false, message: 'Failed to save story' });
    }
  } catch (error) {
    console.error('Error saving story:', error);
    res.status(500).json({ success: false, message: 'Failed to save story' });
  }
});



// 13. GET STORY BY ID
app.get('/api/stories/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const story = await db.getStoryById(id);

    if (story) {
      res.status(200).json({ success: true, story });
    } else {
      res.status(404).json({ success: false, message: 'Story not found' });
    }
  } catch (error) {
    console.error('Error fetching story:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch story' });
  }
});

// 13.5 GET EPISODES BY SERIES
app.get('/api/episodes/:seriesId', async (req, res) => {
  try {
    const { seriesId } = req.params;
    const episodes = await db.getEpisodesBySeries(seriesId);
    res.status(200).json({ success: true, episodes });
  } catch (error) {
    console.error('Error fetching episodes:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch episodes' });
  }
});



// 14. RECORD PROGRESS
app.post('/api/progress', async (req, res) => {
  try {
    const { childId, storyId, completionPercentage } = req.body;

    if (!childId || !storyId) {
      return res.status(400).json({ success: false, message: 'Child ID and Story ID are required' });
    }

    const success = await db.recordProgress(childId, storyId, completionPercentage || 0);

    if (success) {
      res.status(200).json({ success: true, message: 'Progress recorded' });
    } else {
      res.status(500).json({ success: false, message: 'Failed to record progress' });
    }
  } catch (error) {
    console.error('Error recording progress:', error);
    res.status(500).json({ success: false, message: 'Failed to record progress' });
  }
});

// 15. GET CHILD PROGRESS
app.get('/api/progress/:childId', async (req, res) => {
  try {
    const { childId } = req.params;
    const progress = await db.getChildProgress(childId);
    res.status(200).json({ success: true, progress });
  } catch (error) {
    console.error('Error fetching progress:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch progress' });
  }
});

// 16. GET ANALYTICS
app.get('/api/analytics', async (req, res) => {
  try {
    const { userId } = req.query;

    if (!userId) {
      return res.status(400).json({ success: false, message: 'User ID is required' });
    }

    const analytics = await db.getAnalytics(userId);
    res.status(200).json({ success: true, analytics });
  } catch (error) {
    console.error('Error fetching analytics:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch analytics' });
  }
});

// ==================== DATABASE ROUTES ====================

// Get all users (for debugging)
app.get('/api/debug/users', async (req, res) => {
  try {
    const users = await db.getAllParents();
    res.status(200).json({ success: true, users });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch users' });
  }
});

// Clear database (for debugging)
app.post('/api/debug/clear-database', async (req, res) => {
  try {
    await db.clearDatabase();
    res.status(200).json({ success: true, message: 'Database cleared' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to clear database' });
  }
});

// ==================== SERVER START ====================

const PORT = process.env.PORT || 5000;

// Fallback route for SPA - serve index.html for any unmatched routes (for production)
app.use((req, res) => {
  res.sendFile(path.join(__dirname, '../build', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n✅ Tale Toons Server Running on http://localhost:${PORT}`);
  console.log('📧 Email notifications will be shown in console (development mode)');
  console.log('🔐 Database: SQLite\n');
});

module.exports = app;
