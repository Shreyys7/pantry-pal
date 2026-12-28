import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../api';

export default function PlannerSection({ refreshKey, onAddMissing }) {
  const [plans, setPlans] = useState([]);
  const [message, setMessage] = useState('');
  useEffect(() => { apiFetch('/api/plans').then(response => response.json()).then(json => setPlans(json.data || [])).catch(() => setMessage('Could not load the meal plan.')); }, [refreshKey]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => { const date = new Date(); date.setHours(0,0,0,0); date.setDate(date.getDate() + index); return date; }), []);
  async function removePlan(id) { try { const response = await apiFetch('/api/plans/' + id, { method: 'DELETE' }); if (!response.ok) throw new Error(); setPlans(old => old.filter(plan => plan._id !== id)); } catch { setMessage('Could not remove that meal.'); } }
  const dateKey = date => {
    if (typeof date === 'string') {
      const match = date.match(/^(\d{4}-\d{2}-\d{2})/);
      if (match) return match[1];
    }
    const value = new Date(date);
    if (Number.isNaN(value.getTime())) return '';
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  return <section className='extra-section planner-section' id='planner'><div className='section-header'><div><div className='overline'>A WEEK THAT MAKES THE MOST OF WHAT YOU HAVE</div><h2>Weekly meal plan <span>{plans.length}</span></h2></div><span className='meal-match-note'>Seven-day view</span></div><p className='planner-intro'>Plan meals from your pantry, then add the missing ingredients to your list.</p>
    <div className='planner-days'>{days.map(day => { const key=dateKey(day); const dayPlans=plans.filter(plan=>dateKey(plan.date)===key); return <article className='planner-day' key={key}><div className='planner-day-head'><span>{day.toLocaleDateString(undefined,{weekday:'short'})}</span><b>{day.toLocaleDateString(undefined,{month:'short',day:'numeric'})}</b></div>{dayPlans.length ? dayPlans.map(plan=><div className='planned-meal' key={plan._id}><span className='planned-emoji'>{plan.meal.emoji || '🥗'}</span><div><strong>{plan.meal.name}</strong><small>{plan.mealType || 'Dinner'} · {plan.meal.minutes || 20} min · {plan.servings} servings</small></div><button type='button' className='plan-remove' aria-label={'Remove ' + plan.meal.name + ' from plan'} onClick={()=>removePlan(plan._id)}>×</button>{plan.meal.missingIngredients?.length>0&&<button type='button' className='plan-shop' onClick={()=>plan.meal.missingIngredients.forEach(onAddMissing)}>Add missing items</button>}</div>) : <span className='planner-empty'>No meal planned</span>}</article>; })}</div>{message&&<p className='meal-message'>{message}</p>}</section>;
}
