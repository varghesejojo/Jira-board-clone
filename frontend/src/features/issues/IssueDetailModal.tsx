import React, { useState, useEffect } from 'react';
import { issueService } from '../../services/issueService';
import { workflowService } from '../../services/workflowService';
import { projectService } from '../../services/projectService';
import { useAuthStore } from '../../stores/authStore';
import {
  Issue,
  WorkflowStatus,
  IssuePriority,
  IssueComment,
  IssueHistory,
  IssueWorklog,
  IssueAttachment,
  IssueLink,
} from '../../types/issue';
import { ProjectMembership } from '../../types/project';
import { renderIssueTypeIcon, renderPriorityIcon } from '../../utils/issueIcons';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Badge } from '../../components/ui/badge';
import {
  X,
  Trash2,
  Clock,
  MessageSquare,
  History,
  Send,
  Copy,
  Check,
  Paperclip,
  Link2,
  Pencil,
} from 'lucide-react';

interface IssueDetailModalProps {
  issueId: string | null;
  onClose: () => void;
  onUpdated?: (issue: Issue) => void;
  onDeleted?: (issueId: string) => void;
}

export const IssueDetailModal: React.FC<IssueDetailModalProps> = ({
  issueId,
  onClose,
  onUpdated,
  onDeleted,
}) => {
  const { user } = useAuthStore();

  const [issue, setIssue] = useState<Issue | null>(null);
  const [statuses, setStatuses] = useState<WorkflowStatus[]>([]);
  const [members, setMembers] = useState<ProjectMembership[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Editable fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [storyPoints, setStoryPoints] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>('');

  // Subtasks
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [isAddingSubtask, setIsAddingSubtask] = useState(false);

  // Tabs
  const [activeTab, setActiveTab] = useState<'comments' | 'history' | 'worklogs'>('comments');
  const [comments, setComments] = useState<IssueComment[]>([]);
  const [history, setHistory] = useState<IssueHistory[]>([]);
  const [worklogs, setWorklogs] = useState<IssueWorklog[]>([]);
  const [attachments, setAttachments] = useState<IssueAttachment[]>([]);
  const [links, setLinks] = useState<IssueLink[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [linkTargetKey, setLinkTargetKey] = useState('');
  const [linkType, setLinkType] = useState('RELATES_TO');
  const [isUploading, setIsUploading] = useState(false);
  const [isLinking, setIsLinking] = useState(false);

  // Worklog modal state
  const [isLogWorkOpen, setIsLogWorkOpen] = useState(false);
  const [workTimeHours, setWorkTimeHours] = useState('');
  const [workDesc, setWorkDesc] = useState('');
  const [isLoggingWork, setIsLoggingWork] = useState(false);

  const [copiedKey, setCopiedKey] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fetchIssueDetails = async () => {
    if (!issueId) return;
    setIsLoading(true);
    try {
      const data = await issueService.getIssue(issueId);
      setIssue(data);
      setTitle(data.title);
      setDescription(data.description || '');
      setStoryPoints(data.story_points ? String(data.story_points) : '');
      setDueDate(data.due_date || '');

      const [statusList, memberList, comms, hist, wls, issueLinks] = await Promise.all([
        workflowService.getWorkflowStatuses(data.project),
        projectService.getMembers(data.project),
        issueService.getComments(data.id),
        issueService.getHistory(data.id),
        issueService.getWorklogs(data.id),
        issueService.getLinks(data.id),
      ]);

      setStatuses(statusList);
      setMembers(memberList);
      setComments(comms);
      setHistory(hist);
      setWorklogs(wls);
      setAttachments(data.attachments || []);
      setLinks(issueLinks);
    } catch (e) {
      console.error('Failed to load issue details', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (issueId) {
      fetchIssueDetails();
    }
  }, [issueId]);

  if (!issueId || (!issue && !isLoading)) return null;

  const handleUpdate = async (patch: Partial<any>) => {
    if (!issue) return;
    try {
      const res = await issueService.updateIssue(issue.id, patch);
      setIssue(res.issue);
      if (patch.title !== undefined) setTitle(res.issue.title);
      if (patch.description !== undefined) {
        setDescription(res.issue.description);
        setIsEditingDesc(false);
      }
      if (patch.story_points !== undefined) {
        setStoryPoints(res.issue.story_points ? String(res.issue.story_points) : '');
      }
      if (patch.due_date !== undefined) setDueDate(res.issue.due_date || '');

      // Refresh history
      issueService.getHistory(issue.id).then(setHistory);

      if (onUpdated) onUpdated(res.issue);
    } catch (err: any) {
      setMessage({ text: 'Failed to update issue attribute.', type: 'error' });
    }
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue || !newSubtaskTitle.trim()) return;
    setIsAddingSubtask(true);
    try {
      await issueService.createIssue({
        project_id: issue.project,
        title: newSubtaskTitle.trim(),
        issue_type: 'SUBTASK',
        parent_id: issue.id,
      });
      setNewSubtaskTitle('');
      fetchIssueDetails();
    } catch (err) {
      setMessage({ text: 'Failed to add subtask.', type: 'error' });
    } finally {
      setIsAddingSubtask(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue || !newComment.trim()) return;
    setIsPostingComment(true);
    try {
      const res = await issueService.addComment(issue.id, newComment.trim());
      setComments([...comments, res.comment]);
      setNewComment('');
      issueService.getHistory(issue.id).then(setHistory);
    } catch (err) {
      setMessage({ text: 'Failed to post comment.', type: 'error' });
    } finally {
      setIsPostingComment(false);
    }
  };

  const handleSaveComment = async (commentId: string) => {
    if (!issue || !editingCommentText.trim()) return;
    try {
      const res = await issueService.updateComment(issue.id, commentId, editingCommentText.trim());
      setComments(comments.map((c) => (c.id === commentId ? res.comment : c)));
      setEditingCommentId(null);
      setEditingCommentText('');
    } catch {
      setMessage({ text: 'Failed to update comment.', type: 'error' });
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!issue) return;
    if (!confirm('Delete this comment?')) return;
    try {
      await issueService.deleteComment(issue.id, commentId);
      setComments(comments.filter((c) => c.id !== commentId));
    } catch {
      setMessage({ text: 'Failed to delete comment.', type: 'error' });
    }
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!issue || !e.target.files?.[0]) return;
    setIsUploading(true);
    try {
      const res = await issueService.uploadAttachment(issue.id, e.target.files[0]);
      setAttachments([res.attachment, ...attachments]);
      issueService.getHistory(issue.id).then(setHistory);
    } catch (err: any) {
      setMessage({
        text: err.response?.data?.detail || 'Failed to upload attachment.',
        type: 'error',
      });
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue || !linkTargetKey.trim()) return;
    setIsLinking(true);
    try {
      const results = await issueService.getIssues({
        project: issue.project,
        search: linkTargetKey.trim(),
      });
      const target =
        results.find((i) => i.key.toLowerCase() === linkTargetKey.trim().toLowerCase()) ||
        results[0];
      if (!target) {
        setMessage({ text: `Issue ${linkTargetKey} not found in this project.`, type: 'error' });
        return;
      }
      const res = await issueService.createLink(issue.id, {
        target_issue_id: target.id,
        link_type: linkType,
      });
      setLinks([...links, res.link]);
      setLinkTargetKey('');
      issueService.getHistory(issue.id).then(setHistory);
    } catch (err: any) {
      setMessage({
        text: err.response?.data?.detail || 'Failed to create link.',
        type: 'error',
      });
    } finally {
      setIsLinking(false);
    }
  };

  const handleLogWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue || !workTimeHours) return;
    setIsLoggingWork(true);
    try {
      const minutes = Math.round(parseFloat(workTimeHours) * 60);
      const res = await issueService.logWork(issue.id, {
        time_spent_minutes: minutes,
        description: workDesc,
      });
      setWorklogs([res.worklog, ...worklogs]);
      setIssue({ ...issue, logged_minutes: issue.logged_minutes + minutes });
      setIsLogWorkOpen(false);
      setWorkTimeHours('');
      setWorkDesc('');
      issueService.getHistory(issue.id).then(setHistory);
    } catch (err) {
      setMessage({ text: 'Failed to log work.', type: 'error' });
    } finally {
      setIsLoggingWork(false);
    }
  };

  const handleDeleteIssue = async () => {
    if (!issue) return;
    if (!confirm(`Are you sure you want to delete ${issue.key}? This action cannot be undone.`)) return;

    try {
      await issueService.deleteIssue(issue.id);
      if (onDeleted) onDeleted(issue.id);
      onClose();
    } catch (err) {
      setMessage({ text: 'Failed to delete issue.', type: 'error' });
    }
  };

  const copyIssueKey = () => {
    if (!issue) return;
    navigator.clipboard.writeText(issue.key);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 md:p-6 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-4xl w-full my-auto flex flex-col max-h-[92vh] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Top Dialog Bar */}
        <div className="h-14 px-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <span className="flex items-center gap-1.5 font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
              {renderIssueTypeIcon(issue?.issue_type || 'TASK', 'w-3.5 h-3.5')}
              {issue?.key}
            </span>

            <button
              onClick={copyIssueKey}
              className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
              title="Copy issue key"
            >
              {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDeleteIssue}
              className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
              title="Delete issue"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {message && (
          <div className={`px-6 py-2 text-xs flex items-center justify-between ${message.type === 'success' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>
            <span>{message.text}</span>
            <button onClick={() => setMessage(null)}><X className="w-3.5 h-3.5" /></button>
          </div>
        )}

        {/* Content Body */}
        {isLoading ? (
          <div className="p-16 flex flex-col items-center justify-center gap-3">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs text-slate-500 font-medium">Loading issue details...</span>
          </div>
        ) : issue ? (
          <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-800">
            {/* Left Column: Title, Description, Subtasks, Activity */}
            <div className="md:col-span-2 p-6 space-y-6">
              {/* Title Input */}
              <div>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={() => {
                    if (title !== issue.title) handleUpdate({ title });
                  }}
                  className="w-full text-xl font-bold text-slate-900 dark:text-white bg-transparent border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-500 border rounded-lg px-2 py-1 transition-all focus:outline-none"
                />
              </div>

              {/* Description Block */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                  Description
                </span>
                {isEditingDesc ? (
                  <div className="space-y-2">
                    <textarea
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full text-xs rounded-lg border border-input bg-transparent p-3 focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => setIsEditingDesc(false)}>
                        Cancel
                      </Button>
                      <Button size="sm" onClick={() => handleUpdate({ description })}>
                        Save Description
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => setIsEditingDesc(true)}
                    className="p-3 rounded-lg border border-transparent hover:border-slate-200 dark:hover:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/40 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap cursor-pointer min-h-[60px]"
                  >
                    {description || <span className="text-slate-400 italic">Add a description...</span>}
                  </div>
                )}
              </div>

              {/* Sub-tasks Section */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Sub-tasks ({issue.subtasks?.length || 0})
                  </span>
                </div>

                <div className="space-y-1.5">
                  {issue.subtasks?.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        {renderIssueTypeIcon('SUBTASK', 'w-3.5 h-3.5')}
                        <span className="font-mono font-semibold text-blue-600">{sub.key}</span>
                        <span className="text-slate-800 dark:text-slate-200">{sub.title}</span>
                      </div>
                      <Badge variant="secondary" className="text-[10px]">
                        {sub.status?.name || 'To Do'}
                      </Badge>
                    </div>
                  ))}

                  <form onSubmit={handleAddSubtask} className="flex items-center gap-2 mt-2">
                    <Input
                      placeholder="What needs to be done? (press Enter to add sub-task)"
                      value={newSubtaskTitle}
                      onChange={(e) => setNewSubtaskTitle(e.target.value)}
                      className="text-xs h-8"
                    />
                    <Button type="submit" size="sm" isLoading={isAddingSubtask} className="h-8 shrink-0">
                      Add
                    </Button>
                  </form>
                </div>
              </div>

              {/* Attachments */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5" />
                    Attachments ({attachments.length})
                  </span>
                  <label className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer">
                    {isUploading ? 'Uploading…' : 'Upload file'}
                    <input
                      type="file"
                      className="hidden"
                      disabled={isUploading}
                      onChange={handleUploadAttachment}
                    />
                  </label>
                </div>
                <div className="space-y-1.5">
                  {attachments.map((att) => (
                    <a
                      key={att.id}
                      href={att.file_url || att.file}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-xs hover:border-blue-300"
                    >
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {att.file_name}
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0 ml-2">
                        {Math.round(att.file_size / 1024)} KB
                      </span>
                    </a>
                  ))}
                  {attachments.length === 0 && (
                    <p className="text-xs text-slate-400 italic">No attachments yet.</p>
                  )}
                </div>
              </div>

              {/* Linked issues */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5" />
                  Linked issues ({links.length})
                </span>
                <div className="space-y-1.5">
                  {links.map((lnk) => (
                    <div
                      key={lnk.id}
                      className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge variant="secondary" className="text-[10px] shrink-0">
                          {lnk.link_type.replace(/_/g, ' ')}
                        </Badge>
                        <span className="font-mono font-semibold text-blue-600">{lnk.target_key}</span>
                        <span className="text-slate-700 dark:text-slate-300 truncate">
                          {lnk.target_title}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleCreateLink} className="flex flex-wrap items-center gap-2 mt-1">
                  <select
                    value={linkType}
                    onChange={(e) => setLinkType(e.target.value)}
                    className="h-8 text-xs rounded-md border border-input bg-transparent px-2"
                  >
                    <option value="RELATES_TO">Relates to</option>
                    <option value="BLOCKS">Blocks</option>
                    <option value="IS_BLOCKED_BY">Is blocked by</option>
                    <option value="DUPLICATES">Duplicates</option>
                    <option value="IS_DUPLICATED_BY">Is duplicated by</option>
                  </select>
                  <Input
                    placeholder="Target issue key (e.g. MOB-2)"
                    value={linkTargetKey}
                    onChange={(e) => setLinkTargetKey(e.target.value)}
                    className="text-xs h-8 flex-1 min-w-[140px]"
                  />
                  <Button type="submit" size="sm" className="h-8" isLoading={isLinking}>
                    Link
                  </Button>
                </form>
              </div>

              {/* Activity Section (Comments / History / Worklogs) */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                {/* Tab buttons */}
                <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                  <button
                    onClick={() => setActiveTab('comments')}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      activeTab === 'comments'
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Comments ({comments.length})
                  </button>
                  <button
                    onClick={() => setActiveTab('history')}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      activeTab === 'history'
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <History className="w-3.5 h-3.5" />
                    History ({history.length})
                  </button>
                  <button
                    onClick={() => setActiveTab('worklogs')}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      activeTab === 'worklogs'
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Worklogs ({worklogs.length})
                  </button>
                </div>

                {/* Tab: Comments */}
                {activeTab === 'comments' && (
                  <div className="space-y-3">
                    <form onSubmit={handlePostComment} className="flex gap-2">
                      <div className="w-7 h-7 rounded-full bg-blue-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                        {user?.first_name?.[0]?.toUpperCase() || user?.email[0].toUpperCase()}
                      </div>
                      <div className="flex-1 space-y-2">
                        <textarea
                          rows={2}
                          placeholder="Add a comment... (use @username to mention collaborators)"
                          value={newComment}
                          onChange={(e) => setNewComment(e.target.value)}
                          className="w-full text-xs rounded-lg border border-input bg-transparent p-2.5 focus:outline-none focus:ring-1 focus:ring-ring"
                        />
                        <div className="flex justify-end">
                          <Button type="submit" size="sm" isLoading={isPostingComment}>
                            <Send className="w-3.5 h-3.5 mr-1.5" />
                            Comment
                          </Button>
                        </div>
                      </div>
                    </form>

                    <div className="space-y-3 mt-4">
                      {comments.map((comm) => (
                        <div key={comm.id} className="flex gap-2.5 text-xs">
                          <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-700 font-bold text-[10px] flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0 mt-0.5">
                            {comm.author.first_name?.[0]?.toUpperCase() || comm.author.email[0].toUpperCase()}
                          </div>
                          <div className="flex-1 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                            <div className="flex items-center justify-between mb-1 gap-2">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {comm.author.full_name || comm.author.username}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[10px] text-slate-400">
                                  {new Date(comm.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                                {user?.id === comm.author.id && (
                                  <>
                                    <button
                                      type="button"
                                      className="text-slate-400 hover:text-blue-600"
                                      onClick={() => {
                                        setEditingCommentId(comm.id);
                                        setEditingCommentText(comm.content);
                                      }}
                                      title="Edit comment"
                                    >
                                      <Pencil className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      className="text-slate-400 hover:text-red-600"
                                      onClick={() => handleDeleteComment(comm.id)}
                                      title="Delete comment"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                            {editingCommentId === comm.id ? (
                              <div className="space-y-2">
                                <textarea
                                  rows={2}
                                  value={editingCommentText}
                                  onChange={(e) => setEditingCommentText(e.target.value)}
                                  className="w-full text-xs rounded-lg border border-input bg-transparent p-2 focus:outline-none focus:ring-1 focus:ring-ring"
                                />
                                <div className="flex justify-end gap-2">
                                  <Button size="sm" variant="outline" onClick={() => setEditingCommentId(null)}>
                                    Cancel
                                  </Button>
                                  <Button size="sm" onClick={() => handleSaveComment(comm.id)}>
                                    Save
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{comm.content}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tab: History */}
                {activeTab === 'history' && (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {history.map((hist) => (
                      <div key={hist.id} className="p-2.5 rounded-lg bg-slate-50/60 dark:bg-slate-800/30 border border-slate-100 dark:border-slate-800 text-xs flex items-center justify-between">
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {hist.actor?.full_name || 'System'}
                          </span>{' '}
                          <span className="text-slate-500">updated</span>{' '}
                          <span className="font-mono text-blue-600 font-semibold">{hist.field_name}</span>
                          {hist.old_value && (
                            <span className="text-slate-400"> from '{hist.old_value}'</span>
                          )}
                          {hist.new_value && (
                            <span className="text-emerald-600 font-medium"> to '{hist.new_value}'</span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {new Date(hist.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Tab: Worklogs */}
                {activeTab === 'worklogs' && (
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-500">
                        Total Logged: <strong>{Math.round((issue.logged_minutes / 60) * 10) / 10}h</strong>
                      </span>
                      <Button size="sm" variant="outline" onClick={() => setIsLogWorkOpen(true)}>
                        <Clock className="w-3.5 h-3.5 mr-1.5" />
                        Log Time
                      </Button>
                    </div>

                    <div className="space-y-2">
                      {worklogs.map((wl) => (
                        <div key={wl.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-xs flex items-center justify-between">
                          <div>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {wl.author.full_name || wl.author.username}
                            </span>
                            <span className="text-slate-500"> logged </span>
                            <strong className="text-blue-600">{wl.time_spent_minutes}m</strong>
                            {wl.description && <span className="text-slate-400"> - "{wl.description}"</span>}
                          </div>
                          <span className="text-[10px] text-slate-400">
                            {new Date(wl.started_at).toLocaleDateString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Status & Issue Attributes */}
            <div className="p-6 space-y-5 bg-slate-50/30 dark:bg-slate-900/30">
              {/* Status Selector */}
              <div className="space-y-1.5">
                <Label>Status</Label>
                <select
                  value={issue.status?.id}
                  onChange={(e) => handleUpdate({ status_id: e.target.value })}
                  className="w-full text-xs font-bold uppercase rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white shadow-sm"
                >
                  {statuses.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Assignee */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Assignee</Label>
                  {user && issue.assignee?.id !== user.id && (
                    <button
                      type="button"
                      onClick={() => handleUpdate({ assignee_id: user.id })}
                      className="text-[11px] text-blue-600 hover:underline"
                    >
                      Assign to me
                    </button>
                  )}
                </div>
                <select
                  value={issue.assignee?.id || ''}
                  onChange={(e) => handleUpdate({ assignee_id: e.target.value || null })}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.user.id} value={m.user.id}>
                      {m.user.full_name || m.user.username}
                    </option>
                  ))}
                </select>
              </div>

              {/* Priority */}
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <div className="flex items-center gap-2">
                  <select
                    value={issue.priority}
                    onChange={(e) => handleUpdate({ priority: e.target.value as IssuePriority })}
                    className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                  >
                    <option value="HIGHEST">Highest</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                    <option value="LOWEST">Lowest</option>
                  </select>
                  <div className="shrink-0">{renderPriorityIcon(issue.priority, 'w-5 h-5')}</div>
                </div>
              </div>

              {/* Story Points */}
              <div className="space-y-1.5">
                <Label>Story Points</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={storyPoints}
                  placeholder="Unestimated"
                  onChange={(e) => setStoryPoints(e.target.value)}
                  onBlur={() => {
                    const parsed = storyPoints ? parseFloat(storyPoints) : null;
                    if (parsed !== issue.story_points) handleUpdate({ story_points: parsed });
                  }}
                  className="text-xs h-8 bg-white dark:bg-slate-800"
                />
              </div>

              {/* Due Date */}
              <div className="space-y-1.5">
                <Label>Due Date</Label>
                <Input
                  type="date"
                  value={dueDate}
                  onChange={(e) => {
                    setDueDate(e.target.value);
                    handleUpdate({ due_date: e.target.value || null });
                  }}
                  className="text-xs h-8 bg-white dark:bg-slate-800"
                />
              </div>

              {/* Time Tracking Progress */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-500">Time Tracking</span>
                  <span className="text-[11px] text-slate-400">
                    {Math.round((issue.logged_minutes / 60) * 10) / 10}h / {issue.estimated_minutes ? `${Math.round((issue.estimated_minutes / 60) * 10) / 10}h` : 'No estimate'}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all"
                    style={{
                      width: `${
                        issue.estimated_minutes
                          ? Math.min(100, (issue.logged_minutes / issue.estimated_minutes) * 100)
                          : issue.logged_minutes > 0 ? 100 : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Reporter */}
              <div className="space-y-1 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-slate-400 block text-[11px]">Reporter</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {issue.reporter?.full_name || issue.reporter?.username || 'Unknown'}
                </span>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Log Work Modal */}
      {isLogWorkOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl max-w-sm w-full p-5 animate-in fade-in zoom-in-95 duration-200">
            <h4 className="font-bold text-base mb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600" />
              Log Time Spent
            </h4>

            <form onSubmit={handleLogWork} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="log-hours">Time Spent (Hours)</Label>
                <Input
                  id="log-hours"
                  type="number"
                  step="0.25"
                  min="0.25"
                  placeholder="e.g. 1.5"
                  value={workTimeHours}
                  onChange={(e) => setWorkTimeHours(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="log-desc">Work Description</Label>
                <textarea
                  id="log-desc"
                  rows={2}
                  placeholder="What tasks were completed?"
                  value={workDesc}
                  onChange={(e) => setWorkDesc(e.target.value)}
                  className="w-full text-xs rounded-md border border-input bg-transparent p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <Button type="button" size="sm" variant="outline" onClick={() => setIsLogWorkOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" isLoading={isLoggingWork}>
                  Log Time
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
