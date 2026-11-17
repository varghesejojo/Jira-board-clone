import React, { useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { authService } from '../../services/authService';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../../components/ui/card';
import { User, Lock, CheckCircle2, AlertCircle } from 'lucide-react';

export const ProfilePage: React.FC = () => {
  const { user, setUser } = useAuthStore();

  const [firstName, setFirstName] = useState(user?.first_name || '');
  const [lastName, setLastName] = useState(user?.last_name || '');
  const [jobTitle, setJobTitle] = useState(user?.job_title || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [phone, setPhone] = useState(user?.phone_number || '');
  const [isUpdating, setIsUpdating] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Change password state
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPass, setIsChangingPass] = useState(false);
  const [passMsg, setPassMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdating(true);
    setProfileMsg(null);

    try {
      const res = await authService.updateProfile({
        first_name: firstName,
        last_name: lastName,
        job_title: jobTitle,
        department,
        phone_number: phone,
      });
      setUser(res.user);
      setProfileMsg({ text: 'Profile updated successfully.', type: 'success' });
    } catch (err: any) {
      setProfileMsg({ text: 'Failed to update profile.', type: 'error' });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);

    if (newPassword !== confirmPassword) {
      setPassMsg({ text: 'New passwords do not match.', type: 'error' });
      return;
    }

    setIsChangingPass(true);
    try {
      await authService.changePassword({
        old_password: oldPassword,
        new_password: newPassword,
      });
      setPassMsg({ text: 'Password changed successfully.', type: 'success' });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      const msg = err.response?.data?.errors?.old_password || err.response?.data?.message || 'Failed to change password.';
      setPassMsg({ text: typeof msg === 'string' ? msg : 'Error changing password', type: 'error' });
    } finally {
      setIsChangingPass(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
          <User className="w-6 h-6 text-blue-600" />
          My Profile & Security
        </h1>
        <p className="text-sm text-slate-500 mt-1">Manage your personal credentials, contact information, and password.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Profile Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">Personal Information</CardTitle>
            <CardDescription>Update your public collaborator details.</CardDescription>
          </CardHeader>

          <form onSubmit={handleUpdateProfile}>
            <CardContent className="space-y-4">
              {profileMsg && (
                <div className={`p-3 rounded-lg text-xs flex items-center gap-2 ${profileMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
                  {profileMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{profileMsg.text}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="prof-first">First Name</Label>
                  <Input id="prof-first" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="prof-last">Last Name</Label>
                  <Input id="prof-last" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="prof-email">Email (Immutable)</Label>
                <Input id="prof-email" value={user?.email || ''} disabled className="opacity-75 bg-slate-50 dark:bg-slate-800" />
              </div>

              <div className="space-y-1">
                <Label htmlFor="prof-title">Job Title</Label>
                <Input id="prof-title" placeholder="e.g. Lead Software Architect" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
              </div>

              <div className="space-y-1">
                <Label htmlFor="prof-phone">Phone Number</Label>
                <Input id="prof-phone" placeholder="+1 (555) 000-0000" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>

              <div className="space-y-1">
                <Label htmlFor="prof-dept">Department</Label>
                <Input id="prof-dept" placeholder="e.g. Engineering" value={department} onChange={(e) => setDepartment(e.target.value)} />
              </div>
            </CardContent>

            <CardFooter>
              <Button type="submit" isLoading={isUpdating}>
                Save Changes
              </Button>
            </CardFooter>
          </form>
        </Card>

        {/* Change Password Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-500" />
              Change Password
            </CardTitle>
            <CardDescription>Ensure your account is protected with a strong password.</CardDescription>
          </CardHeader>

          <form onSubmit={handleChangePassword}>
            <CardContent className="space-y-4">
              {passMsg && (
                <div className={`p-3 rounded-lg text-xs flex items-center gap-2 ${passMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
                  {passMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{passMsg.text}</span>
                </div>
              )}

              <div className="space-y-1">
                <Label htmlFor="old-pass">Current Password</Label>
                <Input id="old-pass" type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} required />
              </div>

              <div className="space-y-1">
                <Label htmlFor="new-pass">New Password (min 8 chars)</Label>
                <Input id="new-pass" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} />
              </div>

              <div className="space-y-1">
                <Label htmlFor="conf-pass">Confirm New Password</Label>
                <Input id="conf-pass" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} />
              </div>
            </CardContent>

            <CardFooter>
              <Button type="submit" variant="secondary" isLoading={isChangingPass}>
                Update Password
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
};
