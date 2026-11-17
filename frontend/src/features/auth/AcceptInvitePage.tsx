import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { orgService } from '../../services/orgService';
import { useAuthStore } from '../../stores/authStore';
import { useTenantStore } from '../../stores/tenantStore';
import { Button } from '../../components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../../components/ui/card';
import { Building2, CheckCircle2, AlertCircle, ArrowRight, LogIn, UserPlus } from 'lucide-react';

export const AcceptInvitePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();

  const { user, isAuthenticated, logout } = useAuthStore();
  const { setOrganizations, setActiveOrganization } = useTenantStore();

  const [inviteInfo, setInviteInfo] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError('No invitation token provided.');
      setIsLoading(false);
      return;
    }

    orgService
      .getInvitationInfo(token)
      .then((data) => {
        setInviteInfo(data);
      })
      .catch((err) => {
        setError(err.response?.data?.detail || 'This invitation is invalid or has expired.');
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [token]);

  const handleAccept = async () => {
    if (!token) return;
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await orgService.acceptInvitation(token);
      setSuccessMessage(res.message || 'You have successfully joined the organization!');
      if (res.organization) {
        setActiveOrganization(res.organization);
        const orgs = await orgService.getOrganizations();
        setOrganizations(orgs);
      }
      setTimeout(() => {
        navigate('/');
      }, 1500);
    } catch (err: any) {
      setError(err.response?.data?.detail || err.response?.data?.message || 'Failed to accept invitation.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogoutAndSwitch = () => {
    logout();
    navigate(`/login?redirect=/invite/accept?token=${token}&email=${encodeURIComponent(inviteInfo?.email || '')}`);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  const isEmailMatching = user && inviteInfo && user.email.toLowerCase() === inviteInfo.email.toLowerCase();

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <Card className="max-w-md w-full shadow-lg border-slate-200 dark:border-slate-800">
        <CardHeader className="text-center pb-2">
          <div className="w-12 h-12 bg-blue-100 dark:bg-blue-950/60 text-blue-600 rounded-xl mx-auto flex items-center justify-center mb-2">
            <Building2 className="w-6 h-6" />
          </div>
          <CardTitle className="text-xl font-bold text-slate-900 dark:text-white">
            Organization Invitation
          </CardTitle>
          <CardDescription>
            {inviteInfo
              ? `You have been invited to join ${inviteInfo.organization_name}`
              : 'Join team workspace'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 pt-4">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-lg flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 rounded-lg flex items-start gap-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMessage} Redirecting to your workspace...</span>
            </div>
          )}

          {inviteInfo && !successMessage && (
            <div className="bg-slate-50 dark:bg-slate-900 rounded-lg p-4 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-200/60 dark:border-slate-800">
                <span className="text-slate-500">Organization:</span>
                <span className="font-semibold text-slate-900 dark:text-white">{inviteInfo.organization_name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/60 dark:border-slate-800">
                <span className="text-slate-500">Invited Email:</span>
                <span className="font-semibold text-slate-900 dark:text-white">{inviteInfo.email}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/60 dark:border-slate-800">
                <span className="text-slate-500">Assigned Role:</span>
                <span className="font-semibold text-blue-600 dark:text-blue-400">{inviteInfo.role}</span>
              </div>
              {inviteInfo.invited_by_name && (
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Invited By:</span>
                  <span className="text-slate-700 dark:text-slate-300">{inviteInfo.invited_by_name}</span>
                </div>
              )}
            </div>
          )}

          {/* Logged in with matching email */}
          {isAuthenticated && isEmailMatching && !successMessage && (
            <div className="pt-2">
              <Button
                className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                onClick={handleAccept}
                isLoading={isSubmitting}
              >
                Accept & Join Organization
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </div>
          )}

          {/* Logged in with different email */}
          {isAuthenticated && !isEmailMatching && !successMessage && (
            <div className="space-y-3 pt-2">
              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 rounded-lg text-xs text-amber-800 dark:text-amber-300">
                You are currently signed in as <strong>{user?.email}</strong>. This invitation was sent to{' '}
                <strong>{inviteInfo?.email}</strong>.
              </div>
              <Button
                variant="outline"
                className="w-full text-xs"
                onClick={handleLogoutAndSwitch}
              >
                Log Out & Sign In as {inviteInfo?.email}
              </Button>
            </div>
          )}

          {/* Not logged in */}
          {!isAuthenticated && !successMessage && (
            <div className="space-y-2 pt-2">
              <Link
                to={`/login?redirect=/invite/accept?token=${token}&email=${encodeURIComponent(inviteInfo?.email || '')}`}
              >
                <Button className="w-full mb-2 bg-blue-600 hover:bg-blue-700 text-white">
                  <LogIn className="w-4 h-4 mr-2" />
                  Sign In to Accept
                </Button>
              </Link>
              <Link
                to={`/register?redirect=/invite/accept?token=${token}&email=${encodeURIComponent(inviteInfo?.email || '')}`}
              >
                <Button variant="outline" className="w-full">
                  <UserPlus className="w-4 h-4 mr-2" />
                  Create New Account
                </Button>
              </Link>
            </div>
          )}
        </CardContent>

        <CardFooter className="justify-center border-t border-slate-100 dark:border-slate-800 pt-3">
          <Link to="/" className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
            Return to Jira Clone
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
};
