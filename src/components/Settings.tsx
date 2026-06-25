import React from 'react';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Settings, Bell, Shield, Eye } from 'lucide-react';
import { toast } from 'sonner';

interface SettingsProps {
  onNavigate: (page: string) => void;
}

export const Settings: React.FC<SettingsProps> = ({ onNavigate }) => {
  const [emailNotifications, setEmailNotifications] = React.useState(true);
  const [storyNotifications, setStoryNotifications] = React.useState(true);
  const [isLoading, setIsLoading] = React.useState(false);

  const handleSaveSettings = async () => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/auth/update-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emailNotifications,
          storyNotifications
        })
      });

      const data = await response.json();
      if (data.success) {
        toast.success('Settings saved successfully');
      } else {
        toast.error(data.message || 'Failed to save settings');
      }
    } catch (error) {
      toast.error('Failed to save settings. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-cyan-50 via-orange-50 to-pink-50 py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="mb-8">
          <h1 className="text-4xl font-bold bg-gradient-to-r from-cyan-600 to-pink-500 bg-clip-text text-transparent mb-2">
            Settings
          </h1>
          <p className="text-gray-600">Manage your account preferences and notifications</p>
        </div>

        <div className="space-y-6">
          {/* Notifications Settings */}
          <Card className="shadow-xl border-0">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Bell className="h-5 w-5" />
                <span>Notifications</span>
              </CardTitle>
              <CardDescription>
                Control how you receive updates
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                <div>
                  <p className="font-medium text-gray-900">Email Notifications</p>
                  <p className="text-sm text-gray-600">Receive updates via email</p>
                </div>
                <input
                  type="checkbox"
                  checked={emailNotifications}
                  onChange={(e) => setEmailNotifications(e.target.checked)}
                  className="w-5 h-5 rounded"
                />
              </div>
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                <div>
                  <p className="font-medium text-gray-900">Story Notifications</p>
                  <p className="text-sm text-gray-600">Get notified about new story features</p>
                </div>
                <input
                  type="checkbox"
                  checked={storyNotifications}
                  onChange={(e) => setStoryNotifications(e.target.checked)}
                  className="w-5 h-5 rounded"
                />
              </div>
            </CardContent>
          </Card>

          {/* Privacy Settings */}
          <Card className="shadow-xl border-0">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Shield className="h-5 w-5" />
                <span>Privacy & Security</span>
              </CardTitle>
              <CardDescription>
                Manage your privacy settings
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                <div>
                  <p className="font-medium text-gray-900">Profile Visibility</p>
                  <p className="text-sm text-gray-600">Your profile is private</p>
                </div>
                <Eye className="h-5 w-5 text-gray-400" />
              </div>
              <div className="text-xs text-gray-500 p-3 bg-blue-50 rounded-xl">
                Your account information is encrypted and secure. Learn more about our privacy policy.
              </div>
            </CardContent>
          </Card>

          {/* Save Button */}
          <div className="flex gap-4">
            <Button
              onClick={handleSaveSettings}
              className="flex-1 bg-gradient-to-r from-cyan-500 to-cyan-600 hover:from-cyan-600 hover:to-cyan-700 text-white rounded-xl h-12"
              disabled={isLoading}
            >
              {isLoading ? 'Saving...' : 'Save Settings'}
            </Button>
            <Button
              variant="outline"
              className="flex-1 rounded-xl h-12"
              onClick={() => onNavigate('home')}
            >
              Cancel
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
