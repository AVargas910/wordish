// --- URLs to local files (works when served over http)
const ANSWERS_URL = './data/answers.json';
const GUESSES_URL = './data/guesses.txt';

const FALLBACK_ANSWERS = ["APPLE","BRAIN","CHAIR","DELTA","LEMON","MANGO","ROBIN","SPICE","CRANE"];
const FALLBACK_ALLOWED = new Set(FALLBACK_ANSWERS);
const CACHE_KEY = 'wordish_wordlists_v3';

let ANSWERS = FALLBACK_ANSWERS;
let ALLOWED = FALLBACK_ALLOWED;

let ROWS = 6, COLS = 5;
let solution = '';
let row = 0, col = 0, finished = false;

const boardEl = document.getElementById('board');
const tiles = [];
for (let r = 0; r < ROWS; r++) {
  tiles[r] = [];
  for (let c = 0; c < COLS; c++) {
    const d = document.createElement('div');
    d.className = 'tile';
    boardEl.appendChild(d);
    tiles[r][c] = d;
  }
}

const kbRows = document.querySelectorAll('.kb-row');
kbRows.forEach(rowEl => {
  rowEl.dataset.keys.split(' ').forEach(k => {
    const b = document.createElement('button');
    b.textContent = k;
    if (k === 'ENTER' || k === '⌫') b.dataset.wide = '1';
    b.addEventListener('click', () => handleKey(k));
    rowEl.appendChild(b);
  });
});
const kbLookup = {};
document.querySelectorAll('.kb button').forEach(b => {
  const k = b.textContent;
  if (/^[A-Z]$/.test(k)) kbLookup[k] = b;
});
const msgEl = document.getElementById('msg');
function say(m){ msgEl.textContent = m; }

(async function initWordListsAndStart(){
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      const { answers, allowedArray } = JSON.parse(cached);
      if (answers && allowedArray) {
        ANSWERS = answers; ALLOWED = new Set(allowedArray);
        return startGame();
      }
    }

    const [aRes, gRes] = await Promise.all([
      fetch(ANSWERS_URL),
      fetch(GUESSES_URL).catch(()=>new Response('',{status:200}))
    ]);
    if (!aRes.ok) throw new Error('answers.json fetch failed');

    const answersJson = await aRes.json();
    const guessesText = (await gRes.text?.()) || '';

    const answers = answersJson.map(w => String(w).trim().toUpperCase()).filter(w => /^[A-Z]{5}$/.test(w));
    const guesses = guessesText.split(/\r?\n/).map(w => w.trim().toUpperCase()).filter(w => /^[A-Z]{5}$/.test(w));
    const allowedSet = new Set([...answers, ...guesses]);

    localStorage.setItem(CACHE_KEY, JSON.stringify({ answers, allowedArray: [...allowedSet] }));
    ANSWERS = answers; ALLOWED = allowedSet;
  } catch (e) {
    console.warn('Using fallback lists:', e);
    ANSWERS = FALLBACK_ANSWERS; ALLOWED = FALLBACK_ALLOWED;
  }
  startGame();
})();

function startGame(){
  solution = pickSolution();
  say('Type a 5-letter word');
}

