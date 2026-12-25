import { useState } from 'react';
import { apiFetch } from '../api';

export default function AuthPanel({ onClose, onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const response = await apiFetch('/api/auth/' + mode, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email, password }) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || 'Could not sign in.');
      onAuthenticated(json.data);
    } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  }
  return <div className='modal-scrim' onMouseDown={event=>event.target===event.currentTarget&&onClose()}><section className='add-modal auth-modal' role='dialog' aria-modal='true' aria-labelledby='auth-title'><div className='modal-top'><div><span className='tiny-label'>YOUR KITCHEN, YOUR ACCOUNT</span><h2 id='auth-title'>{mode==='login'?'Welcome back':'Create your account'}</h2><p>{mode==='login'?'Sign in to access your household securely.':'Create an account to manage your own household and invite members.'}</p></div><button className='modal-x' onClick={onClose} aria-label='Close'>×</button></div><form onSubmit={submit}>{mode==='register'&&<label>Your name<input autoComplete='name' value={name} onChange={event=>setName(event.target.value)} minLength='2' maxLength='60' required/></label>}<label>Email<input type='email' autoComplete='email' value={email} onChange={event=>setEmail(event.target.value)} maxLength='254' required/></label><label>Password<input type='password' autoComplete={mode==='login'?'current-password':'new-password'} value={password} onChange={event=>setPassword(event.target.value)} minLength={mode==='register'?10:1} maxLength='128' required/>{mode==='register'&&<small className='field-hint'>Use at least 10 characters.</small>}</label>{error&&<p className='form-error' role='alert'>{error}</p>}<button className='solid-button auth-submit' disabled={busy}>{busy?'Please wait…':mode==='login'?'Sign in':'Create account'}</button></form><p className='auth-switch'>{mode==='login'?"New to Pantry Pal?":"Already have an account?"} <button type='button' onClick={()=>{setMode(mode==='login'?'register':'login');setError('');}}>{mode==='login'?'Create an account':'Sign in'}</button></p><p className='auth-privacy'>Your password is stored as a one-way secure hash, never as plain text.</p></section></div>;
}
