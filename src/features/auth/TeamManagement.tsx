import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Icon } from '../../components/ui/Icon'
import { createTeamMember, getTeamMembers } from '../../services/api'
import { queryKeys } from '../../services/queryKeys'

export function TeamManagement({ notify }: { notify: (message: string) => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'admin' | 'manager' | 'staff'>('staff')
  const members = useQuery({ queryKey: queryKeys.team, queryFn: ({ signal }) => getTeamMembers(signal), retry: false })
  const createMember = useMutation({
    mutationFn: createTeamMember,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.team })
      setName(''); setEmail(''); setPhone(''); setPassword(''); setRole('staff')
      notify('Team member created. Share their sign-in details securely.')
    },
    onError: error => notify(error instanceof Error ? error.message : 'Unable to create team member.'),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    createMember.mutate({ name, email, phone: phone || undefined, password, role })
  }

  return <section className="module-page">
    <div className="module-welcome"><span className="module-art">♧</span><div><span className="eyebrow gold">TEAM · ACCESS CONTROL</span><h2>People you trust, roles that fit.</h2><p>Manage who can access this business. Admins have full access; managers and staff receive scoped permissions.</p></div></div>
    <div className="panel module-table">
      <div className="panel-heading"><div><h2>Add a team member</h2><p>New team accounts are scoped to your business branches.</p></div></div>
      <form className="product-form" onSubmit={submit}>
        <div className="form-row"><label className="field-label">Name<input value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={100}/></label><label className="field-label">Work email<input type="email" autoComplete="off" value={email} onChange={event => setEmail(event.target.value)} required maxLength={254}/></label></div>
        <label className="field-label">Phone number <span>(optional, include country code)</span><input type="tel" autoComplete="tel" placeholder="+919876543210" value={phone} onChange={event => setPhone(event.target.value)} pattern="\+[1-9][0-9]{7,14}"/></label>
        <div className="form-row"><label className="field-label">Temporary password<input type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} required minLength={12} maxLength={128}/></label><label className="field-label">Role<select value={role} onChange={event => setRole(event.target.value as typeof role)}><option value="staff">Staff</option><option value="manager">Manager</option><option value="admin">Admin</option></select></label></div>
        <div className="modal-actions"><button className="button primary" type="submit" disabled={createMember.isPending}>{createMember.isPending ? 'Creating…' : 'Create team member'} <Icon name="arrow" size={15}/></button></div>
      </form>
    </div>
    <div className="panel module-table"><div className="panel-heading"><div><h2>Business accounts</h2><p>Passwords are never displayed after account creation.</p></div></div>
      {members.isPending ? <div className="empty-state"><h3>Loading team…</h3></div> : members.error ? <div className="empty-state"><h3>Could not load team</h3><p>{members.error.message}</p></div> : <div className="customer-list">{members.data?.map(member => <div className="customer-row" key={member.id}><span className="customer-avatar">{member.name.slice(0, 2).toUpperCase()}</span><span><b>{member.name}</b><small>{member.email}</small></span><span className="customer-spend"><small>Role · {member.branchIds.join(', ')}</small><b>{member.role.toUpperCase()}</b></span><span className={member.isActive ? 'status-paid' : 'status-out'}>{member.isActive ? 'Active' : 'Disabled'}</span></div>)}{!members.data?.length && <div className="empty-state"><h3>No team members yet</h3><p>Add trusted staff to share access safely.</p></div>}</div>}
    </div>
  </section>
}
