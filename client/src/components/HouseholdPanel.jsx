import { useState } from 'react';
import { apiFetch } from '../api';

export default function HouseholdPanel({ household, members = [], user, isAdmin = false, onMembersChange, onClose, onChange }) {
  const [name, setName] = useState(household?.name || 'My kitchen');
  const [dietaryNotes, setDietaryNotes] = useState(household?.preferences?.dietaryNotes || '');
  const [servings, setServings] = useState(household?.preferences?.defaultServings || 2);
  const [budget, setBudget] = useState(household?.preferences?.weeklyBudget || '');
  const [currency, setCurrency] = useState(household?.preferences?.currency || 'USD');
  const [expiryReminderDays, setExpiryReminderDays] = useState(household?.preferences?.expiryReminderDays || 3);
  const [joinCode, setJoinCode] = useState('');
  const [homeName, setHomeName] = useState('');
  const [message, setMessage] = useState('');
  async function savePreferences(event) {
    event.preventDefault(); setMessage('Saving preferences…');
    try {
      const response = await apiFetch('/api/households/current', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, preferences: { dietaryNotes, defaultServings: Number(servings), weeklyBudget: Number(budget) || 0, currency, expiryReminderDays: Number(expiryReminderDays) } }) });
      const json = await response.json(); if (!response.ok) throw new Error(json.error || 'Could not save.');
      onChange(json.data); setMessage('Household settings saved.');
    } catch (error) { setMessage(error.message); }
  }
  async function removeMember(member) { try { const response=await apiFetch('/api/households/members/'+member._id,{method:'DELETE'});const json=await response.json();if(!response.ok)throw new Error(json.error||'Could not remove member.');onMembersChange?.(members.filter(row=>row._id!==member._id));setMessage(member.name+' removed.');}catch(error){setMessage(error.message);} }
  async function createHome(event) {
    event.preventDefault(); setMessage('Creating shared kitchen…');
    try { const response = await apiFetch('/api/households', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: homeName }) }); const json = await response.json(); if (!response.ok) throw new Error(json.error || 'Could not create household.'); localStorage.setItem('pantrypal-household', json.data._id); onChange(json.data); setHomeName(''); setMessage('New shared kitchen created. Invite people with its code.'); }
    catch (error) { setMessage(error.message); }
  }
  async function joinHome(event) {
    event.preventDefault(); setMessage('Checking invite code…');
    try { const response = await apiFetch('/api/households/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ inviteCode: joinCode }) }); const json = await response.json(); if (!response.ok) throw new Error(json.error || 'Could not join household.'); localStorage.setItem('pantrypal-household', json.data._id); onChange(json.data); setJoinCode(''); setMessage('Joined ' + json.data.name + '.'); }
    catch (error) { setMessage(error.message); }
  }
  async function copyCode() { try { await navigator.clipboard.writeText(household?.inviteCode || ''); setMessage('Invite code copied.'); } catch { setMessage('Select and copy the invite code manually.'); } }
  return <div className='modal-scrim' onMouseDown={event => event.target === event.currentTarget && onClose()}><section className='add-modal household-modal' role='dialog' aria-modal='true' aria-labelledby='household-title'><div className='modal-top'><div><span className='tiny-label'>COOKING IS BETTER TOGETHER</span><h2 id='household-title'>Shared household</h2><p>Share one pantry, meal plan, and shopping list with your home.</p></div><button className='modal-x' onClick={onClose} aria-label='Close'>×</button></div>
    <form onSubmit={savePreferences} className='household-settings'><label>Household name<input value={name} onChange={event => setName(event.target.value)} maxLength={60} required/></label><label>Dietary preferences<input value={dietaryNotes} onChange={event => setDietaryNotes(event.target.value)} placeholder='e.g. vegetarian, no peanuts' maxLength={160}/></label><div className='modal-fields'><label>Default servings<input type='number' min='1' max='12' value={servings} onChange={event => setServings(event.target.value)}/></label><label>Weekly grocery budget<input type='number' min='0' step='1' value={budget} onChange={event => setBudget(event.target.value)} placeholder='Optional'/></label></div><div className='modal-fields'><label>Expiry reminder window<input type='number' min='1' max='14' value={expiryReminderDays} onChange={event => setExpiryReminderDays(event.target.value)}/></label><label>Currency<select value={currency} onChange={event => setCurrency(event.target.value)}><option value='USD'>USD · US dollar</option><option value='INR'>INR · Indian rupee</option><option value='CAD'>CAD · Canadian dollar</option><option value='EUR'>EUR · Euro</option><option value='GBP'>GBP · British pound</option><option value='AUD'>AUD · Australian dollar</option></select></label></div><button className='solid-button'>Save household settings</button></form>
    <section className='household-members'><div className='member-section-head'><div><span className='tiny-label'>PEOPLE IN THIS KITCHEN</span><h3>Household accounts</h3></div><span>{members.length} members</span></div><p className='household-invite-help'>Each person signs in with their own account, then joins using the invite code below. Profiles here have access to the shared pantry and plan.</p><div className='household-member-list'>{members.map(member=><div key={member._id}><span className='profile-avatar'>{member.name.slice(0,1).toUpperCase()}</span><strong>{member.name}</strong><small>{member.role}</small>{isAdmin&&members.length>1&&String(member.userId)!==user?.id&&<button type='button' onClick={()=>removeMember(member)} aria-label={'Remove '+member.name}>Remove access</button>}</div>)}</div></section>
    <div className='invite-card'><div><span className='tiny-label'>YOUR INVITE CODE</span><strong>{household?.inviteCode || 'Loading…'}</strong><p>Anyone with this code can join this shared kitchen.</p></div><button type='button' className='quiet-button' onClick={copyCode}>Copy code</button></div>
    {user?<div className='household-switchers'><form onSubmit={createHome}><label>Create another kitchen<input value={homeName} onChange={event => setHomeName(event.target.value)} placeholder='e.g. Weekend house' maxLength={60} required/></label><button className='quiet-button'>Create</button></form><form onSubmit={joinHome}><label>Join with an invite code<input value={joinCode} onChange={event => setJoinCode(event.target.value.toUpperCase())} placeholder='10-character code' maxLength={10} required/></label><button className='quiet-button'>Join</button></form></div>:<p className='household-invite-help'>Sign in to create or join kitchens with account based access.</p>}
    {message && <p className='household-message' role='status'>{message}</p>}<div className='modal-actions'><button type='button' className='quiet-button' onClick={onClose}>Done</button></div>
  </section></div>;
}
