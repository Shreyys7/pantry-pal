const express = require('express');
const FoodItem = require('./FoodItem');
const { getHousehold } = require('./householdContext');

const router = express.Router();
const recipeSchema = {
  type: 'object', additionalProperties: false, required: ['recipes'],
  properties: { recipes: { type: 'array', minItems: 2, maxItems: 2, items: {
    type: 'object', additionalProperties: false,
    required: ['name', 'description', 'minutes', 'difficulty', 'pantryIngredients', 'missingIngredients', 'steps'],
    properties: {
      name: { type: 'string' }, description: { type: 'string' }, minutes: { type: 'integer', minimum: 5, maximum: 180 },
      difficulty: { type: 'string', enum: ['Easy', 'Medium'] },
      pantryIngredients: { type: 'array', items: { type: 'string' } },
      missingIngredients: { type: 'array', items: { type: 'string' } },
      steps: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'string' } },
    },
  } } },
};

function localMatches(items) {
  const names = items.map(item => item.name);
  const now = Date.now();
  const urgency = item => {
    const expires = new Date(item.expiresAt).getTime();
    if (!Number.isFinite(expires)) return 0;
    const days = Math.ceil((expires - now) / 86400000);
    return days <= 1 ? 3 : days <= 3 ? 2 : days <= 7 ? 1 : 0;
  };
  const find = pattern => names.find(name => pattern.test(name));
  const spinach = find(/spinach|greens|kale/i);
  const tomato = find(/tomato/i);
  const eggs = find(/egg/i);
  const bread = find(/bread|sourdough|toast/i);
  const avocado = find(/avocado/i);
  const milk = find(/milk|cream/i);
  const base = [
    { name: 'Garden greens toast', emoji: '🥬', match: [spinach, bread].filter(Boolean), needs: ['bread', 'lemon', 'olive oil'], minutes: 15, description: 'A crisp, bright toast to use tender greens while they are fresh.' },
    { name: 'Tomato and egg skillet', emoji: '🍳', match: [tomato, eggs].filter(Boolean), needs: ['eggs', 'tomatoes', 'olive oil'], minutes: 18, description: 'A quick one-pan meal with a rich, savory finish.' },
    { name: 'Creamy avocado toast', emoji: '🥑', match: [avocado, bread].filter(Boolean), needs: ['avocado', 'bread', 'lemon'], minutes: 10, description: 'A simple toast with creamy avocado and a little citrus.' },
    { name: 'Gentle greens soup', emoji: '🥣', match: [spinach, milk].filter(Boolean), needs: ['greens', 'milk', 'stock'], minutes: 25, description: 'A comforting soup that makes good use of leafy greens.' },
  ];
  const ranked = base.map(meal => {
    const matchedItems = items.filter(item => meal.match.some(name => name && name.toLowerCase() === item.name.toLowerCase()));
    const score = meal.match.length * 10 + matchedItems.reduce((sum, item) => sum + urgency(item), 0);
    return { ...meal, score };
  }).sort((a, b) => b.score - a.score);
  return ranked.slice(0, 3).map(meal => ({
    name: meal.name, description: meal.description, minutes: meal.minutes, difficulty: 'Easy', emoji: meal.emoji,
    pantryIngredients: meal.match,
    missingIngredients: meal.needs.filter(need => !names.some(name => name.toLowerCase().includes(need.toLowerCase()))).slice(0, 3),
    steps: ['Gather ' + (meal.match.length ? meal.match.join(', ') : 'your pantry ingredients') + '.', 'Prepare the ingredients and cook until hot and ready to serve.', 'Taste, season to your preference, and enjoy.'],
  }));
}

