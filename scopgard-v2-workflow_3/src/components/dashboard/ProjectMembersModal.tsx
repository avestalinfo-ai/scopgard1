import React, { useEffect, useState } from 'react';
import { useStore } from '../../store';
import { Button, Input, Modal, Badge, EmptyState } from '../shared/UI';
import {
  findProfileByEmail, listProjectMembers, addProjectMember, removeProjectMember,
  type ProjectMemberRow,
} from '../../lib/supabase/projectCloudService';

interface Props {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectName: string;
}

export const ProjectMembersModal: React.FC<Props> = ({ open, onClose, projectId, projectName }) => {
  const { logEvent } = useStore();
  const [members, setMembers] = useState<ProjectMemberRow[]>([]);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ kind: 'error' | 'success'; msg: string } | null>(null);

  useEffect(() => {
    if (open) void refresh();
  }, [open, projectId]);

  const refresh = async () => {
    setLoading(true);
    const rows = await listProjectMembers(projectId);
    setMembers(rows);
    setLoading(false);
  };

  const invite = async () => {
    setStatus(null);
    if (!email.trim()) return;
    setLoading(true);
    try {
      const profile = await findProfileByEmail(email.trim());
      if (!profile) {
        setStatus({ kind: 'error', msg: 'No Scopgard account found with that email — they need to sign up first.' });
        return;
      }
      await addProjectMember(projectId, profile.id);
      setEmail('');
      setStatus({ kind: 'success', msg: `${profile.fullName || profile.email} added as a collaborator.` });
      logEvent('project_member_added', { projectId, projectName, invitedUserId: profile.id, invitedEmail: profile.email }, projectId);
      await refresh();
    } catch {
      setStatus({ kind: 'error', msg: 'Something went wrong adding that collaborator.' });
    } finally {
      setLoading(false);
    }
  };

  const remove = async (userId: string) => {
    await removeProjectMember(projectId, userId);
    logEvent('project_member_removed', { projectId, projectName, removedUserId: userId }, projectId);
    await refresh();
  };

  return (
    <Modal open={open} onClose={onClose} title={`Collaborators — ${projectName}`}
      footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="space-y-4">
        <div className="flex gap-2">
          <Input placeholder="teammate@company.com" value={email} onChange={e => setEmail(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') void invite(); }} />
          <Button variant="primary" onClick={invite} disabled={loading || !email.trim()}>Invite</Button>
        </div>
        {status && <p className={`text-xs ${status.kind === 'error' ? 'text-red-600' : 'text-teal-700'}`}>{status.msg}</p>}

        {members.length === 0 ? (
          <EmptyState title="No collaborators yet" description="Invite a teammate by the email they used to sign up — they'll immediately see this project in their dashboard." />
        ) : (
          <div className="space-y-1.5">
            {members.map(m => (
              <div key={m.userId} className="flex items-center justify-between bg-gray-50 border border-gray-100 rounded-lg px-3 py-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-gray-700 truncate">{m.fullName || m.email}</p>
                  <p className="text-xs text-gray-400 truncate">{m.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge color="teal">Collaborator</Badge>
                  <button onClick={() => remove(m.userId)} className="text-xs text-red-500 hover:underline">Remove</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