function pickSolution(){
  return ANSWERS[Math.floor(Math.random()*ANSWERS.length)];
}
function currentGuess(){
  let s=''; for (let c=0;c<COLS;c++) s+= tiles[row][c].textContent || '';
  return s;
}
function setTile(r,c,ch){
  const t=tiles[r][c]; t.textContent = ch; t.classList.toggle('filled', !!ch);
}
function handleKey(k){
  if (finished) return;
  if (k==='ENTER'){
    if (col < COLS) return shakeRow();
    const guess = currentGuess();
    if (!ALLOWED.has(guess)) { say('Not in word list'); return shakeRow(); }
    return revealGuess(guess);
  }
  if (k==='⌫'){ if (col>0){ col--; setTile(row,col,''); } return; }
  if (/^[A-Z]$/.test(k)){ if (col<COLS){ setTile(row,col,k); col++; } }
}
function scoreGuess(guess, sol){
  const res = Array(COLS).fill('absent');
  const counts = {};
  for (let i=0;i<COLS;i++){
    const g=guess[i], s=sol[i];
    if (g===s){ res[i]='correct'; } else { counts[s]=(counts[s]||0)+1; }
  }
  for (let i=0;i<COLS;i++){
    if (res[i]==='correct') continue;
    const g=guess[i];
    if (counts[g]>0){ res[i]='present'; counts[g]--; }
  }
  return res;
}
function revealGuess(guess){
  const res = scoreGuess(guess, solution);
  for (let i=0;i<COLS;i++){
    const t=tiles[row][i], delay=120*i;
    setTimeout(()=>{ t.classList.add('reveal');
      setTimeout(()=>{ t.classList.add(res[i]); t.classList.remove('reveal'); colorKey(guess[i], res[i]); }, 260);
    }, delay);
  }
  setTimeout(()=>{
    if (res.every(x=>x==='correct')){ finished=true; say(`Nice!`); return; }
    row++; col=0;
    if (row>=ROWS){ finished=true; say(`Answer: ${solution}`); } else { say('Keep going…'); }
  }, 120*COLS+320);
}
function colorKey(letter, state){
  const b=kbLookup[letter]; if (!b) return;
  const rank = s => s==='correct'?3:s==='present'?2:1;
  const current = b.classList.contains('correct')?'correct'
               : b.classList.contains('present')?'present'
               : b.classList.contains('absent')?'absent':null;
  if (!current || rank(state)>rank(current)){ b.classList.remove('correct','present','absent'); b.classList.add(state); }
}
function shakeRow(){
  boardEl.style.transform='translateX(3px)';
  setTimeout(()=>boardEl.style.transform='translateX(-3px)',60);
  setTimeout(()=>boardEl.style.transform='translateX(0)',120);
}
document.getElementById('newGameBtn').addEventListener('click', newGame);

// ======= SAFE INIT / RESET PATTERN =======
let KEYBOUND = false;        // ensure we bind events only once
let KBBound = false;
let gameReady = false;       // true after lists load

async function bootstrap() {
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      const { answers, allowedArray } = JSON.parse(cached);
      if (Array.isArray(answers) && Array.isArray(allowedArray)) {
        ANSWERS = answers;
        ALLOWED = new Set(allowedArray);
      }
    }
    gameReady = true;
  } catch (e) {
    console.warn('Using fallback lists due to cache parse issue:', e);
    gameReady = true;
  }

  if (!KEYBOUND) {
    window.addEventListener('keydown', keydownHandler, { capture: true });
    KEYBOUND = true;
  }
  if (!KBBound) {
    bindOnScreenKeyboard();
    KBBound = true;
  }

  // First game
  newGame();
}

function bindOnScreenKeyboard() {
    if (!document.querySelector('.kb button')) {
    document.querySelectorAll('.kb-row').forEach(rowEl => {
      rowEl.dataset.keys.split(' ').forEach(k => {
        const b = document.createElement('button');
        b.textContent = k;
        if (k === 'ENTER' || k === '⌫') b.dataset.wide = '1';
        b.addEventListener('click', () => handleKey(k));
        rowEl.appendChild(b);
      });
    });
  }
  // refresh kbLookup
  Object.keys(kbLookup).forEach(k => delete kbLookup[k]);
  document.querySelectorAll('.kb button').forEach(b => {
    const k = b.textContent;
    if (/^[A-Z]$/.test(k)) kbLookup[k] = b;
  });
}

const newBtn = document.getElementById('newGameBtn');
newBtn.addEventListener('click', () => {
    newBtn.blur();  // drop focus so Enter key won’t re-trigger it
    newGame();
});

function newGame() {
  if (!gameReady) { say('Loading word lists…'); return; }

  // Rebuild the board to guarantee clean tiles each time
  boardEl.innerHTML = '';
  tiles.length = 0;
  for (let r = 0; r < ROWS; r++) {
    tiles[r] = [];
    for (let c = 0; c < COLS; c++) {
      const d = document.createElement('div');
      d.className = 'tile';
      boardEl.appendChild(d);
      tiles[r][c] = d;
    }
  }

  // Reset keyboard colors
  document.querySelectorAll('.kb button').forEach(b => {
    b.classList.remove('correct','present','absent');
  });

  // Reset state
  solution = pickSolution();
  row = 0;
  col = 0;
  finished = false;
  boardEl.style.transform = '';
  say('New game — type a 5-letter word');
  window.focus();
}

function keydownHandler(e) {
  if (finished) return;
  if (e.key === 'Enter') return handleKey('ENTER');
  if (e.key === 'Backspace') return handleKey('⌫');
  if (/^[a-zA-Z]$/.test(e.key)) handleKey(e.key.toUpperCase());
}

// Kick off once the script loads
bootstrap();
// ======= END SAFE INIT / RESET PATTERN =======