router.post('/suggest', async (req, res) => {
  try {
    const household = await getHousehold(req);
    if (!household) return res.status(404).json({ error: 'Household not found.' });
    const items = await FoodItem.find({ householdId: household._id, used: false, wasted: false }).sort({ expiresAt: 1 }).lean();
    if (!items.length) return res.json({ source: 'pantry-match', data: [], message: 'Add a few pantry items to get meal ideas.' });
    const preference = typeof req.body?.preference === 'string' ? req.body.preference.trim().slice(0, 120) : '';
    const provider = (process.env.AI_PROVIDER || 'ollama').toLowerCase();
    const pantry = items.map(item => ({ name: item.name, quantity: item.amount, useBy: item.expiresAt }));
    const prompt = 'Pantry items (earliest use-by first): ' + JSON.stringify(pantry) + '\nDiet or preference request: ' + (preference || 'No special preference') + '. Return exactly two distinct, concise practical recipes.';
    const householdPreference = household.preferences?.dietaryNotes ? ' Household preferences: ' + household.preferences.dietaryNotes + '.' : '';
    const instructions = 'You are a careful home-cooking assistant. Suggest practical recipes that use the supplied pantry. Prioritize ingredients expiring soon. Only list pantry ingredients that actually appear in the supplied pantry, matching their names. Put every additional ingredient in missingIngredients. Do not invent pantry contents, quantities, expiration dates, or health claims. Keep steps clear and safe. Do not assume dietary restrictions unless supplied.' + householdPreference;
    let text;
    if (provider === 'ollama') {
      try {
        const baseUrl = (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
        const upstream = await fetch(baseUrl + '/api/chat', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            model: process.env.OLLAMA_MODEL || 'llama3.2:3b', stream: false, format: recipeSchema,
            options: { temperature: 0.2, num_predict: 650 },
            messages: [{ role: 'system', content: instructions }, { role: 'user', content: prompt }],
          }),
        });
        const payload = await upstream.json();
        if (!upstream.ok) {
          console.error('Local Ollama request failed:', payload?.error || upstream.statusText);
          return res.json({
            source: 'pantry-match',
            message: 'Local AI is unavailable. Showing pantry-based meal ideas instead.',
            data: localMatches(items),
          });
        }
        text = payload.message?.content;
        if (!text) {
          return res.json({
            source: 'pantry-match',
            message: 'Local AI did not return recipes. Showing pantry-based meal ideas instead.',
            data: localMatches(items),
          });
        }
      } catch (error) {
        console.error('Could not reach local Ollama:', error.message);
        return res.json({
          source: 'pantry-match',
          message: 'Local AI is unavailable or timed out. Showing pantry-based meal ideas instead.',
          data: localMatches(items),
        });
      }
    } else if (provider === 'openai') {
      if (!process.env.OPENAI_API_KEY) {
        return res.json({ source: 'pantry-match', message: 'No paid API key is configured. Add one only if you want to use OpenAI.', data: localMatches(items) });
      }
      const upstream = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST', headers: { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || 'gpt-4.1-mini', store: false, instructions, input: prompt,
          text: { format: { type: 'json_schema', name: 'pantry_recipes', strict: true, schema: recipeSchema } }, max_output_tokens: 1300,
        }),
      });
      const payload = await upstream.json();
      if (!upstream.ok) {
        console.error('AI recipe request failed:', payload?.error?.message || 'Unknown OpenAI error');
        return res.status(502).json({ error: 'AI recipe generation is temporarily unavailable. Please try again.' });
      }
      text = payload.output?.flatMap(block => block.content || []).find(part => part.type === 'output_text')?.text;
    } else {
      return res.status(500).json({ error: 'Unknown AI provider. Set AI_PROVIDER to ollama or openai.' });
    }
    let result;
    try {
      result = JSON.parse(text || '{}');
    } catch (error) {
      if (provider === 'ollama') {
        return res.json({
          source: 'pantry-match',
          message: 'Local AI returned an invalid response. Showing pantry-based meal ideas instead.',
          data: localMatches(items),
        });
      }
      throw error;
    }
    if (provider === 'ollama' && (!Array.isArray(result.recipes) || !result.recipes.length)) {
      return res.json({
        source: 'pantry-match',
        message: 'Local AI returned no recipes. Showing pantry-based meal ideas instead.',
        data: localMatches(items),
      });
    }
    const data = (result.recipes || []).map(recipe => ({ ...recipe, emoji: /soup|stew|broth/i.test(recipe.name) ? '🥣' : /toast|sandwich/i.test(recipe.name) ? '🥑' : /egg|omelet|frittata/i.test(recipe.name) ? '🍳' : /pasta|noodle/i.test(recipe.name) ? '🍝' : '🥗' }));
    res.json({ source: provider === 'ollama' ? 'ai-local' : 'ai', data });
  } catch (error) {
    console.error('Could not create meal suggestions:', error.message);
    res.status(500).json({ error: 'Could not create meal ideas right now. Please try again.' });
  }
});

module.exports = router;
