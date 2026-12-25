'use strict';
/* A stand-in for Ollama, so a test can see the AI helpers at work without a model: it lists one model and answers the prompts of
   learning-coach.js in the shape they ask for. The app only looks for it in a test run (PERFLW_TEST_OLLAMA_URL).
   `delay`: how long an answer takes, in ms. */
const http = require('node:http');

const MODEL = 'test-model:latest';
/* The questions it writes, by skill, the right option first. */
const WRITTEN = {
  recall: ['Which allele still shows with a single copy present?', 'A dominant allele', 'A recessive allele', 'Neither of the two alleles', 'Only an allele on the Y chromosome'],
  understanding: ['How does a dominant allele differ from a recessive one?', 'It shows with a single copy', 'It shows only with two copies', 'It is never passed on to a child', 'It is found in plants alone'],
  application: ['Lea got the brown allele from one parent only, yet her eyes look brown. What kind of allele is it?', 'A dominant one', 'A recessive one', 'A missing one', 'A linked one'],
};
const RIGHT = new Set(Object.values(WRITTEN).map(row => row[1]));
/* The questions are about the genetics file of the smoke tests; learning-coach.js checks each one against its excerpt. */
function reply(prompt) {
  if (/^Grade a student's written answer/.test(prompt)) {
    const rubric = [...prompt.split('RUBRIC (id: criterion):')[1].split('SOURCE EXCERPTS')[0].matchAll(/^(\S+): (.+)$/gm)].map(m => m[1]);
    return JSON.stringify({ criteria: rubric.map((id, i) => ({ id, verdict: i ? 'missing' : 'met', reason: i ? 'You left this out.' : 'You said this in your own words.' })), confidence: 'high' });
  }
  if (/Reply with ONE JSON object only: \{"answer":"/.test(prompt)) { const right = [...prompt.matchAll(/^\((\w)\) (.+)$/gm)].find(m => RIGHT.has(m[2])); return JSON.stringify({ answer: right ? right[1] : 'a' }); }
  if (/Reply with ONE JSON object only: \{"answer":true\}/.test(prompt)) return '{"answer":true}';
  if (/^Say this part of a student's file about/.test(prompt)) { const text = prompt.split('\nTEXT: ')[1].split('\n\nReply with')[0]; const first = text.split(/(?<=\.)\s/)[0].replace(/\d+/g, '').trim(); return JSON.stringify({ plain: `Put simply: ${first} That is the main thing to remember here.`, moves: (prompt.match(/^\d+\. Round: /gm) || []).map((_, i) => (i % 2 ? { ask: 'scratch', tell: 'count' } : { ask: 'lean', tell: 'show' })) }); }
  if (/^Write ONE truefalse question/.test(prompt)) return '{"statement":"A recessive allele needs two copies before it shows.","correct":true,"dimension":"recall","difficulty":1}';
  if (/^Write ONE /.test(prompt)) { const [ask, ...options] = WRITTEN[(/^Skill \(dimension\): (\w+)/m.exec(prompt) || [])[1]] || WRITTEN.recall; return JSON.stringify({ prompt: ask, difficulty: 2, options, correct: 'a' }); }
  return 'A dominant allele needs only one copy to show. A recessive one needs both copies [1.1].';
}
function start({ delay = 0 } = {}) {
  const server = http.createServer((request, response) => {
    let body = ''; request.on('data', c => { body += c; });
    request.on('end', () => {
      const send = value => { response.setHeader('content-type', 'application/json'); response.end(JSON.stringify(value)); };
      if (request.url === '/api/tags') return send({ models: [{ name: MODEL, size: 4e9, details: { parameter_size: '4B' } }] });
      if (request.url === '/api/show') return send({ model_info: { 'test.context_length': 8192 }, capabilities: ['completion'] });
      if (request.url !== '/api/chat') { response.statusCode = 404; return send({ error: 'not here' }); }
      const messages = JSON.parse(body).messages || []; const content = reply(String((messages[messages.length - 1] || {}).content || ''));
      return setTimeout(() => send({ message: { role: 'assistant', content }, done: true, prompt_eval_count: 10, eval_count: 10 }), delay);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}
module.exports = { start, MODEL };
